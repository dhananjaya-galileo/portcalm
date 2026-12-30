// services/queues/auditLogQueue.service.ts
import { Queue } from "bullmq";
import { queueConnection } from "../../config/queue.config";
import { Logger } from "../../utils/logger";

const logger = Logger.getInstance();

export const AUDIT_LOG_JOB = "audit-log-write";

export interface AuditLogQueueJobData {
  storage: "mongo" | "postgres";
  payload: Record<string, unknown>;
}

class AuditLogQueueService {
  private queue: Queue;

  constructor() {
    this.queue = new Queue("audit-log-writes", { connection: queueConnection });
    this.queue.on("error", (err) => logger.error("[AuditLogQueue] Queue error", err));
  }

  async enqueue(data: AuditLogQueueJobData) {
    return this.queue.add(AUDIT_LOG_JOB, data, {
      attempts: 5,
      backoff: { type: "exponential", delay: 5000 },
      removeOnComplete: true,
      removeOnFail: { age: 7 * 24 * 3600 },
    });
  }
}

export const auditLogQueueService = new AuditLogQueueService();
