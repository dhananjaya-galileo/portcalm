import { describe, it, expect, vi, beforeEach } from "vitest";

const { enqueue } = vi.hoisted(() => ({ enqueue: vi.fn() }));

vi.mock("../../../../services/queues/billingAuditLogQueue.service", () => ({
  billingAuditLogQueueService: { enqueue: (...args: unknown[]) => enqueue(...args) },
}));
vi.mock("../../../../utils/logger", () => ({
  Logger: { getInstance: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }) },
}));
vi.mock("../../repository/billingAuditOutbox.repository", () => ({
  BillingAuditOutboxRepository: class {},
}));

import { BillingAuditOutboxService } from "../billingAuditOutbox.service";

function makeRepo(rows: Array<{ id: string; storage: string; payload: unknown }> = []) {
  return {
    create: vi.fn().mockResolvedValue({}),
    findOldest: vi.fn().mockResolvedValue(rows),
    delete: vi.fn().mockResolvedValue({ count: 1 }),
    markFailed: vi.fn().mockResolvedValue({ count: 1 }),
  };
}

describe("BillingAuditOutboxService", () => {
  beforeEach(() => {
    enqueue.mockReset();
  });

  it("stores the entry with dates turned into ISO strings", async () => {
    const repo = makeRepo();
    const service = new BillingAuditOutboxService(repo as any);
    const createdAt = new Date("2026-12-12T10:00:00.000Z");

    await service.record({ storage: "postgres", payload: { action: "ENGINE_RUN", createdAt } });

    expect(repo.create).toHaveBeenCalledWith("postgres", {
      action: "ENGINE_RUN",
      createdAt: "2026-12-12T10:00:00.000Z",
    });
  });

  it("queues each stored entry in order and deletes it only after it is queued", async () => {
    const repo = makeRepo([
      { id: "a", storage: "postgres", payload: { n: 1 } },
      { id: "b", storage: "mongo", payload: { n: 2 } },
    ]);
    enqueue.mockResolvedValue({});
    const service = new BillingAuditOutboxService(repo as any);

    const result = await service.drain();

    expect(result).toEqual({ sent: 2, failed: 0 });
    expect(enqueue.mock.calls.map((c) => c[0])).toEqual([
      { storage: "postgres", payload: { n: 1 } },
      { storage: "mongo", payload: { n: 2 } },
    ]);
    expect(repo.delete.mock.calls.map((c) => c[0])).toEqual(["a", "b"]);
  });

  it("keeps the entry and stops when the queue is still down", async () => {
    const repo = makeRepo([
      { id: "a", storage: "postgres", payload: { n: 1 } },
      { id: "b", storage: "postgres", payload: { n: 2 } },
    ]);
    enqueue.mockImplementation(async () => { throw new Error("Redis unavailable"); });
    const service = new BillingAuditOutboxService(repo as any);

    const result = await service.drain();

    expect(result).toEqual({ sent: 0, failed: 1 });
    expect(repo.delete).not.toHaveBeenCalled();
    expect(repo.markFailed).toHaveBeenCalledTimes(1);
    expect(repo.markFailed).toHaveBeenCalledWith("a", "Redis unavailable");
    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it("does nothing when the outbox is empty", async () => {
    const repo = makeRepo([]);
    const service = new BillingAuditOutboxService(repo as any);

    expect(await service.drain()).toEqual({ sent: 0, failed: 0 });
    expect(enqueue).not.toHaveBeenCalled();
  });
});
