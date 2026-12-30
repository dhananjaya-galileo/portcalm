// ============ ApprovalTemplate Repository ============

import {
  ApprovalTemplate,
  ApprovalTemplateStep,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";

class ApprovalTemplateRepository {
  async create(data: Prisma.ApprovalTemplateCreateInput): Promise<ApprovalTemplate> {
    return prisma.approvalTemplate.create({ data });
  }

  async findById(id: string): Promise<ApprovalTemplate | null> {
    return prisma.approvalTemplate.findUnique({ where: { id } });
  }

  async findByIdWithSteps(id: string) {
    return prisma.approvalTemplate.findUnique({
      where: { id },
      include: {
        steps: {
          orderBy: { stepOrder: "asc" },
          include: { role: { select: { id: true, name: true, displayName: true } } },
        },
      },
    });
  }

  async findAll(): Promise<ApprovalTemplate[]> {
    return prisma.approvalTemplate.findMany({ orderBy: { name: "asc" } });
  }

  async findAllWithSteps() {
    return prisma.approvalTemplate.findMany({
      include: {
        steps: {
          orderBy: { stepOrder: "asc" },
          include: { role: { select: { id: true, name: true, displayName: true } } },
        },
      },
      orderBy: { name: "asc" },
    });
  }

  async exists(id: string): Promise<boolean> {
    const count = await prisma.approvalTemplate.count({ where: { id } });
    return count > 0;
  }
}

class ApprovalTemplateStepRepository {
  async create(
    data: Prisma.ApprovalTemplateStepCreateInput,
  ): Promise<ApprovalTemplateStep> {
    return prisma.approvalTemplateStep.create({ data });
  }

  async createMany(
    steps: {
      templateId: string;
      stepOrder: number;
      roleId: string;
      canSendBack?: boolean;
    }[],
  ): Promise<Prisma.BatchPayload> {
    return prisma.approvalTemplateStep.createMany({ data: steps });
  }

  async findByTemplateId(templateId: string): Promise<ApprovalTemplateStep[]> {
    return prisma.approvalTemplateStep.findMany({
      where: { templateId },
      orderBy: { stepOrder: "asc" },
    });
  }

  async stepOrderExists(templateId: string, stepOrder: number): Promise<boolean> {
    const count = await prisma.approvalTemplateStep.count({
      where: { templateId, stepOrder },
    });
    return count > 0;
  }
}

export const approvalTemplateRepository = new ApprovalTemplateRepository();
export const approvalTemplateStepRepository = new ApprovalTemplateStepRepository();
