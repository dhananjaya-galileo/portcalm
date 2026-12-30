// workers/billingAuditLog.worker.ts
import { Worker, Job } from "bullmq";
import { queueConnection } from "../config/queue.config";
import { BillingAuditLogQueueJobData } from "../services/queues/billingAuditLogQueue.service";
import { prismaSecondary } from "../lib/prismaSecondary";
import { billingAuditOutboxService } from "../modules/billing/services/billingAuditOutbox.service";
import BillingAuditLogModel from "../modules/billing/models/billingAuditLog.schema";
import { Logger } from "../utils/logger";

const logger = Logger.getInstance();

// How often the outbox (entries whose queue write failed) is sent to the queue again.
const OUTBOX_DRAIN_INTERVAL_MS = 60_000;

class BillingAuditLogWorker {
  private worker: Worker;
  private drainTimer?: NodeJS.Timeout;
  private draining = false;

  constructor() {
    this.worker = new Worker(
      "billing-audit-log-writes",
      async (job: Job<BillingAuditLogQueueJobData>) => {
        const { storage, payload } = job.data;
        // payload.createdAt is set at enqueue time (the real event time), but
        // BullMQ round-trips job.data through JSON in Redis, turning it into an
        // ISO string. Mongoose casts that back automatically, but Prisma's
        // DateTime column needs an actual Date instance — reconstruct it here
        // so the schema default (stamped at write time) never wins instead.
        const record = { ...payload, createdAt: new Date(payload.createdAt as any) };
        if (storage === "mongo") {
          await BillingAuditLogModel.create(record);
        } else {
          await prismaSecondary.billingAuditLog.create({ data: record as any });
        }
      },
      { connection: queueConnection },
    );

    this.setupEventListeners();
    this.startOutboxDrain();
  }

  private startOutboxDrain() {
    const run = async () => {
      if (this.draining) return;
      this.draining = true;
      try {
        await billingAuditOutboxService.drain();
      } catch (err: unknown) {
        logger.error("[BillingAuditLogWorker] Outbox drain failed", err);
      } finally {
        this.draining = false;
      }
    };
    void run();
    this.drainTimer = setInterval(run, OUTBOX_DRAIN_INTERVAL_MS);
  }

  private setupEventListeners() {
    this.worker.on("failed", (job, err) => {
      const maxAttempts = job?.opts.attempts ?? 1;
      const exhausted = (job?.attemptsMade ?? 0) >= maxAttempts;
      if (!exhausted) {
        logger.warn(`[BillingAuditLogWorker] Attempt ${job?.attemptsMade} failed, retrying: ${err.message}`);
        return;
      }
      // ponytail: logged only, no paging/alerting integration exists in this
      // codebase yet — wire this into whatever alert channel is added later.
      // Payload (before/after snapshots can hold NIC/passport/bank fields) is
      // deliberately not logged — it's recoverable from the failed job itself
      // via removeOnFail retention instead.
      logger.error(
        `[BillingAuditLogWorker] Giving up after ${job?.attemptsMade} attempts — billing audit trail now has a gap`,
        {
          jobId: job?.id,
          entity: (job?.data?.payload as any)?.entity,
          action: (job?.data?.payload as any)?.action,
          billingPeriodId: (job?.data?.payload as any)?.billingPeriodId,
          error: err.message,
        },
      );
    });

    this.worker.on("error", (err) => logger.error("[BillingAuditLogWorker] Worker error", err));
  }

  async close() {
    if (this.drainTimer) clearInterval(this.drainTimer);
    await this.worker.close();
  }
}

export const billingAuditLogWorker = new BillingAuditLogWorker();

process.on("SIGTERM", async () => {
  await billingAuditLogWorker.close();
});

process.on("SIGINT", async () => {
  await billingAuditLogWorker.close();
});
