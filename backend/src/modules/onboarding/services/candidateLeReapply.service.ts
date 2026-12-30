// candidateLeReapply.service.ts
import { prisma } from "../../../lib/prisma";
import { Prisma } from "../../../../prisma/generated/prisma/client";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import {
  CandidateEventType,
  ApprovalStatus,
  EventStatus,
  LeBatchPurpose,
} from "../../../../prisma/generated/prisma/enums";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { CandidateRepository } from "../repositories/candidate.repository";
import { LeWorkOrderService } from "../../visa/services/leWorkorder.service";
import { CandidateLeHistoryRepository } from "../repositories/candidateLeHistory.repository";

export interface LeReapplyPayload {
  newCommencementDate: string; // ISO date string
  contractPeriodYears: 1 | 2 | 3;
}

function calcContractEndDate(commencementDate: string, years: number): Date {
  const d = new Date(commencementDate);
  d.setFullYear(d.getFullYear() + years);
  return d;
}

export class CandidateLeReapplyService {
  private divisionsRepository = new DivisionsRepository();
  private candidateRepository = new CandidateRepository();
  private leWorkOrderService = new LeWorkOrderService();
  private candidateLeHistoryRepository = new CandidateLeHistoryRepository();

  async submitLeReapply(
    candidateId: string,
    createdBy: string,
    payload: LeReapplyPayload,
  ) {
    const { newCommencementDate, contractPeriodYears } = payload;

    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    // Block if there is already a pending/in-approval LE_REAPPLY event
    const existing = await prisma.candidateEvent.findFirst({
      where: {
        candidateId,
        eventType: CandidateEventType.LE_REAPPLY,
        status: { in: [EventStatus.PENDING, EventStatus.IN_APPROVAL] },
      },
    });
    if (existing) {
      throw new ErrorHandler(
        "A LE Reapply request is already pending approval for this candidate.",
        409,
      );
    }

    // Find active LE_REAPPLY approval template
    const template = await prisma.candidateApprovalTemplate.findFirst({
      where: { eventType: CandidateEventType.LE_REAPPLY, isActive: true },
      include: { steps: { orderBy: { stepOrder: "asc" } } },
    });
    if (!template) {
      throw new ErrorHandler(
        "No active approval template found for LE_REAPPLY. Please configure one in Approval settings.",
        400,
      );
    }
    if (!template.steps || template.steps.length === 0) {
      throw new ErrorHandler(
        "The LE_REAPPLY approval template has no steps configured.",
        400,
      );
    }

    const firstStep = template.steps[0];
    const newContractEndDate = calcContractEndDate(newCommencementDate, contractPeriodYears);

    return prisma.$transaction(async (tx) => {
      const event = await tx.candidateEvent.create({
        data: {
          candidateId,
          eventType: CandidateEventType.LE_REAPPLY,
          createdBy,
        },
      });

      await tx.candidateApproval.create({
        data: {
          eventId: event.id,
          templateId: template.id,
          currentStep: firstStep.stepOrder,
          pendingAtId: firstStep.id,
          status: ApprovalStatus.PENDING,
        },
      });

      await tx.candidateLeReapplyRequest.create({
        data: {
          eventId: event.id,
          newCommencementDate: new Date(newCommencementDate),
          contractPeriodYears,
          newContractEndDate,
          isApplied: false,
        },
      });

      return {
        success: true,
        message: "LE Reapply request submitted. Approval workflow has been initiated.",
        data: {
          eventId: event.id,
          totalSteps: template.steps.length,
        },
      };
    });
  }

  async getLeReapplyEventsByDivision(
    userId: string,
    params?: { page?: number; limit?: number; search?: string },
  ) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(1, params?.limit ?? 10));
    const search = params?.search?.trim() || undefined;
    const skip = (page - 1) * limit;

    const { productCodes, lobCodes } =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(userId);

    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );

    const whereClause = {
      eventType: CandidateEventType.LE_REAPPLY,
      candidate: {
        ...(filteredProductCodes.length
          ? { divisionCode: { in: filteredProductCodes } }
          : {}),
        ...(filteredLobCodes.length
          ? { subdivisionCode: { in: filteredLobCodes } }
          : {}),
        isDeleted: false,
      },
      ...(search
        ? {
            OR: [
              { candidate: { fullName: { contains: search, mode: "insensitive" as const } } },
              { candidate: { email: { contains: search, mode: "insensitive" as const } } },
              { candidate: { nicOrPassport: { contains: search, mode: "insensitive" as const } } },
              { candidate: { subdivisionCode: { contains: search, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };

    const include = {
      candidate: {
        select: {
          id: true,
          fullName: true,
          divisionCode: true,
          subdivisionCode: true,
          commencementDate: true,
          contractEndDate: true,
        },
      },
      leReapplyRequest: true,
      approval: {
        select: {
          id: true,
          currentStep: true,
          status: true,
          pendingAt: {
            select: {
              stepOrder: true,
              role: { select: { name: true, displayName: true } },
            },
          },
          transactions: {
            orderBy: { actedAt: "asc" as const },
            select: {
              id: true,
              stepOrder: true,
              action: true,
              comment: true,
              actedAt: true,
              user: { select: { name: true, email: true, role: true } },
            },
          },
        },
      },
    };

    const [events, totalCount] = await prisma.$transaction([
      prisma.candidateEvent.findMany({
        where: whereClause,
        include,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.candidateEvent.count({ where: whereClause }),
    ]);

    return {
      events,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
      },
    };
  }

  async getLeReapplyEventsForApproval(
    userId: string,
    userRole: string,
    params?: { page?: number; limit?: number; search?: string },
  ) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(1, params?.limit ?? 10));
    const search = params?.search?.trim() || undefined;
    const skip = (page - 1) * limit;

    const { productCodes, lobCodes } =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(userId);

    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );

    const whereClause = {
      eventType: CandidateEventType.LE_REAPPLY,
      status: { in: [EventStatus.PENDING, EventStatus.IN_APPROVAL] },
      candidate: {
        ...(filteredProductCodes.length
          ? { divisionCode: { in: filteredProductCodes } }
          : {}),
        ...(filteredLobCodes.length
          ? { subdivisionCode: { in: filteredLobCodes } }
          : {}),
        isDeleted: false,
      },
      approval: {
        status: ApprovalStatus.PENDING,
        pendingAt: { role: { name: userRole } },
      },
      ...(search
        ? {
            OR: [
              { candidate: { fullName: { contains: search, mode: "insensitive" as const } } },
              { candidate: { email: { contains: search, mode: "insensitive" as const } } },
              { candidate: { nicOrPassport: { contains: search, mode: "insensitive" as const } } },
              { candidate: { subdivisionCode: { contains: search, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };

    const include = {
      candidate: {
        select: {
          id: true,
          fullName: true,
          divisionCode: true,
          subdivisionCode: true,
          commencementDate: true,
          contractEndDate: true,
        },
      },
      leReapplyRequest: true,
      approval: {
        select: {
          id: true,
          currentStep: true,
          status: true,
          pendingAt: {
            select: {
              stepOrder: true,
              role: { select: { name: true, displayName: true } },
            },
          },
          transactions: {
            orderBy: { actedAt: "asc" as const },
            select: {
              id: true,
              stepOrder: true,
              action: true,
              comment: true,
              actedAt: true,
              user: { select: { name: true, email: true, role: true } },
            },
          },
        },
      },
    };

    const [events, totalCount] = await prisma.$transaction([
      prisma.candidateEvent.findMany({
        where: whereClause,
        include,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.candidateEvent.count({ where: whereClause }),
    ]);

    return {
      events,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
      },
    };
  }

  async actOnLeReapplyApproval(
    eventId: string,
    action: "APPROVE" | "REJECT",
    actedByUserId: string,
    userRole: string,
    comment?: string,
  ) {
    const event = await prisma.candidateEvent.findUnique({
      where: { id: eventId, candidate: { isDeleted: false } },
      include: {
        candidate: true,
        leReapplyRequest: true,
        approval: {
          include: {
            pendingAt: { include: { role: true } },
            template: { include: { steps: { orderBy: { stepOrder: "asc" } } } },
          },
        },
      },
    });

    if (!event) throw new ErrorHandler("LE Reapply event not found", 404);
    if (!event.approval) throw new ErrorHandler("No approval record found for this event", 404);
    if (!event.leReapplyRequest) throw new ErrorHandler("No LE Reapply request found for this event", 404);

    const approval = event.approval;

    if (approval.pendingAt.role.name !== userRole) {
      throw new ErrorHandler("You are not authorised to act on this approval step", 403);
    }
    if (approval.status !== "PENDING") {
      throw new ErrorHandler("This approval has already been resolved", 409);
    }

    const allSteps = approval.template.steps;
    const currentStepOrder = approval.currentStep;

    return prisma.$transaction(async (tx) => {
      await tx.candidateApprovalTransaction.create({
        data: {
          approvalId: approval.id,
          stepOrder: currentStepOrder,
          userId: actedByUserId,
          action: action === "APPROVE" ? "APPROVED" : "REJECTED",
          actedBy: actedByUserId,
          comment: comment ?? null,
        },
      });

      if (action === "REJECT") {
        await tx.candidateApproval.update({
          where: { id: approval.id },
          data: { status: "REJECTED" },
        });
        await tx.candidateEvent.update({
          where: { id: eventId },
          data: { status: "REJECTED" },
        });
        return { success: true, message: "LE Reapply request rejected." };
      }

      const nextStep = allSteps.find((s) => s.stepOrder > currentStepOrder);

      if (nextStep) {
        await tx.candidateApproval.update({
          where: { id: approval.id },
          data: {
            currentStep: nextStep.stepOrder,
            pendingAtId: nextStep.id,
            status: "PENDING",
          },
        });
        await tx.candidateEvent.update({
          where: { id: eventId },
          data: { status: "IN_APPROVAL" },
        });
        return { success: true, message: `Approved. Moved to step ${nextStep.stepOrder}.` };
      }

      // Final step: apply the changes to the candidate
      await tx.candidateApproval.update({
        where: { id: approval.id },
        data: { status: "APPROVED" },
      });
      await tx.candidateEvent.update({
        where: { id: eventId },
        data: { status: "APPROVED" },
      });

      const req = event.leReapplyRequest!;
      const candidateId = event.candidate.id;

      // Capture old LE issue date before clearing
      const selfVI = await tx.candidateVisaImmigration.findFirst({
        where: {
          candidateId,
          OR: [{ relationWithCandidate: "SELF" }, { relationWithCandidate: null }],
        },
        select: { id: true, landingEndorsementIssuedDate: true },
      });

      // Apply LE reapply changes
      await tx.candidateVisaImmigration.updateMany({
        where: { candidateId },
        data: {
          landingEndorsementType: "REAPPLY",
          landingEndorsementIssuedDate: null,
        },
      });

      // Update candidate with new commencement date, contract end date, and reapply date
      await tx.candidate.update({
        where: { id: candidateId },
        data: {
          commencementDate: req.newCommencementDate,
          contractEndDate: req.newContractEndDate,
          leReapplyDate: new Date(),
          isLeVisaIssued: false,
        },
      });

      // Mark request as applied
      await tx.candidateLeReapplyRequest.update({
        where: { id: req.id },
        data: { isApplied: true },
      });

      // Save reapply history
      const candidate = event.candidate;
      const division = await tx.divisions.findFirst({
        where: { productCode: candidate.divisionCode },
      });

      if (division) {
        // Save history record, keyed to the visa immigration record (not the
        // candidate) so LEP billing can attribute the prior LE issue date.
        if (selfVI?.landingEndorsementIssuedDate) {
          await this.candidateLeHistoryRepository.create(
            {
              candidate: { connect: { id: candidateId } },
              visaImmigration: { connect: { id: selfVI.id } },
              leIssueDate: selfVI.landingEndorsementIssuedDate,
            },
            tx as unknown as Prisma.TransactionClient,
          );
        }

        // Add to LE work order batch
        const subDivision = candidate.subdivisionCode
          ? await tx.subDivisions.findFirst({ where: { lobCode: candidate.subdivisionCode } })
          : null;

        await this.leWorkOrderService.addCandidateToDailyWorkOrder({
          divisionId: division.id,
          subDivisionId: subDivision!.id,
          candidateId,
          entryType: candidate.entryType,
          purpose: LeBatchPurpose.LE_REAPPLY,
        });
      }

      return {
        success: true,
        message: "Fully approved. Candidate commencement date and contract end date have been updated.",
      };
    });
  }

  async getLeReapplyHistoryForApprover(
    userId: string,
    params?: { page?: number; limit?: number; search?: string },
  ) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(1, params?.limit ?? 10));
    const search = params?.search?.trim() || undefined;
    const skip = (page - 1) * limit;

    const whereClause = {
      eventType: CandidateEventType.LE_REAPPLY,
      approval: {
        transactions: { some: { actedBy: userId } },
      },
      ...(search
        ? {
            OR: [
              { candidate: { fullName: { contains: search, mode: "insensitive" as const } } },
              { candidate: { email: { contains: search, mode: "insensitive" as const } } },
              { candidate: { nicOrPassport: { contains: search, mode: "insensitive" as const } } },
              { candidate: { subdivisionCode: { contains: search, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };

    const include = {
      candidate: {
        select: {
          id: true,
          fullName: true,
          divisionCode: true,
          subdivisionCode: true,
          commencementDate: true,
          contractEndDate: true,
        },
      },
      leReapplyRequest: true,
      approval: {
        select: {
          id: true,
          currentStep: true,
          status: true,
          pendingAt: {
            select: {
              stepOrder: true,
              role: { select: { name: true, displayName: true } },
            },
          },
          transactions: {
            orderBy: { actedAt: "asc" as const },
            select: {
              id: true,
              stepOrder: true,
              action: true,
              comment: true,
              actedAt: true,
              user: { select: { name: true, email: true, role: true } },
            },
          },
        },
      },
    };

    const [events, totalCount] = await prisma.$transaction([
      prisma.candidateEvent.findMany({
        where: whereClause,
        include,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.candidateEvent.count({ where: whereClause }),
    ]);

    return {
      events,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
      },
    };
  }

  async cancelLeReapplyEvent(eventId: string, userId: string) {
    const event = await prisma.candidateEvent.findUnique({
      where: { id: eventId },
      include: { approval: true },
    });

    if (!event) throw new ErrorHandler("Event not found", 404);
    if (!["PENDING", "IN_APPROVAL", "REJECTED"].includes(event.status)) {
      throw new ErrorHandler("Only pending, in-approval, or rejected events can be cancelled", 400);
    }

    await prisma.$transaction(async (tx) => {
      if (event.approval) {
        await tx.candidateApprovalTransaction.create({
          data: {
            approvalId: event.approval.id,
            stepOrder: event.approval.currentStep,
            userId,
            action: "CANCELLED",
            actedBy: userId,
            comment: "Request cancelled by Division ER",
          },
        });
        await tx.candidateApproval.update({
          where: { id: event.approval.id },
          data: { status: "REJECTED" },
        });
      }
      await tx.candidateEvent.update({
        where: { id: eventId },
        data: { status: "CANCELLED" },
      });
    });

    return { success: true, message: "LE Reapply request has been cancelled." };
  }

  async reapplyLeReapplyEvent(
    eventId: string,
    userId: string,
    payload?: { newCommencementDate: string; contractPeriodYears: 1 | 2 | 3 },
  ) {
    const event = await prisma.candidateEvent.findUnique({
      where: { id: eventId },
      include: {
        leReapplyRequest: true,
        approval: {
          include: {
            template: { include: { steps: { orderBy: { stepOrder: "asc" } } } },
          },
        },
      },
    });

    if (!event) throw new ErrorHandler("Event not found", 404);
    if (event.status !== "REJECTED") {
      throw new ErrorHandler("Only a rejected event can be resubmitted", 400);
    }
    if (!event.approval) throw new ErrorHandler("No approval record found", 404);

    const firstStep = event.approval.template.steps[0];
    if (!firstStep) throw new ErrorHandler("No approval steps configured", 400);

    await prisma.$transaction(async (tx) => {
      if (payload && event.leReapplyRequest) {
        const newContractEndDate = calcContractEndDate(
          payload.newCommencementDate,
          payload.contractPeriodYears,
        );
        await tx.candidateLeReapplyRequest.update({
          where: { id: event.leReapplyRequest!.id },
          data: {
            newCommencementDate: new Date(payload.newCommencementDate),
            contractPeriodYears: payload.contractPeriodYears,
            newContractEndDate,
          },
        });
      }

      await tx.candidateApprovalTransaction.create({
        data: {
          approvalId: event.approval!.id,
          stepOrder: firstStep.stepOrder,
          userId,
          action: "RESUBMITTED",
          actedBy: userId,
          comment: "Corrections made and resubmitted for approval",
        },
      });
      await tx.candidateApproval.update({
        where: { id: event.approval!.id },
        data: {
          currentStep: firstStep.stepOrder,
          pendingAtId: firstStep.id,
          status: "PENDING",
        },
      });
      await tx.candidateEvent.update({
        where: { id: eventId },
        data: { status: "PENDING" },
      });
    });

    return { success: true, message: "LE Reapply request resubmitted for approval" };
  }
}
