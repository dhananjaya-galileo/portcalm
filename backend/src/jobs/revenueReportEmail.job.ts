import cron from "node-cron";
import { ENV } from "../config/env";
import { Logger } from "../utils/logger";
import { revenueReportEmailService } from "../modules/revenueReportEmail/services/revenueReportEmail.service";

const logger = Logger.getInstance();

export const processRevenueReportEmail = async () => {
  try {
    const run = await revenueReportEmailService.processDue();
    if (run) logger.info(`[RevenueReportEmail] ${run.reportMonth} report send finished: ${run.status}`);
  } catch (err) {
    logger.error("[RevenueReportEmail] Scheduled send failed", err);
  }
};

/**
 * Daily at 8 AM, sends the previous month's HR and Visa revenue reports once the configured
 * cut-off day and time have passed (a missed send goes out on the next check that month).
 */
export const startRevenueReportEmailCron = () => {
  // Outside production, scheduled sends would email real stakeholders from dev/QA data
  if (!ENV.isProduction && !ENV.ENABLE_REPORT_SCHEDULE_EMAIL) {
    logger.info("[RevenueReportEmail] Cron skipped outside production (set ENABLE_REPORT_SCHEDULE_EMAIL=true to enable)");
    return;
  }
  cron.schedule("0 8 * * *", processRevenueReportEmail);
  logger.info("[RevenueReportEmail] Revenue report email cron scheduled — checks daily at 8 AM");
};
