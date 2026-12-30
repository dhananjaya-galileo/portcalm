import cron from "node-cron";
import { prisma } from "../lib/prisma";
import { Logger } from "../utils/logger";
import { emailQueueService } from "../services/queues/emailQueue.service";
import { CandidateService } from "../modules/onboarding/services/candidate.service";
import {
  buildAutoWithdrawReason,
  offerAutoWithdrawSettingsService,
} from "../modules/onboarding/services/offerAutoWithdrawSettings.service";
import { Role } from "../config/roles";

const logger = Logger.getInstance();
const candidateService = new CandidateService();

const msPerDay = 24 * 60 * 60 * 1000;

const countCalendarDays = (from: Date, to: Date): number => {
  const startOfFromDay = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const startOfToDay = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((startOfToDay - startOfFromDay) / msPerDay);
};

/**
 * Main offer auto-withdraw processing logic.
 *
 * For LOCAL candidates who have not responded to the offer by the configured
 * deadline (default: 15th calendar day since issuance, i.e. no response within
 * 14 calendar days), automatically withdraw the offer and notify the candidate.
 */
export const processOfferAutoWithdraw = async () => {
  logger.info("Running offer auto-withdraw cron...");
  const today = new Date();

  try {
    const settings = await offerAutoWithdrawSettingsService.getSettingsSafe();
    if (!settings.enabled) {
      logger.info("Offer auto-withdraw is disabled in settings; skipping run");
      return;
    }

    const withdrawCalendarDays = settings.withdrawCalendarDays;
    const autoWithdrawReason = buildAutoWithdrawReason(withdrawCalendarDays);

    const systemUser = await prisma.user.findFirst({
      where: { role: "SUPER_ADMIN", isActive: true, isDeleted: false },
      select: { id: true, email: true },
    });

    if (!systemUser) {
      logger.error("Offer auto-withdraw: no SUPER_ADMIN user found");
      return;
    }

    const forms = await prisma.onboardingForm.findMany({
      where: {
        candidateType: "LOCAL",
        status: "IN_PROGRESS",
      },
      select: { id: true, candidateName: true },
    });

    logger.info(`LOCAL IN_PROGRESS forms: ${forms.length}`);

    for (const form of forms) {
      try {
        const candidateTx = await prisma.approvalTransaction.findFirst({
          where: { formId: form.id, role: "CANDIDATE" },
          orderBy: { actedAt: "desc" },
        });

        if (!candidateTx) {
          continue; // offer not yet sent
        }

        if (candidateTx.action !== "PENDING") {
          continue; // candidate already responded
        }

        const calendarDays = countCalendarDays(candidateTx.actedAt, today);

        if (calendarDays < withdrawCalendarDays) {
          continue;
        }

        // Joined against User (matched by email, no direct FK) — requires an
        // active account; a candidate with no User row at all is excluded too.
        const candidateRows = await prisma.$queryRaw<
          Array<{ id: string; fullName: string; email: string }>
        >`
          SELECT c.id, c."fullName", c.email
          FROM "Candidate" c
          JOIN "User" u ON u.email = c.email
          WHERE c.id = ${form.id}
            AND c."isDeleted" = false
            AND u."isActive" = true
        `;

        const candidate = candidateRows[0];

        if (!candidate) {
          continue;
        }

        logger.info(
          `Auto-withdrawing offer for ${candidate.fullName} (${candidate.email}) – ${calendarDays} calendar days with no response`,
        );

        await candidateService.cancelOrWithdrawCandidate(
          form.id,
          { id: systemUser.id, role: Role.SUPER_ADMIN, email: systemUser.email },
          autoWithdrawReason,
          "WITHDRAW",
        );

        await emailQueueService.queueOfferAutoWithdrawn({
          email: candidate.email,
          candidateName: candidate.fullName,
        });

        logger.info(`Offer auto-withdrawn for ${candidate.fullName}`);
      } catch (formError) {
        logger.error(`Offer auto-withdraw error for form ${form.id}`, formError);
      }
    }

    logger.info("Offer auto-withdraw cron completed");
  } catch (error) {
    logger.error("Offer auto-withdraw cron error", error);
  }
};

/**
 * Start cron scheduler - runs daily at 9 AM
 */
export const startOfferAutoWithdrawCron = () => {
  cron.schedule("0 9 * * *", async () => {
    await processOfferAutoWithdraw();
  });

  logger.info("Offer Auto-Withdraw Cron Scheduled daily at 9 AM");
};
