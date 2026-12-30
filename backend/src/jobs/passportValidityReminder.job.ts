import cron from "node-cron";
import { Logger } from "../utils/logger";
import { emailQueueService } from "../services/queues/emailQueue.service";
import { PassportValidityReminderService } from "../modules/visa/services/passportValidityReminder.service";

const logger = Logger.getInstance();
const service = new PassportValidityReminderService();

/**
 * Passport validity reminder: 6 and 4 weeks before an employee's passport
 * stops meeting the minimum validity required for their visa length
 * (configured per 1/2/3/4-year visa in System Config). Emails Division ER,
 * Division Head, HRBP, HRBP Head and the Visa Team / Visa Team Head.
 */
export const processPassportValidityReminders = async () => {
  logger.info("Running passport validity reminder cron...");
  try {
    const due = await service.getDueReminders();
    if (due.length === 0) {
      logger.info("Passport validity reminder cron: nothing due");
      return;
    }
    const visaTeamEmails = await service.getVisaTeamEmails();
    for (const r of due) {
      const email = await service.getRecipients(r.subdivisionCode, visaTeamEmails);
      if (email.length === 0) continue;
      logger.info(
        `Queuing passport validity reminder for ${r.employeeName} (${r.weeksRemaining} weeks) to ${email.join(", ")}`,
      );
      await emailQueueService.queuePassportValidityReminder({
        email,
        employeeName: r.employeeName,
        passportNumber: r.passportNumber,
        passportExpiryDate: PassportValidityReminderService.formatDate(r.passportExpiryDate),
        requiredMonths: r.requiredMonths,
        weeksRemaining: r.weeksRemaining,
      });
    }
    logger.info("Passport validity reminder cron completed");
  } catch (error) {
    logger.error("Passport validity reminder cron error", error);
  }
};

/** Runs daily at 9 AM, like the other reminder jobs. */
export const startPassportValidityReminderCron = () => {
  cron.schedule("0 9 * * *", async () => {
    await processPassportValidityReminders();
  });
  logger.info("Passport Validity Reminder Cron Scheduled daily at 9 AM");
};
