import cron from "node-cron";
import { prisma } from "../lib/prisma";
import { Logger } from "../utils/logger";
import { countWorkingDays } from "../utils/workingDays";
import { emailQueueService } from "../services/queues/emailQueue.service";
import { ENV } from "../config/env";

const logger = Logger.getInstance();

const REMINDER_WORKING_DAY = 2;

/**
 * Main offer response reminder processing logic.
 *
 * For LOCAL candidates whose offer letter is still pending a response,
 * send a single reminder email on the 2nd working day since the offer was issued.
 */
export const processOfferResponseReminders = async () => {
  logger.info("Running offer response reminder cron...");
  const today = new Date();

  try {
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

        const workingDays = countWorkingDays(candidateTx.actedAt, today);

        if (workingDays !== REMINDER_WORKING_DAY) {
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
          `Sending offer response reminder to ${candidate.fullName} (${candidate.email})`,
        );

        await emailQueueService.queueOfferResponseReminder({
          email: candidate.email,
          candidateName: candidate.fullName,
          offerLink: `${ENV.FRONTEND_URL}/login`,
        });

        logger.info(`Offer response reminder queued for ${candidate.fullName}`);
      } catch (formError) {
        logger.error(`Offer response reminder error for form ${form.id}`, formError);
      }
    }

    logger.info("Offer response reminder cron completed");
  } catch (error) {
    logger.error("Offer response reminder cron error", error);
  }
};

/**
 * Start cron scheduler - runs daily at 9 AM
 */
export const startOfferResponseReminderCron = () => {
  cron.schedule("0 9 * * *", async () => {
    await processOfferResponseReminders();
  });

  logger.info("Offer Response Reminder Cron Scheduled daily at 9 AM");
};
