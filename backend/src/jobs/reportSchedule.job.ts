import cron from "node-cron";
import { ENV } from "../config/env";
import { Logger } from "../utils/logger";
import { reportDeliveryService } from "../modules/adminReports/services/reportDelivery.service";

const logger = Logger.getInstance();

export const processReportSchedules = async () => {
  logger.info("Running report schedule cron...");
  try {
    const results = await reportDeliveryService.processDueSchedules();
    if (results.length > 0) {
      logger.info(
        `Report schedule cron completed: ${results.filter((r) => r.success).length}/${results.length} succeeded`,
      );
    }
  } catch (err) {
    logger.error("Report schedule cron failed:", err);
  }
};

export const startReportScheduleCron = () => {
  if (!ENV.ENABLE_REPORT_SCHEDULE_EMAIL) {
    logger.info(
      "Report schedule cron skipped (ENABLE_REPORT_SCHEDULE_EMAIL=false)",
    );
    return;
  }

  cron.schedule("0 8 * * *", processReportSchedules);
  logger.info("Report schedule cron started (daily at 8 AM)");
};
