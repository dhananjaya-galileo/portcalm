import { ENV } from "../../../config/env";
import redis from "../../../lib/redis";
import { emailQueueService } from "../../../services/queues/emailQueue.service";

export interface EmailPipelineHealth {
  status: "healthy" | "degraded" | "unavailable";
  brevo: {
    configured: boolean;
    senderEmail: string | null;
  };
  redis: {
    ok: boolean;
    error: string | null;
  };
  queue: {
    waiting: number;
    prioritized: number;
    active: number;
    failed: number;
    delayed: number;
    workers: number | null;
  } | null;
  queueError: string | null;
  recentReportDeliveryFailures: Array<{
    id: string;
    failedReason: string | null;
    finishedOn: number | null;
  }>;
  guidance: string[];
}

export async function getEmailPipelineHealth(): Promise<EmailPipelineHealth> {
  const guidance: string[] = [];
  const brevoConfigured = Boolean(
    ENV.BREVO_API_KEY && ENV.BREVO_SENDER_EMAIL,
  );

  if (!brevoConfigured) {
    guidance.push("Set BREVO_API_KEY and BREVO_SENDER_EMAIL in backend environment.");
  }

  let redisOk = false;
  let redisError: string | null = null;

  try {
    if (redis.status !== "ready") {
      await redis.connect();
    }
    const pong = await redis.ping();
    redisOk = pong === "PONG";
  } catch (err) {
    redisError = err instanceof Error ? err.message : String(err);
    guidance.push(
      "Redis is not reachable. Start Redis or check REDIS_HOST / REDIS_PORT.",
    );
  }

  let queue = null;
  let queueError: string | null = null;
  let recentReportDeliveryFailures: EmailPipelineHealth["recentReportDeliveryFailures"] =
    [];

  if (redisOk) {
    try {
      queue = await emailQueueService.getQueueStats();
      recentReportDeliveryFailures =
        await emailQueueService.getRecentFailedReportDeliveryJobs(5);

      if (queue.failed > 0) {
        guidance.push(
          `${queue.failed} email job(s) failed in the queue. Check worker logs.`,
        );
      }
      const backlog = queue.waiting + queue.prioritized;
      if (queue.workers === 0) {
        guidance.push(
          "No email worker is connected to the queue. Start or restart the worker process.",
        );
      }
      if (backlog > 0) {
        guidance.push(
          `${backlog} email job(s) waiting. Ensure the email worker is running (npm run worker).`,
        );
      }
    } catch (err) {
      queueError = err instanceof Error ? err.message : String(err);
    }
  } else {
    guidance.push(
      "Scheduled email delivery requires Redis. Send Now can still attempt direct delivery if Brevo is configured.",
    );
  }

  guidance.push(
    "For background delivery, run the email worker: npm run worker (or npm run dev:all in backend).",
  );

  let status: EmailPipelineHealth["status"] = "healthy";
  if (!brevoConfigured || !redisOk) {
    status = "degraded";
  }
  if (!brevoConfigured && !redisOk) {
    status = "unavailable";
  }

  return {
    status,
    brevo: {
      configured: brevoConfigured,
      senderEmail: ENV.BREVO_SENDER_EMAIL ?? null,
    },
    redis: { ok: redisOk, error: redisError },
    queue,
    queueError,
    recentReportDeliveryFailures,
    guidance,
  };
}
