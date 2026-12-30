import cron from "node-cron";
import { prisma } from "../lib/prisma";
import { Logger } from "../utils/logger";

const logger = Logger.getInstance();

export const startNotificationCleanupCron = (): void => {
  // Run every night at 2 AM
  cron.schedule("0 2 * * *", async () => {
    logger.info("[NotificationCleanup] Starting nightly notification cleanup...");

    try {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const result = await prisma.notification.deleteMany({
        where: {
          isRead: true,
          isPermanent: false,
          createdAt: {
            lt: thirtyDaysAgo,
          },
        },
      });

      logger.info(
        `[NotificationCleanup] Cleanup complete. Deleted ${result.count} notifications older than 30 days.`
      );
    } catch (error: any) {
      logger.error("[NotificationCleanup] Cleanup failed:", {
        message: error.message,
        stack: error.stack,
      });
    }
  });

  logger.info("[NotificationCleanup] Notification cleanup cron scheduled - 2 AM daily");
};
