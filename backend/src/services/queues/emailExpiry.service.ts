// services/queues/emailExpiry.service.ts
import { Job } from "bullmq";
import redis from "../../lib/redis";
import { ENV } from "../../config/env";
import { Logger } from "../../utils/logger";
import { EmailJobType } from "./emailQueue.service";

const logger = Logger.getInstance();

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const EXPIRED_COUNTER_TTL_SECONDS = 30 * 24 * 3600;

/**
 * How long after being queued an email is still worth sending.
 *
 * Types NOT listed here never expire. That is deliberate: contracts, offer letters,
 * service/allowance letters, credentials, formal notices and visa status updates must be
 * delivered however late. Only add a type here when a late copy is useless or misleading.
 */
const EMAIL_MAX_AGE_MS: Partial<Record<EmailJobType, number>> = {
  // Contain links that stop working
  [EmailJobType.PASSWORD_RESET]: ENV.RESET_PASSWORD_EXPIRES_IN * HOUR,
  [EmailJobType.VERIFICATION]: DAY,

  // Daily 9 AM cron reminders: tomorrow's run sends a fresh copy with current numbers
  [EmailJobType.DOCUMENT_REMINDER]: DAY,
  [EmailJobType.POLICE_CLEARANCE_REMINDER]: DAY,
  [EmailJobType.OFFER_RESPONSE_REMINDER]: DAY,
  [EmailJobType.EMPLOYEE_ARRIVAL_DATE_REQUIRED]: DAY,
  [EmailJobType.VISA_RENEWAL_REMINDER]: DAY,
  [EmailJobType.PASSPORT_VALIDITY_REMINDER]: DAY,
  [EmailJobType.PAYROLL_CONFIRMATION_REMINDER]: DAY,
  [EmailJobType.PAYROLL_CONFIRMATION_ESCALATION]: 2 * DAY,

  // Scheduled reports: the next run supersedes a stale one
  [EmailJobType.REPORT_DELIVERY]: 2 * DAY,
};

/** `job.timestamp` is set by BullMQ when the job is added, so jobs queued before this change are judged correctly too. */
export function isEmailJobExpired(job: Job): boolean {
  const maxAgeMs = EMAIL_MAX_AGE_MS[job.name as EmailJobType];
  if (maxAgeMs === undefined) return false;
  return Date.now() - job.timestamp > maxAgeMs;
}

function expiredCounterKey(day: string): string {
  return `email:expired:${day}`;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Counts expired emails per type per day so they show up in the health probe instead of only in logs. */
export async function recordExpiredEmail(jobName: string): Promise<void> {
  const key = expiredCounterKey(today());
  try {
    await redis.hincrby(key, jobName, 1);
    await redis.expire(key, EXPIRED_COUNTER_TTL_SECONDS);
  } catch (err) {
    logger.error("Failed to record expired email count", err);
  }
}

export async function getExpiredEmailCounts(day = today()): Promise<Record<string, number>> {
  const raw = await redis.hgetall(expiredCounterKey(day));
  return Object.fromEntries(Object.entries(raw).map(([name, n]) => [name, Number(n)]));
}
