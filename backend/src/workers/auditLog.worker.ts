// workers/auditLog.worker.ts
import { Worker, Job } from "bullmq";
import { queueConnection } from "../config/queue.config";
import { AuditLogQueueJobData } from "../services/queues/auditLogQueue.service";
import { prismaSecondary } from "../lib/prismaSecondary";
import AuditLogRepository from "../modules/audit/repositories/audit.repository";
import { Logger } from "../utils/logger";

const logger = Logger.getInstance();

class AuditLogWorker {
  private worker: Worker;

  constructor() {
    this.worker = new Worker(
      "audit-log-writes",
      async (job: Job<AuditLogQueueJobData>) => {
        const { storage, payload } = job.data;
        // BullMQ round-trips job.data through JSON in Redis, so createdAt
        // (set at enqueue time, i.e. the real event time) arrives here as an
        // ISO string, not a Date. Mongoose casts that back automatically, but
        // Prisma's DateTime column needs an actual Date instance.
        const record = { ...payload, createdAt: new Date(payload.createdAt as any) };
        if (storage === "mongo") {
          await AuditLogRepository.create(record);
        } else {
          await prismaSecondary.auditLog.create({ data: record as any });
        }
      },
      { connection: queueConnection },
    );

    this.setupEventListeners();
  }

  private setupEventListeners() {
    this.worker.on("failed", (job, err) => {
      const maxAttempts = job?.opts.attempts ?? 1;
      const exhausted = (job?.attemptsMade ?? 0) >= maxAttempts;
      if (!exhausted) {
        logger.warn(`[AuditLogWorker] Attempt ${job?.attemptsMade} failed, retrying: ${err.message}`);
        return;
      }
      // ponytail: logged only, no paging/alerting integration exists in this
      // codebase yet — wire this into whatever alert channel is added later.
      // Payload (before/after snapshots can hold NIC/passport/bank fields) is
      // deliberately not logged — it's recoverable from the failed job itself
      // via removeOnFail retention instead.
      logger.error(
        `[AuditLogWorker] Giving up after ${job?.attemptsMade} attempts — audit trail now has a gap`,
        {
          jobId: job?.id,
          entity: (job?.data?.payload as any)?.entity,
          action: (job?.data?.payload as any)?.action,
          error: err.message,
        },
      );
    });

    this.worker.on("error", (err) => logger.error("[AuditLogWorker] Worker error", err));
  }

  async close() {
    await this.worker.close();
  }
}

export const auditLogWorker = new AuditLogWorker();

process.on("SIGTERM", async () => {
  await auditLogWorker.close();
});

process.on("SIGINT", async () => {
  await auditLogWorker.close();
});
