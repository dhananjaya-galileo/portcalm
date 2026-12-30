import cron from "node-cron";
import { prisma } from "../lib/prisma";
import { Logger } from "../utils/logger";
import { emailQueueService } from "../services/queues/emailQueue.service";
import { DOCUMENT_TYPES } from "../config/documentTypes.config";
import { POLICE_CLEARANCE_DEADLINE_DAYS } from "../constants/policeClearance.constants";

const logger = Logger.getInstance();

/**
 * Main police clearance reminder processing logic.
 *
 * For LOCAL candidates who have accepted the offer letter:
 * - If they have NOT uploaded their police clearance within 14 days,
 *   send a daily reminder email.
 */
export const processPoliceClearanceReminders = async () => {
  logger.info("Running police clearance reminder cron...");
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  try {
    // Find LOCAL candidates who accepted the offer (CANDIDATE role, APPROVED action)
    const acceptedTransactions = await prisma.approvalTransaction.findMany({
      where: {
        role: "CANDIDATE",
        action: "APPROVED",
        form: {
          candidateType: "LOCAL",
          status: "IN_PROGRESS",
        },
      },
      orderBy: { actedAt: "desc" },
      select: {
        formId: true,
        actedAt: true,
      },
    });

    // Keep only the latest transaction per form (candidate)
    const latestByForm = new Map<string, Date>();
    for (const tx of acceptedTransactions) {
      if (!latestByForm.has(tx.formId)) {
        latestByForm.set(tx.formId, tx.actedAt);
      }
    }

    logger.info(`Found ${latestByForm.size} local candidate(s) who accepted the offer`);

    for (const [candidateId, acceptedAt] of latestByForm) {
      const acceptedDate = new Date(acceptedAt);
      acceptedDate.setHours(0, 0, 0, 0);

      const daysSinceAccepted = Math.floor(
        (today.getTime() - acceptedDate.getTime()) / (1000 * 60 * 60 * 24),
      );

      // Only send reminders within the 14-day window (after day 0, up to day 14)
      if (
        daysSinceAccepted < 1 ||
        daysSinceAccepted > POLICE_CLEARANCE_DEADLINE_DAYS
      ) {
        continue;
      }

      const daysRemaining = POLICE_CLEARANCE_DEADLINE_DAYS - daysSinceAccepted;

      // Check if police clearance has already been uploaded — joined against
      // User (matched by email, no direct FK). Requires an active account;
      // a candidate with no User row at all is excluded too.
      const candidateRows = await prisma.$queryRaw<
        Array<{
          id: string;
          fullName: string;
          email: string;
          positionAppliedFor: string;
          policeClearanceCertificate: boolean | null;
        }>
      >`
        SELECT c.id, c."fullName", c.email, c."positionAppliedFor", c."policeClearanceCertificate"
        FROM "Candidate" c
        JOIN "User" u ON u.email = c.email
        WHERE c.id = ${candidateId}
          AND c."isDeleted" = false
          AND u."isActive" = true
      `;

      const candidate = candidateRows[0];

      if (!candidate) {
        continue;
      }

      // Skip if police clearance is already uploaded
      if (candidate.policeClearanceCertificate === true) {
        continue;
      }

      // Also check if a police clearance document exists in CandidateDocument
      const policeClearanceDoc = await prisma.candidateDocument.findFirst({
        where: {
          candidateId: candidate.id,
          documentType: DOCUMENT_TYPES.POLICE_CLEARANCE,
        },
      });

      if (policeClearanceDoc) {
        continue;
      }

      logger.info(`Sending police clearance reminder to ${candidate.fullName} (${candidate.email}) - ${daysRemaining} day(s) remaining`);

      // Queue reminder email
      await emailQueueService.queuePoliceClearanceReminder({
        email: candidate.email,
        candidateName: candidate.fullName,
        position: candidate.positionAppliedFor,
        daysRemaining,
      });

      logger.info(`Police clearance reminder queued for ${candidate.fullName}`);
    }

    logger.info("Police clearance reminder cron completed");
  } catch (error) {
    logger.error("Police clearance reminder cron error", error);
  }
};

/**
 * Start cron scheduler - runs daily at 9 AM
 */
export const startPoliceClearanceReminderCron = () => {
  cron.schedule("0 9 * * *", async () => {
    await processPoliceClearanceReminders();
  });

  logger.info("Police Clearance Reminder Cron Scheduled daily at 9 AM");
};
