import cron from "node-cron";
import { prisma } from "../lib/prisma";
import { Logger } from "../utils/logger";
import { emailQueueService } from "../services/queues/emailQueue.service";

const logger = Logger.getInstance();

/**
 * Finds candidates whose invitation letter is approved but arrival date is not set,
 * and sends a reminder to the candidate and all subdivision role emails.
 */
export const processCandidateInvitationLetterArrivalReminders = async () => {
  logger.info("Running candidate invitation letter arrival date reminder cron...");

  try {
    const candidates = await prisma.candidate.findMany({
      where: {
        arrivalDateTime: null,
        isDeleted: false,
        documents: {
          some: {
            documentType: "INVITE-LETTER",
            isApproved: true,
          },
        },
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        subdivisionCode: true,
      },
    });

    logger.info(
      `Found ${candidates.length} candidate(s) with approved invitation letter but no arrival date`,
    );

    for (const candidate of candidates) {
      if (!candidate.subdivisionCode) {
        logger.warn(
          `Candidate ${candidate.fullName} has no subdivisionCode, skipping`,
        );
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
        logger.warn(
          `Subdivision not found for code ${candidate.subdivisionCode}, skipping ${candidate.fullName}`,
        );
        continue;
      }

      const subdivisionEmails = [
        subdivision.divisionEr?.email,
        subdivision.divisionHead?.email,
        subdivision.hrbp?.email,
        subdivision.hrbpHead?.email,
      ].filter((e): e is string => !!e);

      const recipients = [candidate.email, ...subdivisionEmails].filter(
        (e): e is string => !!e,
      );

      if (recipients.length === 0) {
        logger.warn(
          `No email recipients found for candidate ${candidate.fullName}, skipping`,
        );
        continue;
      }

      logger.info(
        `Sending invitation letter arrival reminder for ${candidate.fullName} to ${recipients.join(", ")}`,
      );

      await emailQueueService.queueEmployeeArrivalDateRequired({
        email: recipients,
        employeeName: candidate.fullName,
      });

      logger.info(
        `Invitation letter arrival reminder queued for ${candidate.fullName}`,
      );
    }

    logger.info(
      "Candidate invitation letter arrival date reminder cron completed",
    );
  } catch (error) {
    logger.error(
      "Candidate invitation letter arrival date reminder cron error",
      error,
    );
  }
};

/**
 * Start cron scheduler - runs daily at 9 AM
 */
export const startCandidateInvitationLetterArrivalReminderCron = () => {
  cron.schedule("0 9 * * *", async () => {
    await processCandidateInvitationLetterArrivalReminders();
  });

  logger.info(
    "Candidate Invitation Letter Arrival Date Reminder Cron scheduled daily at 9 AM",
  );
};
