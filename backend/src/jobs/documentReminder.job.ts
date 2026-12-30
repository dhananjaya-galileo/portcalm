import cron from "node-cron";
import { prisma } from "../lib/prisma";
import { Logger } from "../utils/logger";
import { emailQueueService } from "../services/queues/emailQueue.service";
import { DOCUMENT_TYPES } from "../config/documentTypes.config";

const logger = Logger.getInstance();

const DOCUMENT_DEADLINE_DAYS = 14;

const LOCAL_REQUIRED_DOCS = [
  { type: DOCUMENT_TYPES.NIC, label: "National Identity Card" },
  { type: DOCUMENT_TYPES.BIRTH_CERTIFICATE, label: "Birth Certificate" },
  {
    type: DOCUMENT_TYPES.POLICE_CLEARANCE,
    label: "Police Report",
  },
  {
    type: DOCUMENT_TYPES.EDUCATIONAL_CERTIFICATES,
    label: "Education Certificate (GCE O/L, GCE A/L & other)",
  },
  { type: DOCUMENT_TYPES.GRAMASEVAKA_REPORT, label: "Gramasevaka Report" },
] as const;

/**
 * Main document reminder processing logic.
 *
 * For LOCAL candidates who have accepted the offer letter:
 * - If they have NOT uploaded all required documents within 14 days,
 *   send a daily reminder email listing the missing documents.
 */
export const processDocumentReminders = async () => {
  logger.info("\n--- Running document reminder cron...");
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  try {
    // Find LOCAL candidates who accepted the offer (CANDIDATE role, APPROVED action)
    // and whose application is still active — exclude candidates whose form was
    // later withdrawn/rejected further down the onboarding pipeline.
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

    logger.info(
      `Found ${latestByForm.size} local candidate(s) who accepted the offer`,
    );

    for (const [candidateId, acceptedAt] of latestByForm) {
      const acceptedDate = new Date(acceptedAt);
      acceptedDate.setHours(0, 0, 0, 0);

      const daysSinceAccepted = Math.floor(
        (today.getTime() - acceptedDate.getTime()) / (1000 * 60 * 60 * 24),
      );

      // Only send reminders within the 14-day window (after day 0, up to day 14)
      if (daysSinceAccepted < 1 || daysSinceAccepted > DOCUMENT_DEADLINE_DAYS) {
        continue;
      }

      const daysRemaining = DOCUMENT_DEADLINE_DAYS - daysSinceAccepted;

      // Fetch candidate details — joined against User (matched by email, no
      // direct FK). Requires an active account; a candidate with no User row
      // at all (not yet provisioned) is excluded too.
      const candidateRows = await prisma.$queryRaw<
        Array<{
          id: string;
          fullName: string;
          email: string;
          positionAppliedFor: string;
        }>
      >`
        SELECT c.id, c."fullName", c.email, c."positionAppliedFor"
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

      // Fetch all uploaded required documents in one query
      const uploadedDocs = await prisma.candidateDocument.findMany({
        where: {
          candidateId: candidate.id,
          documentType: {
            in: LOCAL_REQUIRED_DOCS.map((d) => d.type as string),
          },
        },
        select: { documentType: true },
      });

      const uploadedTypes = new Set(uploadedDocs.map((d) => d.documentType));

      const missingDocuments = LOCAL_REQUIRED_DOCS.filter(
        (d) => !uploadedTypes.has(d.type),
      ).map((d) => d.label);

      // Nothing missing — skip this candidate
      if (missingDocuments.length === 0) {
        continue;
      }

      logger.info(
        `Sending document reminder to ${candidate.fullName} (${candidate.email}) - missing: ${missingDocuments.join(", ")} - ${daysRemaining} day(s) remaining`,
      );

      // Queue reminder email
      await emailQueueService.queueDocumentReminder({
        email: candidate.email,
        candidateName: candidate.fullName,
        position: candidate.positionAppliedFor,
        daysRemaining,
        missingDocuments,
      });

      logger.info(`Document reminder queued for ${candidate.fullName}`);
    }

    logger.info("Document reminder cron completed\n");
  } catch (error) {
    logger.error("Document reminder cron error", error);
  }
};

/**
 * Start cron scheduler - runs daily at 9 AM
 */
export const startDocumentReminderCron = () => {
  cron.schedule("0 9 * * *", async () => {
    await processDocumentReminders();
  });

  logger.info("Document Reminder Cron Scheduled daily at 9 AM");
};
