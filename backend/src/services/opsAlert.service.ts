// services/opsAlert.service.ts
import axios from "axios";
import { SendEmailCommand } from "@aws-sdk/client-sesv2";
import redis from "../lib/redis";
import { ENV } from "../config/env";
import { sesClient } from "../config/ses.config";
import { Logger } from "../utils/logger";

const logger = Logger.getInstance();

const REPEAT_SUPPRESS_SECONDS = 60 * 60;

/**
 * Sends an operational alert to OPS_ALERT_EMAILS through AWS SES, and to the optional chat
 * webhook (Slack and Google Chat both accept `{ text }`). Deliberately does NOT use
 * mailerService: these alerts fire when Brevo is broken.
 *
 * The same `key` alerts at most once an hour, so a probe that runs every 15 minutes does not
 * flood inboxes while a problem is ongoing. With neither channel configured (local, UAT)
 * the alert is only logged.
 */
export async function sendOpsAlert(key: string, message: string): Promise<void> {
  logger.error(`[OPS ALERT] ${message}`);

  if (ENV.OPS_ALERT_EMAILS.length === 0 && !ENV.OPS_ALERT_WEBHOOK_URL) return;

  try {
    const firstInWindow = await redis.set(
      `ops-alert:${key}`,
      "1",
      "EX",
      REPEAT_SUPPRESS_SECONDS,
      "NX",
    );
    if (firstInWindow !== "OK") return;
  } catch (err) {
    logger.warn("Ops alert de-duplication unavailable (Redis down); sending anyway");
  }

  await Promise.all([sendAlertEmail(message), postAlertWebhook(message)]);
}

async function sendAlertEmail(message: string): Promise<void> {
  if (ENV.OPS_ALERT_EMAILS.length === 0) return;

  try {
    await sesClient.send(
      new SendEmailCommand({
        FromEmailAddress: ENV.OPS_ALERT_FROM,
        Destination: { ToAddresses: ENV.OPS_ALERT_EMAILS },
        Content: {
          Simple: {
            Subject: { Data: alertSubject(message) },
            Body: {
              Text: {
                Data:
                  `${message}\n\n` +
                  `Environment: ${ENV.NODE_ENV}\n` +
                  `Time: ${new Date().toISOString()}\n\n` +
                  "Sent by the Sonar email health probe through AWS SES, not Brevo. " +
                  "The same alert repeats at most once an hour while the problem lasts.",
              },
            },
          },
        },
      }),
    );
  } catch (err) {
    logger.error(
      `Failed to send ops alert email: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

async function postAlertWebhook(message: string): Promise<void> {
  if (!ENV.OPS_ALERT_WEBHOOK_URL) return;

  try {
    await axios.post(
      ENV.OPS_ALERT_WEBHOOK_URL,
      { text: `[Sonar ${ENV.NODE_ENV}] ${message}` },
      { timeout: 10_000 },
    );
  } catch (err) {
    // Never log the webhook URL: it is a credential.
    logger.error(
      `Failed to post ops alert: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

/** First sentence of the message, so the inbox shows what is wrong at a glance. */
function alertSubject(message: string): string {
  const first = message.split(/(?<=\.)\s/)[0];
  const short = first.length > 100 ? `${first.slice(0, 97)}...` : first;
  return `[Sonar ${ENV.NODE_ENV}] ${short}`;
}
