import cron from "node-cron";
import { Logger } from "../utils/logger";
import { EpfTrackingService } from "../modules/onboarding/services/epfTracking.service";

const logger = Logger.getInstance();
const epfTracking = new EpfTrackingService();

/** Weekly digest: everything still pending, one message per HRBP. */
export const processEpfTrackingWeeklyDigest = async () => {
  try {
    const sent = await epfTracking.sendReminders("weekly");
    logger.info(`EPF tracking weekly digest sent to ${sent} HRBP(s)`);
  } catch (error) {
    logger.error("EPF tracking weekly digest cron error", error);
  }
};

/** Daily nudge: only items past their due date. */
export const processEpfTrackingOverdueNudge = async () => {
  try {
    const sent = await epfTracking.sendReminders("overdue");
    logger.info(`EPF tracking overdue nudge sent to ${sent} HRBP(s)`);
  } catch (error) {
    logger.error("EPF tracking overdue nudge cron error", error);
  }
};

/**
 * HRBP EPF / ETF tracking reminders, sent until Form, Registration and B Card
 * are all done: a weekly digest on Monday at 8:30 AM, and an overdue nudge at
 * 8:30 AM on the other days (Monday's digest already covers overdue items).
 */
export const startEpfTrackingReminderCron = () => {
  cron.schedule("30 8 * * 1", processEpfTrackingWeeklyDigest);
  cron.schedule("30 8 * * 0,2-6", processEpfTrackingOverdueNudge);
  logger.info("EPF Tracking Reminder Cron Scheduled (weekly Mon 8:30 AM, overdue daily 8:30 AM)");
};
