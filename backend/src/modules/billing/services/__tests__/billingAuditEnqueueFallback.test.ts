import { describe, it, expect, vi, beforeEach } from "vitest";

const { enqueue, record, logError, logWarn } = vi.hoisted(() => ({
  enqueue: vi.fn(),
  record: vi.fn(),
  logError: vi.fn(),
  logWarn: vi.fn(),
}));

vi.mock("../../../../services/queues/billingAuditLogQueue.service", () => ({
  billingAuditLogQueueService: { enqueue: (...args: unknown[]) => enqueue(...args) },
}));
vi.mock("../billingAuditOutbox.service", () => ({
  billingAuditOutboxService: { record: (...args: unknown[]) => record(...args) },
}));
vi.mock("../../../../config/env", () => ({ ENV: { AUDIT_LOG_STORAGE: "postgres" } }));
vi.mock("../../../../context/requestContext", () => ({
  requestContext: { getStore: () => ({ user: { id: "u1", email: "a@b.c", role: "PAYROLL_HEAD" } }) },
}));
vi.mock("../../../../utils/logger", () => ({
  Logger: { getInstance: () => ({ info: vi.fn(), warn: logWarn, error: logError }) },
}));
vi.mock("../../../../../prisma/generated/prisma/client", () => ({ BillingCategory: {} }));

import { BillingAuditService } from "../billing.audit.service";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("billing audit when the queue write fails", () => {
  beforeEach(() => {
    enqueue.mockReset();
    record.mockReset();
    logError.mockReset();
    logWarn.mockReset();
  });

  it("saves the entry to the outbox instead of losing it", async () => {
    enqueue.mockImplementation(async () => { throw new Error("Redis unavailable"); });
    record.mockResolvedValue(undefined);

    new BillingAuditService().transactionCreated({ id: "t1", billingPeriodId: "p1" } as any);
    await flush();

    expect(record).toHaveBeenCalledTimes(1);
    expect(record.mock.calls[0][0].storage).toBe("postgres");
    expect(record.mock.calls[0][0].payload.action).toBe("TRANSACTION_CREATED");
    expect(logError).not.toHaveBeenCalled();
    expect(logWarn).toHaveBeenCalled();
  });

  it("does not touch the outbox when the queue write works", async () => {
    enqueue.mockResolvedValue({});

    new BillingAuditService().transactionCreated({ id: "t1", billingPeriodId: "p1" } as any);
    await flush();

    expect(record).not.toHaveBeenCalled();
  });

  it("logs that the entry is lost only when the outbox write fails too", async () => {
    enqueue.mockImplementation(async () => { throw new Error("Redis unavailable"); });
    record.mockImplementation(async () => { throw new Error("database down"); });

    new BillingAuditService().transactionCreated({ id: "t1", billingPeriodId: "p1" } as any);
    await flush();

    expect(logError).toHaveBeenCalledTimes(1);
    expect(String(logError.mock.calls[0][0])).toContain("entry lost");
  });
});
