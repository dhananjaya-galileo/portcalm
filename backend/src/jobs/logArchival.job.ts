import cron from "node-cron";
import { Logger } from "../utils/logger";
import { LogArchivalService } from "../services/logArchival.service";

const logger = Logger.getInstance();

// Lazy — avoids a module-level throw if AWS_BUCKET_NAME is missing at import
// time, which would crash the server before any cron is registered.
let _archivalService: LogArchivalService | null = null;
function getArchivalService(): LogArchivalService {
  if (!_archivalService) _archivalService = new LogArchivalService();
  return _archivalService;
}

// ── Nightly upload ─────────────────────────────────────────────────────────
// Runs at 3 AM every day. Uploads the previous day's logs to S3 (compressed).

function localDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

async function uploadYesterdayLogs(): Promise<void> {
  const now = new Date();
  // Use local date components — toISOString() returns UTC, which at 3 AM in
  // UTC+5:30 is still the previous UTC day, causing a 2-day-behind offset.
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const date = localDateString(yesterday);

  logger.info(`[LogArchival] Starting nightly S3 upload for ${date}...`);

  try {
    const { uploaded, failed } = await getArchivalService().uploadDateLogsToS3(date);
    logger.info(`[LogArchival] Nightly upload complete — uploaded: ${uploaded}, failed: ${failed}`);
  } catch (err: any) {
    logger.error("[LogArchival] Nightly upload failed", { error: err.message, stack: err.stack });
  }
}

// ── Cleanup ────────────────────────────────────────────────────────────────
// Runs every 3 days at 4 AM.
// For each date older than 3 days: verify S3 backup, then delete from local.
// If not yet backed up, retry the upload before deleting.

async function cleanupOldLocalLogs(): Promise<void> {
  logger.info("[LogArchival] Starting local log cleanup...");

  const oldDates = getArchivalService().getDatesOlderThan(3);

  if (oldDates.length === 0) {
    logger.info("[LogArchival] No old local logs to clean up");
    return;
  }

  for (const date of oldDates) {
    try {
      const fullyBacked = await getArchivalService().isDateFullyBackedUp(date);

      if (!fullyBacked) {
        logger.warn(`[LogArchival] ${date} not fully backed up — retrying upload before cleanup`);
        const { uploaded, failed } = await getArchivalService().uploadDateLogsToS3(date);
        logger.info(`[LogArchival] Retry upload for ${date} — uploaded: ${uploaded}, failed: ${failed}`);

        // Only delete if the retry upload also succeeded
        const confirmedAfterRetry = await getArchivalService().isDateFullyBackedUp(date);
        if (!confirmedAfterRetry) {
          logger.warn(`[LogArchival] ${date} still not fully backed up after retry — skipping deletion`);
          continue;
        }
      }

      getArchivalService().deleteLocalDateLogs(date);
    } catch (err: any) {
      logger.error(`[LogArchival] Cleanup failed for ${date}`, { error: err.message });
    }
  }

  logger.info("[LogArchival] Local log cleanup complete");
}

// ── Scheduler ──────────────────────────────────────────────────────────────

export const startLogArchivalCron = (): void => {
  // Nightly at 3 AM: upload previous day's logs to S3
  cron.schedule("0 3 * * *", async () => {
    await uploadYesterdayLogs();
  });

  // Every 3 days at 4 AM: clean up local logs older than 3 days (if backed up)
  cron.schedule("0 4 */3 * *", async () => {
    await cleanupOldLocalLogs();
  });

  logger.info(
    "[LogArchival] Log archival cron scheduled — S3 upload at 3 AM daily, cleanup every 3 days at 4 AM"
  );
};
