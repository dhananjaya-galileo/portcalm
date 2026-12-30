import { billingAuditLogQueueService } from "../../../services/queues/billingAuditLogQueue.service";
import { Logger } from "../../../utils/logger";
import { BillingAuditOutboxRepository } from "../repository/billingAuditOutbox.repository";

const logger = Logger.getInstance();

export interface BillingAuditOutboxEntry {
  storage: "mongo" | "postgres";
  payload: Record<string, unknown>;
}

/**
 * Keeps a billing audit entry when its queue write fails, then sends it to the
 * queue later. Nothing here logs the payload: before/after can hold NIC,
 * passport or bank fields.
 */
export class BillingAuditOutboxService {
  constructor(private readonly repository = new BillingAuditOutboxRepository()) {}

  /** Store an entry whose enqueue failed. Dates become ISO strings, as they do in Redis. */
  async record(entry: BillingAuditOutboxEntry) {
    const payload = JSON.parse(JSON.stringify(entry.payload));
    await this.repository.create(entry.storage, payload);
  }

  /** Send the oldest stored entries to the queue; delete each one only after it is queued. */
  async drain(limit = 100): Promise<{ sent: number; failed: number }> {
    const rows = await this.repository.findOldest(limit);
    let sent = 0;
    let failed = 0;
    for (const row of rows) {
      try {
        await billingAuditLogQueueService.enqueue({
          storage: row.storage as "mongo" | "postgres",
          payload: row.payload as Record<string, unknown>,
        });
        await this.repository.delete(row.id);
        sent++;
      } catch (err: unknown) {
        failed++;
        await this.repository.markFailed(row.id, err instanceof Error ? err.message : String(err));
        // The queue is still unreachable: stop, the rest would fail the same way.
        break;
      }
    }
    if (sent > 0 || failed > 0) {
      logger.info("[BillingAuditOutbox] Drain finished", { sent, failed });
    }
    return { sent, failed };
  }
}

export const billingAuditOutboxService = new BillingAuditOutboxService();
