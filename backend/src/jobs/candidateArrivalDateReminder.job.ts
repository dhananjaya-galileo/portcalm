import cron from "node-cron";
import { prisma } from "../lib/prisma";
import { Logger } from "../utils/logger";
import { emailQueueService } from "../services/queues/emailQueue.service";

const logger = Logger.getInstance();

const FIRST_REMINDER_DAYS = 7;
const RECURRING_REMINDER_DAYS = 14;

/**
 * Main processing logic for candidate arrival date reminders.
 *
 * For OVERSEAS candidates whose arrival date has not been set, triggered by either:
 * - LE path: Landing Endorsement issued (CandidateVisaImmigration.landingEndorsementIssuedDate), or
 * - Entry Visa / POEA path: approved Invitation Letter document (CandidateDocument "INVITE-LETTER")
 *
 * - Day 7 from the trigger milestone: send first reminder
 * - Day 14 onwards: send daily reminders until arrival date is updated
 *
 * Email goes to division ER (fallback: division head).
 * HRBP and HRBP head are CC'd.
 */
export const processCandidateArrivalDateReminders = async () => {
  logger.info("Running candidate arrival date reminder cron...");
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  try {
    // Find candidates with no arrival date set, reached via the LE path or the
    // Invitation Letter path (merged here — both used to fire the identical
    // "Employee Arrival Date Required" email from two separate crons).
    // Filters inline in SQL (rather than fetching then filtering in JS):
    //  - OnboardingForm.id === Candidate.id — exclude withdrawn/rejected applications.
    //  - User matched by email — exclude if their account was deactivated.
    const candidates = await prisma.$queryRaw<
      Array<{
        id: string;
        fullName: string;
        subdivisionCode: string | null;
        milestoneDate: Date | null;
      }>
    >`
      SELECT c.id, c."fullName", c."subdivisionCode",
        COALESCE(cvi."landingEndorsementIssuedDate", doc."milestoneDate") AS "milestoneDate"
      FROM "Candidate" c
      LEFT JOIN LATERAL (
        SELECT "landingEndorsementIssuedDate"
        FROM "CandidateVisaImmigration"
        WHERE "candidateId" = c.id
          AND "relationWithCandidate" = 'SELF'
        LIMIT 1
      ) cvi ON true
      LEFT JOIN LATERAL (
        SELECT COALESCE("approvedAt", "uploadedAt") AS "milestoneDate"
        FROM "CandidateDocument"
        WHERE "candidateId" = c.id
          AND "documentType" = 'INVITE-LETTER'
          AND "isApproved" = true
        ORDER BY COALESCE("approvedAt", "uploadedAt") DESC
        LIMIT 1
      ) doc ON true
      LEFT JOIN "OnboardingForm" f ON f.id = c.id
      LEFT JOIN "User" u ON u.email = c.email
      WHERE c."arrivalDateTime" IS NULL
        AND c."isDeleted" = false
        AND (
          (c."isLeVisaIssued" = true AND cvi."landingEndorsementIssuedDate" IS NOT NULL)
          OR doc."milestoneDate" IS NOT NULL
        )
        AND (f.status IS NULL OR f.status NOT IN ('REJECTED', 'CANCELLED'))
        AND u."isActive" = true
    `;

    logger.info(`Found ${candidates.length} candidate(s) with no arrival date set`);

    for (const candidate of candidates) {
      if (!candidate.milestoneDate) {
        continue;
      }

      const milestoneDate = new Date(candidate.milestoneDate);
      milestoneDate.setHours(0, 0, 0, 0);

      const daysSinceMilestone = Math.floor(
        (today.getTime() - milestoneDate.getTime()) / (1000 * 60 * 60 * 24),
      );

      // Send first reminder on day 7, then daily from day 14 onwards
      const shouldSendReminder =
        daysSinceMilestone === FIRST_REMINDER_DAYS || daysSinceMilestone >= RECURRING_REMINDER_DAYS;

      if (!shouldSendReminder) {
        continue;
      }

      // Resolve subdivision to get recipients
      if (!candidate.subdivisionCode) {
        logger.warn(`Candidate ${candidate.fullName} has no subdivisionCode, skipping`);
        continue;
      }

      const subdivision = await prisma.subDivisions.findUnique({
        where: { lobCode: candidate.subdivisionCode },
        select: {
          divisionEr: { select: { email: true } },
          divisionHead: { select: { email: true } },
          hrbp: { select: { email: true } },
          hrbpHead: { select: { email: true } },
        },
      });

      if (!subdivision) {
        logger.warn(`Subdivision not found for code ${candidate.subdivisionCode}, skipping ${candidate.fullName}`);
        continue;
      }

      // Primary recipient: division ER, fallback to division head
      const primaryEmail =
        subdivision.divisionEr?.email ?? subdivision.divisionHead?.email;

      if (!primaryEmail) {
        logger.warn(`No division ER or division head email for subdivision ${candidate.subdivisionCode}, skipping ${candidate.fullName}`);
        continue;
      }

      // CC: HRBP and HRBP head (filter out nulls)
      const ccEmails = [
        subdivision.hrbp?.email,
        subdivision.hrbpHead?.email,
      ].filter((e): e is string => Boolean(e));

      logger.info(`Sending arrival date reminder for ${candidate.fullName} (day ${daysSinceMilestone} since trigger) to ${primaryEmail}`);

      await emailQueueService.queueEmployeeArrivalDateRequired({
        email: primaryEmail,
        employeeName: candidate.fullName,
        cc: ccEmails.length > 0 ? ccEmails : undefined,
      });

      logger.info(`Arrival date reminder queued for ${candidate.fullName}`);
    }

    logger.info("Candidate arrival date reminder cron completed");
  } catch (error) {
    logger.error("Candidate arrival date reminder cron error", error);
  }
};

/**
 * Start cron scheduler - runs daily at 9 AM
 */
export const startCandidateArrivalDateReminderCron = () => {
  cron.schedule("0 9 * * *", async () => {
    await processCandidateArrivalDateReminders();
  });

  logger.info("Candidate Arrival Date Reminder Cron Scheduled daily at 9 AM");
};
