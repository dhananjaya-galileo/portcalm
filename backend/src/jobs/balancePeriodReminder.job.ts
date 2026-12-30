import cron from "node-cron";
import { Logger } from "../utils/logger";
import { emailQueueService } from "../services/queues/emailQueue.service";
import { NotificationService } from "../modules/hris/services/notification.service";
import { BalancePeriodService } from "../modules/visa/services/balancePeriod.service";

const logger = Logger.getInstance();
const balancePeriodService = new BalancePeriodService();
const notificationService = new NotificationService();

const formatDay = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Colombo" });

/**
 * Balance period restamping reminders. For employees and dependants still on
 * the 6-month RV, 3 months, 6 weeks and 4 weeks before it expires: email and
 * notify the division (Division ER, Division Head, HRBP, HRBP Head), the Visa
 * Team and the employee. These replace the normal 6/4-week renewal reminders
 * while the balance period is pending.
 */
export const processBalancePeriodReminders = async () => {
  logger.info("Running balance period restamp reminder cron...");

  try {
    const reminders = await balancePeriodService.getDueReminders(new Date());
    logger.info(`Found ${reminders.length} balance period restamp reminder(s) due today`);

    for (const r of reminders) {
      const rvExpiryDate = formatDay(r.rvExpiryDate);
      const holder = r.relation === "SELF" ? r.employeeName : `${r.holderName} (${r.relation.toLowerCase()} of ${r.employeeName})`;

      if (r.emails.length > 0) {
        await emailQueueService.queueBalancePeriodRestampReminder({
          email: r.emails,
          employeeName: r.employeeName,
          holderName: r.holderName,
          relation: r.relation,
          rvExpiryDate,
          timeRemaining: r.timeRemaining,
        });
      }

      if (r.userIds.length > 0) {
        await notificationService.createForUsers(r.userIds, {
          title: "Balance Period Restamping Reminder",
          message: `The 6-month RV of ${holder} expires on ${rvExpiryDate} (${r.timeRemaining} left). Please hand over the passport for the balance period restamping.`,
          // Same values as the contract renewal reminder
          type: r.reminder === "3_MONTHS" ? "warning" : "urgent",
          priority: r.reminder === "3_MONTHS" ? "medium" : "high",
          isActionRequired: true,
          employeeId: r.employeeId,
          candidateName: r.employeeName,
          metadata: {
            reminderType: `BALANCE_PERIOD_${r.reminder}`,
            visaImmigrationId: r.visaImmigrationId,
            rvExpiryDate: r.rvExpiryDate.toISOString(),
          },
        });
      }
    }

    logger.info("Balance period restamp reminder cron completed");
  } catch (error) {
    logger.error("Balance period restamp reminder cron error", error);
  }
};

/**
 * Start cron scheduler - runs daily at 9 AM
 */
export const startBalancePeriodReminderCron = () => {
  cron.schedule("0 9 * * *", async () => {
    await processBalancePeriodReminders();
  });

  logger.info("Balance Period Reminder Cron Scheduled daily at 9 AM");
};
