import {
  ApprovalAction,
  Prisma,
  RehireExemptionType,
} from "../../../../prisma/generated/prisma/client";
import { getPrismaClient, prisma } from "../../../lib/prisma";

export class RehireExemptionRepository {
  findApprovedUnconsumedExemption(
    employeeId: string,
    exemptionType: RehireExemptionType,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.rehireExemptionRequest.findFirst({
      where: { employeeId, exemptionType, status: "APPROVED", consumedAt: null },
    });
  }

  create(
    data: {
      employeeId: string;
      exemptionType: RehireExemptionType;
      reason: string;
      requestedBy: string;
      currentStepOrder: number | null;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.rehireExemptionRequest.create({ data });
  }

  findById(id: string) {
    return prisma.rehireExemptionRequest.findUnique({
      where: { id },
      include: { employee: { select: { id: true, fullName: true, employeeId: true } } },
    });
  }

  /** Pending requests currently sitting at one of the given step orders (the
   *  service resolves which orders the caller's role is allowed to act on,
   *  by reading RehireExemptionApprovalStep.allowedRoles — no FK join exists
   *  between the two tables since the step config is independently editable). */
  findPendingAtStepOrders(stepOrders: number[]) {
    if (stepOrders.length === 0) return Promise.resolve([]);
    return prisma.rehireExemptionRequest.findMany({
      where: {
        status: "PENDING",
        currentStepOrder: { in: stepOrders },
      },
      orderBy: { createdAt: "asc" },
      include: { employee: { select: { id: true, fullName: true, employeeId: true } } },
    });
  }

  updateCurrentStep(id: string, stepOrder: number | null, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.rehireExemptionRequest.update({
      where: { id },
      data: { currentStepOrder: stepOrder },
    });
  }

  updateStatus(
    id: string,
    status: "PENDING" | "APPROVED" | "REJECTED",
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.rehireExemptionRequest.update({
      where: { id },
      data: { status },
    });
  }

  markConsumed(id: string, formId: string, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.rehireExemptionRequest.update({
      where: { id },
      data: { consumedAt: new Date(), consumedByFormId: formId },
    });
  }

  createTransaction(
    data: {
      requestId: string;
      stepOrder: number;
      role: string;
      action: ApprovalAction;
      actedBy: string;
      comment?: string;
    },
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);
    return client.rehireExemptionTransaction.create({ data });
  }

  getTransactions(requestId: string) {
    return prisma.rehireExemptionTransaction.findMany({
      where: { requestId },
      orderBy: { actedAt: "asc" },
    });
  }

  // ── Approval step configuration (Super Admin) — mirrors billingApprovalFlow.repository.ts ──

  getSteps(includeInactive = true) {
    return prisma.rehireExemptionApprovalStep.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: { order: "asc" },
    });
  }

  getFirstActiveStep() {
    return prisma.rehireExemptionApprovalStep.findFirst({
      where: { isActive: true },
      orderBy: { order: "asc" },
    });
  }

  getNextActiveStep(afterOrder: number) {
    return prisma.rehireExemptionApprovalStep.findFirst({
      where: { isActive: true, order: { gt: afterOrder } },
      orderBy: { order: "asc" },
    });
  }

  getStepByOrder(order: number) {
    return prisma.rehireExemptionApprovalStep.findUnique({ where: { order } });
  }

  findStepById(id: string) {
    return prisma.rehireExemptionApprovalStep.findUnique({ where: { id } });
  }

  createStep(data: { order: number; label: string; allowedRoles: string[]; isActive?: boolean }) {
    return prisma.rehireExemptionApprovalStep.create({ data });
  }

  updateStep(
    id: string,
    data: { order?: number; label?: string; allowedRoles?: string[]; isActive?: boolean },
  ) {
    return prisma.rehireExemptionApprovalStep.update({ where: { id }, data });
  }

  deleteStep(id: string) {
    return prisma.rehireExemptionApprovalStep.delete({ where: { id } });
  }

  replaceSteps(steps: { order: number; label: string; allowedRoles: string[] }[]) {
    return prisma.$transaction(async (tx) => {
      await tx.rehireExemptionApprovalStep.deleteMany({});
      return tx.rehireExemptionApprovalStep.createMany({
        data: steps.map((s) => ({ ...s, isActive: true })),
      });
    });
  }
}
