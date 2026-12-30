import cron from "node-cron";
import { ENV } from "../config/env";
import { Logger } from "../utils/logger";
import { emailQueueService } from "../services/queues/emailQueue.service";
import { getExpiredEmailCounts } from "../services/queues/emailExpiry.service";
import { getBrevoAccountStatus, getBrevoDeliveryStats } from "../services/brevoAccount.service";
import { sendOpsAlert } from "../services/opsAlert.service";

const logger = Logger.getInstance();

const PROBE_INTERVAL_MS = 15 * 60 * 1000;

// Delivery check over Brevo's last 2 days (today + yesterday).
const DELIVERY_MIN_REQUESTS = 50; // below this, percentages are noise
const DELIVERY_RATE_ALERT_BELOW = 0.9; // under 90% of accepted emails delivered
const BAD_EVENT_RATE_ALERT_ABOVE = 0.005; // 0.5% hard bounces + complaints; Brevo suspends near 1%
const PENDING_RATE_ALERT_ABOVE = 0.05; // 5% accepted with no delivery/bounce outcome yet

/**
 * Checks, every 15 minutes, the things that failed silently in the Brevo credit outage:
 * provider credits, delivery and bounce rates, whether a worker is consuming the queue,
 * backlog size, permanent failures and expired emails. Alerts go out through AWS SES and the
 * optional chat webhook (see opsAlert.service), never through Brevo.
 * Recipient addresses are never included in alerts.
 */
export const processEmailHealthProbe = async () => {
  try {
    // 1. Provider account and credits
    if (ENV.EMAIL_PROVIDER === "brevo") {
      const brevo = await getBrevoAccountStatus();
      logger.info(`[EmailHealthProbe] Brevo ok=${brevo.ok} credits=${brevo.credits}`);

      if (!brevo.ok) {
        await sendOpsAlert(
          "brevo-account-error",
          `Brevo account check failed (${brevo.error}). Email may not be going out.`,
        );
      } else if (
        brevo.credits !== null &&
        brevo.credits < ENV.BREVO_CREDIT_ALERT_THRESHOLD
      ) {
        await sendOpsAlert(
          "brevo-credits-low",
          `Brevo credits low: ${brevo.credits} left (alert below ${ENV.BREVO_CREDIT_ALERT_THRESHOLD}). ` +
            "Top up now. When credits run out, emails stop going out without any send error.",
        );
      }

      const stats = await getBrevoDeliveryStats();
      if (stats.ok && stats.requests >= DELIVERY_MIN_REQUESTS) {
        const deliveredRate = stats.delivered / stats.requests;
        const badRate = stats.badEvents / stats.requests;
        const pendingRate = stats.pending / stats.requests;
        logger.info(
          `[EmailHealthProbe] Brevo 2-day delivery ${stats.delivered}/${stats.requests} ` +
            `(${pct(deliveredRate)}), bounces+complaints ${stats.badEvents} (${pct(badRate)}), ` +
            `pending ${stats.pending} (${pct(pendingRate)})`,
        );

        if (deliveredRate < DELIVERY_RATE_ALERT_BELOW) {
          await sendOpsAlert(
            "brevo-delivery-low",
            `Only ${pct(deliveredRate)} of emails were delivered in the last 2 days ` +
              `(${stats.delivered} of ${stats.requests} accepted by Brevo). ` +
              "Brevo is accepting mail it is not delivering. Check the email log and Brevo dashboard.",
          );
        }
        if (badRate > BAD_EVENT_RATE_ALERT_ABOVE) {
          await sendOpsAlert(
            "brevo-bounce-rate-high",
            `Hard bounces and spam complaints are at ${pct(badRate)} over the last 2 days ` +
              `(${stats.badEvents} of ${stats.requests}). Brevo suspends accounts near 1%.`,
          );
        }
        if (pendingRate > PENDING_RATE_ALERT_ABOVE) {
          // Log only, no sendOpsAlert: a nonzero pending rate is often just in-flight
          // soft-bounce retries or very recent sends not yet resolved — logging it keeps it
          // visible without paging on noise that isn't necessarily a real problem.
          logger.error(
            `[EmailHealthProbe] Brevo pending rate elevated: ${stats.pending} email(s) ` +
              `(${pct(pendingRate)}) accepted with no delivery/bounce outcome yet.`,
          );
        }
      } else if (!stats.ok) {
        logger.warn(`[EmailHealthProbe] Brevo delivery report unavailable: ${stats.error}`);
      }
    }

    // 2. Queue: worker connected, backlog, permanent failures
    const queue = await emailQueueService.getQueueStats();
    const backlog = queue.waiting + queue.prioritized;

    if (queue.workers === 0) {
      await sendOpsAlert(
        "email-worker-down",
        `No email worker is connected to the queue. ${backlog} email(s) waiting. Restart the worker process.`,
      );
    }

    if (backlog > ENV.EMAIL_BACKLOG_ALERT_THRESHOLD) {
      await sendOpsAlert(
        "email-backlog",
        `${backlog} emails waiting in the queue (alert above ${ENV.EMAIL_BACKLOG_ALERT_THRESHOLD}).`,
      );
    }

    const failures = await emailQueueService.getRecentFailures(Date.now() - PROBE_INTERVAL_MS);
    if (failures.length > 0) {
      const byType = summarise(failures.map((f) => f.name));
      await sendOpsAlert(
        "email-failures",
        `${failures.length} email(s) failed after all retries in the last 15 min (${byType}). ` +
          `Latest error: ${failures[0].failedReason ?? "unknown"}`,
      );
    }

    // 3. Emails dropped by the expiry check today: a sign the queue was stalled
    const expired = await getExpiredEmailCounts();
    const expiredTotal = Object.values(expired).reduce((sum, n) => sum + n, 0);
    if (expiredTotal > 0) {
      const byType = Object.entries(expired)
        .map(([name, n]) => `${name}: ${n}`)
        .join(", ");
      await sendOpsAlert(
        "email-expired",
        `${expiredTotal} email(s) expired in the queue today and were not sent (${byType}).`,
      );
    }
  } catch (error) {
    logger.error("[EmailHealthProbe] Probe failed", error);
  }
};

function pct(rate: number): string {
  return `${(rate * 100).toFixed(1)}%`;
}

function summarise(names: string[]): string {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].map(([name, n]) => `${name}: ${n}`).join(", ");
}

/**
 * Start cron scheduler - runs every 15 minutes
 */
export const startEmailHealthProbeCron = () => {
  cron.schedule("*/15 * * * *", async () => {
    await processEmailHealthProbe();
  });

  logger.info("Email Health Probe Cron scheduled every 15 minutes");
};
