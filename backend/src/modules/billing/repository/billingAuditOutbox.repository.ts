import type { Prisma } from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";

export class BillingAuditOutboxRepository {
  create(storage: string, payload: Prisma.InputJsonValue) {
    return prisma.billingAuditOutbox.create({ data: { storage, payload } });
  }

  findOldest(limit: number) {
    return prisma.billingAuditOutbox.findMany({ orderBy: { createdAt: "asc" }, take: limit });
  }

  delete(id: string) {
    return prisma.billingAuditOutbox.deleteMany({ where: { id } });
  }

  markFailed(id: string, error: string) {
    return prisma.billingAuditOutbox.updateMany({
      where: { id },
      data: { attempts: { increment: 1 }, lastError: error.slice(0, 500) },
    });
  }
}
