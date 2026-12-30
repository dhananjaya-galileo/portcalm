// ============ CandidateApprovalTemplate Repository ============

import {
  CandidateApprovalTemplate,
  CandidateApprovalTemplateStep,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import type { CandidateEventType } from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";

class CandidateApprovalTemplateRepository {
  async create(
    data: Prisma.CandidateApprovalTemplateCreateInput,
  ): Promise<CandidateApprovalTemplate> {
    return prisma.candidateApprovalTemplate.create({ data });
  }

  async findById(id: string): Promise<CandidateApprovalTemplate | null> {
    return prisma.candidateApprovalTemplate.findUnique({ where: { id } });
  }

  async findByIdWithSteps(id: string) {
    return prisma.candidateApprovalTemplate.findUnique({
      where: { id },
      include: {
        steps: {
          orderBy: { stepOrder: "asc" },
          include: { role: { select: { id: true, name: true, displayName: true } } },
        },
      },
    });
  }

  async findAllWithSteps() {
    return prisma.candidateApprovalTemplate.findMany({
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
    const count = await prisma.candidateApprovalTemplate.count({ where: { id } });
    return count > 0;
  }

  async findByEventType(eventType: CandidateEventType): Promise<CandidateApprovalTemplate | null> {
    return prisma.candidateApprovalTemplate.findFirst({ where: { eventType } });
  }
}

class CandidateApprovalTemplateStepRepository {
  async create(
    data: Prisma.CandidateApprovalTemplateStepCreateInput,
  ): Promise<CandidateApprovalTemplateStep> {
    return prisma.candidateApprovalTemplateStep.create({ data });
  }

  async findByTemplateId(templateId: string): Promise<CandidateApprovalTemplateStep[]> {
    return prisma.candidateApprovalTemplateStep.findMany({
      where: { templateId },
      orderBy: { stepOrder: "asc" },
    });
  }

  async stepOrderExists(templateId: string, stepOrder: number): Promise<boolean> {
    const count = await prisma.candidateApprovalTemplateStep.count({
      where: { templateId, stepOrder },
    });
    return count > 0;
  }
}

export const candidateApprovalTemplateRepository = new CandidateApprovalTemplateRepository();
export const candidateApprovalTemplateStepRepository =
  new CandidateApprovalTemplateStepRepository();
