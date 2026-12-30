import cron from "node-cron";
import { Logger } from "../utils/logger";
import { UnauthorizedAbsenceRepository, UnauthorizedAbsenceStatus } from "../modules/hris/repository/unauthorizedAbsence.repository";
import { UnauthorizedAbsenceService } from "../modules/hris/services/unauthorized-absence.service";

const logger = Logger.getInstance();
const repository = new UnauthorizedAbsenceRepository();
const service = new UnauthorizedAbsenceService();

const DAYS_UNTIL_FIRST_NOTICE = 2;
const DAYS_UNTIL_FINAL_NOTICE = 5;
const DAYS_AFTER_FINAL_NOTICE_UNTIL_TERMINATION = 5;
const HOURS_UNTIL_CONTACT_REMINDER = 24;

function daysSince(date: Date): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const from = new Date(date);
  from.setHours(0, 0, 0, 0);
  return Math.floor((today.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
}

// Precise elapsed hours (not midnight-normalized) — the 24h contact-attempt
// window is a literal time-of-day deadline, unlike the day-N escalation checks above.
function hoursSince(date: Date): number {
  return (Date.now() - new Date(date).getTime()) / (1000 * 60 * 60);
}

export const processUnauthorizedAbsenceEscalations = async () => {
  logger.info("Running unauthorized absence escalation cron...");

  try {
    const cases = await repository.findOpenCasesForCron();

    for (const absenceCase of cases) {
      try {
        if (
          absenceCase.status === UnauthorizedAbsenceStatus.CONTACT_PENDING &&
          !absenceCase.contactReminderSentAt &&
          hoursSince(absenceCase.caseOpenedAt) >= HOURS_UNTIL_CONTACT_REMINDER
        ) {
          await service.sendContactAttemptReminder(absenceCase.id);
          logger.info(`Contact-attempt reminder sent for case ${absenceCase.id}`);
        }

        if (
          absenceCase.status === UnauthorizedAbsenceStatus.CONTACT_ATTEMPTED &&
          !absenceCase.firstNoticeTriggeredAt &&
          daysSince(absenceCase.caseOpenedAt) >= DAYS_UNTIL_FIRST_NOTICE
        ) {
          await service.triggerFirstNotice(absenceCase.id);
          logger.info(`First Notice triggered for case ${absenceCase.id}`);
          continue;
        }

        if (
          absenceCase.status === UnauthorizedAbsenceStatus.FIRST_NOTICE_ISSUED &&
          !absenceCase.finalNoticeTriggeredAt &&
          daysSince(absenceCase.caseOpenedAt) >= DAYS_UNTIL_FINAL_NOTICE
        ) {
          await service.triggerFinalNotice(absenceCase.id);
          logger.info(`Final Warning Notice triggered for case ${absenceCase.id}`);
          continue;
        }

        if (
          (absenceCase.status === UnauthorizedAbsenceStatus.FINAL_NOTICE_ISSUED ||
            absenceCase.status === UnauthorizedAbsenceStatus.REGISTERED_POST_SENT) &&
          absenceCase.finalNoticeIssuedAt &&
          daysSince(absenceCase.finalNoticeIssuedAt) >= DAYS_AFTER_FINAL_NOTICE_UNTIL_TERMINATION
        ) {
          await service.triggerTermination(absenceCase.id);
          logger.info(`Termination triggered for case ${absenceCase.id}`);
        }
      } catch (caseError) {
        logger.error(`Unauthorized absence cron failed for case ${absenceCase.id}`, caseError);
      }
    }

    logger.info("Unauthorized absence escalation cron completed");
  } catch (error) {
    logger.error("Unauthorized absence cron error", error);
  }
};

// Re-notifies whoever currently owns a pending DH/HR Ops/GM approval, twice a
// working day (9am + 2pm), for as long as it stays unresolved — runs independently
// of the escalation cron above.
export const processUnauthorizedAbsencePendingActionReminders = async () => {
  logger.info("Running unauthorized absence pending-action reminder cron...");

  try {
    const cases = await repository.findPendingActionCasesForReminder();

    for (const absenceCase of cases) {
      try {
        await service.sendPendingActionReminder(absenceCase.id);
      } catch (caseError) {
        logger.error(`Unauthorized absence reminder failed for case ${absenceCase.id}`, caseError);
      }
    }

    logger.info("Unauthorized absence pending-action reminder cron completed");
  } catch (error) {
    logger.error("Unauthorized absence pending-action reminder cron error", error);
  }
};

export const startUnauthorizedAbsenceCron = () => {
  cron.schedule("0 8 * * *", async () => {
    await processUnauthorizedAbsenceEscalations();
  });
  logger.info("Unauthorized Absence Escalation Cron Scheduled daily at 8am");

  cron.schedule("0 9 * * *", async () => {
    await processUnauthorizedAbsencePendingActionReminders();
  });
  cron.schedule("0 14 * * *", async () => {
    await processUnauthorizedAbsencePendingActionReminders();
  });
  logger.info("Unauthorized Absence Pending-Action Reminder Cron Scheduled daily at 9am and 2pm");
};
