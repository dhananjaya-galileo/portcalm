import cron from "node-cron";
import {
  BillingReportStatus,
  Prisma,
} from "../../prisma/generated/prisma/client";
import { prisma } from "../lib/prisma";
import { Logger } from "../utils/logger";
import { BillingEngineService } from "../modules/billing/services/billingEngine.service";

const logger = Logger.getInstance();
const billingEngine = new BillingEngineService();

// ─── Push billing reports ─────────────────────────────────────────────────────

async function pushBillingReports(billingPeriodId: string): Promise<void> {
  const groups = await prisma.billingTransaction.groupBy({
    by: ["divisionCode", "billingCategory"],
    where: { billingPeriodId },
    _sum: { amount: true },
    _count: { id: true },
  });

  if (groups.length === 0) {
    logger.info(`[BillingJob] No transactions found for period ${billingPeriodId} — skipping report creation`);
    return;
  }

  const now = new Date();
  let reportsCreated = 0;
  let reportsSkipped = 0;

  for (const group of groups) {
    const totalAmount = group._sum.amount ?? new Prisma.Decimal(0);
    const employeeCount = group._count.id;

    try {
      await prisma.billingReport.create({
        data: {
          billingPeriodId,
          divisionCode: group.divisionCode,
          billingCategory: group.billingCategory,
          status: BillingReportStatus.SUBMITTED,
          totalAmount,
          employeeCount,
          submittedAt: now,
          submittedBy: "SYSTEM",
        },
      });

      reportsCreated++;
      logger.info(
        `[BillingJob] Report created: division=${group.divisionCode} | category=${group.billingCategory} | total=${totalAmount} | employees=${employeeCount}`,
      );
    } catch (err: any) {
      if (err?.code === "P2002") {
        reportsSkipped++;
        logger.info(
          `[BillingJob] Report already exists (skipped): division=${group.divisionCode} | category=${group.billingCategory}`,
        );
      } else {
        logger.error("BillingJob: failed to create billing report", err);
      }
    }
  }

  logger.info(
    `[BillingJob] Report creation complete — created: ${reportsCreated}, skipped: ${reportsSkipped}`,
  );
}

// ─── Ensure current month period exists ───────────────────────────────────────

async function ensureCurrentMonthPeriod(): Promise<void> {
  const now = new Date();

  const startDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const endDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59));

  const billingMonth = `${startDate.getUTCFullYear()}-${String(startDate.getUTCMonth() + 1).padStart(2, "0")}`;

  const existing = await prisma.billingPeriod.findFirst({
    where: { startDate, endDate },
  });

  if (!existing) {
    await prisma.billingPeriod.create({
      data: { startDate, endDate, billingMonth },
    });
    logger.info(`[BillingJob] Created billing period for ${billingMonth}`);
  } else {
    logger.info(`[BillingJob] Billing period for ${billingMonth} already exists — skipping`);
  }
}

// ─── Main job logic ───────────────────────────────────────────────────────────

export const processBillingJob = async (): Promise<void> => {
  logger.info("[BillingJob] Starting billing auto-run...");

  await ensureCurrentMonthPeriod();

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  try {
    const pendingPeriods = await prisma.billingPeriod.findMany({
      where: {
        endDate: { lt: today },
        reports: { none: {} },
      },
      select: {
        id: true,
        billingMonth: true,
        startDate: true,
        endDate: true,
      },
      orderBy: { startDate: "asc" },
    });

    if (pendingPeriods.length === 0) {
      logger.info("[BillingJob] No pending billing periods found. Nothing to process.");
      return;
    }

    logger.info(`[BillingJob] Found ${pendingPeriods.length} pending period(s) to process`);

    for (const period of pendingPeriods) {
      logger.info(
        `[BillingJob] Processing: ${period.billingMonth} ` +
          `(${period.startDate.toISOString().slice(0, 10)} → ${period.endDate.toISOString().slice(0, 10)})`,
      );

      try {
        const result = await billingEngine.runBilling(period.id);
        logger.info(
          `[BillingJob] Engine result — created: ${result.created}, skipped: ${result.skipped}, errors: ${result.errors.length}`,
        );

        if (result.errors.length > 0) {
          logger.error("BillingJob: billing engine encountered errors", { errors: result.errors });
        }

        await pushBillingReports(period.id);
      } catch (err: any) {
        logger.error(`BillingJob: failed to process period ${period.billingMonth}`, err);
      }
    }

    logger.info("[BillingJob] Auto-run complete.");
  } catch (err: any) {
    logger.error("BillingJob: fatal error", err);
  }
};

// ─── Cron scheduler ───────────────────────────────────────────────────────────

export const startBillingCron = (): void => {
  cron.schedule("0 0 * * *", async () => {
    await processBillingJob();
  });

  logger.info("[BillingJob] Billing cron scheduled — runs daily at midnight");
};
