import cron from "node-cron";
import { prisma } from "../lib/prisma";
import { Logger } from "../utils/logger";
import { computePayrollDates } from "../utils/date";

const logger = Logger.getInstance();

// ─── Core logic ───────────────────────────────────────────────────────────────

export const runPayrollCycleAutoCreate = async (): Promise<void> => {
  const now = new Date();
  const currentMonth = now.getMonth() + 1; // 1–12
  const currentYear = now.getFullYear();

  logger.info(`[PayrollCycleJob] Running for ${currentMonth}/${currentYear}...`);

  // Find all active subdivisions that have a cycle schedule configured
  const subdivisions = await prisma.subDivisions.findMany({
    where: {
      isActive: true,
      cycleStartDay: { not: null },
      cycleEndDay: { not: null },
    },
    select: { lobCode: true, cycleStartDay: true, cycleEndDay: true },
  });

  if (subdivisions.length === 0) {
    logger.info("[PayrollCycleJob] No subdivisions with a schedule — nothing to do.");
    return;
  }

  let created = 0;
  let skipped = 0;

  for (const s of subdivisions) {
    const existing = await prisma.payrollCycle.findUnique({
      where: {
        month_year_subdivisionCode: {
          month: currentMonth,
          year: currentYear,
          subdivisionCode: s.lobCode,
        },
      },
    });

    if (existing) {
      skipped++;
      logger.info(`[PayrollCycleJob] Already exists — skipped: ${s.lobCode} ${currentMonth}/${currentYear}`);
      continue;
    }

    try {
      const { startDate, endDate } = computePayrollDates(
        currentMonth,
        currentYear,
        s.cycleStartDay,
        s.cycleEndDay,
      );

      await prisma.payrollCycle.create({
        data: {
          month: currentMonth,
          year: currentYear,
          cycleStartDay: s.cycleStartDay,
          cycleEndDay: s.cycleEndDay,
          startDate,
          endDate,
          subdivision: { connect: { lobCode: s.lobCode } },
        },
      });
      created++;
      logger.info(`[PayrollCycleJob] Created: ${s.lobCode} ${currentMonth}/${currentYear} (${startDate.toDateString()} → ${endDate.toDateString()})`);
    } catch (err: any) {
      // P2002 = unique constraint violation — cycle was already created (race condition), safe to ignore
      if (err?.code === "P2002") {
        skipped++;
        logger.info(`[PayrollCycleJob] Duplicate prevented (race): ${s.lobCode} ${currentMonth}/${currentYear}`);
      } else {
        logger.error("PayrollCycleJob: failed to create cycle", err);
      }
    }
  }

  logger.info(`[PayrollCycleJob] Done — created: ${created}, skipped: ${skipped}`);
};

// ─── Cron — runs on the 1st of every month at 00:05 ──────────────────────────

export const startPayrollCycleAutoCreateCron = (): void => {
  cron.schedule("5 0 1 * *", async () => {
    await runPayrollCycleAutoCreate();
  });

  logger.info("[PayrollCycleJob] Cron scheduled — runs on the 1st of every month at 00:05");
};
