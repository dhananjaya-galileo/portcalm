import { BillingApprovalFlowType } from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";

export class BillingApprovalFlowRepository {
  async findAll(flowType: BillingApprovalFlowType) {
    return prisma.billingApprovalFlowStep.findMany({
      where: { flowType, isActive: true },
      orderBy: { order: "asc" },
    });
  }

  async findAllIncludingInactive(flowType: BillingApprovalFlowType) {
    return prisma.billingApprovalFlowStep.findMany({
      where: { flowType },
      orderBy: { order: "asc" },
    });
  }

  async findAllFlows() {
    return prisma.billingApprovalFlowStep.findMany({
      orderBy: [{ flowType: "asc" }, { order: "asc" }],
    });
  }

  async findById(id: string) {
    return prisma.billingApprovalFlowStep.findUnique({ where: { id } });
  }

  async findByOrder(flowType: BillingApprovalFlowType, order: number) {
    return prisma.billingApprovalFlowStep.findUnique({
      where: { flowType_order: { flowType, order } },
    });
  }

  async create(data: { flowType: BillingApprovalFlowType; order: number; label: string; allowedRoles: string[]; isActive?: boolean }) {
    return prisma.billingApprovalFlowStep.create({ data });
  }

  async update(id: string, data: { order?: number; label?: string; allowedRoles?: string[]; isActive?: boolean }) {
    return prisma.billingApprovalFlowStep.update({ where: { id }, data });
  }

  async delete(id: string) {
    return prisma.billingApprovalFlowStep.delete({ where: { id } });
  }

  async replaceFlow(
    flowType: BillingApprovalFlowType,
    steps: { order: number; label: string; allowedRoles: string[] }[],
  ) {
    return prisma.$transaction(async (tx) => {
      await tx.billingApprovalFlowStep.deleteMany({ where: { flowType } });
      return tx.billingApprovalFlowStep.createMany({
        data: steps.map((s) => ({ ...s, flowType, isActive: true })),
      });
    });
  }
}
