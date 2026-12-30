// services/queues/billingAuditLogQueue.service.ts
import { Queue } from "bullmq";
import { queueConnection } from "../../config/queue.config";
import { Logger } from "../../utils/logger";

const logger = Logger.getInstance();

export const BILLING_AUDIT_LOG_JOB = "billing-audit-log-write";

export interface BillingAuditLogQueueJobData {
  storage: "mongo" | "postgres";
  payload: Record<string, unknown>;
}

class BillingAuditLogQueueService {
  private queue: Queue;

  constructor() {
    // Separate queue from the generic audit log — a bulk billing engine run can
    // enqueue thousands of entries at once (one per candidate/employee billed),
    // and that burst should never delay or starve ordinary CRUD audit entries.
    this.queue = new Queue("billing-audit-log-writes", { connection: queueConnection });
    this.queue.on("error", (err) => logger.error("[BillingAuditLogQueue] Queue error", err));
  }

  async enqueue(data: BillingAuditLogQueueJobData) {
    return this.queue.add(BILLING_AUDIT_LOG_JOB, data, {
      attempts: 5,
      backoff: { type: "exponential", delay: 5000 },
      removeOnComplete: true,
      removeOnFail: { age: 7 * 24 * 3600 },
    });
  }
}

export const billingAuditLogQueueService = new BillingAuditLogQueueService();
