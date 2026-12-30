// candidateReOnboarding.repository.ts
import {
  CandidateEventType,
  EventStatus,
  ApprovalStatus,
  ApprovalAction,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";

export class CandidateReOnboardingRepository {
  findActiveTemplate() {
    return prisma.candidateApprovalTemplate.findFirst({
      where: { eventType: CandidateEventType.RE_ONBOARDING, isActive: true },
      include: {
        steps: { orderBy: { stepOrder: "asc" }, include: { role: true } },
      },
    });
  }

  findPendingEvent(candidateId: string) {
    return prisma.candidateEvent.findFirst({
      where: {
        candidateId,
        eventType: CandidateEventType.RE_ONBOARDING,
        status: { in: [EventStatus.PENDING, EventStatus.IN_APPROVAL] },
      },
    });
  }

  createEventWithApproval(
    candidateId: string,
    createdBy: string,
    reason: string,
    templateId: string,
    firstStep: { id: string; stepOrder: number },
  ) {
    return prisma.$transaction(async (tx) => {
      const event = await tx.candidateEvent.create({
        data: {
          candidateId,
          eventType: CandidateEventType.RE_ONBOARDING,
          createdBy,
        },
      });

      await tx.candidateApproval.create({
        data: {
          eventId: event.id,
          templateId,
          currentStep: firstStep.stepOrder,
          pendingAtId: firstStep.id,
          status: ApprovalStatus.PENDING,
        },
      });

      await tx.candidateReOnboardingRequest.create({
        data: {
          eventId: event.id,
          reason,
          isApplied: false,
        },
      });

      return event;
    });
  }

  findEventForAction(eventId: string) {
    return prisma.candidateEvent.findUnique({
      where: { id: eventId, candidate: { isDeleted: false } },
      include: {
        candidate: true,
        reOnboardingRequest: true,
        approval: {
          include: {
            pendingAt: { include: { role: true } },
            template: {
              include: {
                steps: { orderBy: { stepOrder: "asc" }, include: { role: true } },
              },
            },
          },
        },
      },
    });
  }

  private divisionScopedWhere(
    eventType: CandidateEventType,
    productCodes: string[],
    lobCodes: string[],
    search?: string,
  ) {
    return {
      eventType,
      candidate: {
        ...(productCodes.length ? { divisionCode: { in: productCodes } } : {}),
        ...(lobCodes.length ? { subdivisionCode: { in: lobCodes } } : {}),
        isDeleted: false,
      },
      ...(search
        ? {
            OR: [
              { candidate: { fullName: { contains: search, mode: "insensitive" as const } } },
              { candidate: { subdivisionCode: { contains: search, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };
  }

  private eventInclude() {
    return {
      candidate: {
        select: {
          id: true,
          fullName: true,
          divisionCode: true,
          subdivisionCode: true,
          commencementDate: true,
          joiningDate: true,
        },
      },
      reOnboardingRequest: true,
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
  }

  async getEventsByDivision(
    productCodes: string[],
    lobCodes: string[],
    params: { page: number; limit: number; search?: string },
  ) {
    const { page, limit, search } = params;
    const skip = (page - 1) * limit;
    const whereClause = this.divisionScopedWhere(
      CandidateEventType.RE_ONBOARDING,
      productCodes,
      lobCodes,
      search,
    );

    const [events, totalCount] = await prisma.$transaction([
      prisma.candidateEvent.findMany({
        where: whereClause,
        include: this.eventInclude(),
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.candidateEvent.count({ where: whereClause }),
    ]);

    return { events, totalCount };
  }

  async getEventsForApproval(
    productCodes: string[],
    lobCodes: string[],
    userRole: string,
    params: { page: number; limit: number; search?: string },
  ) {
    const { page, limit, search } = params;
    const skip = (page - 1) * limit;
    const whereClause = {
      ...this.divisionScopedWhere(
        CandidateEventType.RE_ONBOARDING,
        productCodes,
        lobCodes,
        search,
      ),
      status: { in: [EventStatus.PENDING, EventStatus.IN_APPROVAL] },
      approval: {
        status: ApprovalStatus.PENDING,
        pendingAt: { role: { name: userRole } },
      },
    };

    const [events, totalCount] = await prisma.$transaction([
      prisma.candidateEvent.findMany({
        where: whereClause,
        include: this.eventInclude(),
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.candidateEvent.count({ where: whereClause }),
    ]);

    return { events, totalCount };
  }

  async getEventsHistory(
    userId: string,
    params: { page: number; limit: number; search?: string },
  ) {
    const { page, limit, search } = params;
    const skip = (page - 1) * limit;
    const whereClause = {
      eventType: CandidateEventType.RE_ONBOARDING,
      approval: {
        transactions: { some: { actedBy: userId } },
      },
      ...(search
        ? {
            OR: [
              { candidate: { fullName: { contains: search, mode: "insensitive" as const } } },
              { candidate: { subdivisionCode: { contains: search, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };

    const [events, totalCount] = await prisma.$transaction([
      prisma.candidateEvent.findMany({
        where: whereClause,
        include: this.eventInclude(),
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.candidateEvent.count({ where: whereClause }),
    ]);

    return { events, totalCount };
  }

  createApprovalTransaction(
    data: {
      approvalId: string;
      stepOrder: number;
      userId: string;
      action: ApprovalAction;
      comment?: string | null;
    },
    tx: Prisma.TransactionClient,
  ) {
    return tx.candidateApprovalTransaction.create({
      data: {
        approvalId: data.approvalId,
        stepOrder: data.stepOrder,
        userId: data.userId,
        action: data.action,
        actedBy: data.userId,
        comment: data.comment ?? null,
      },
    });
  }

  rejectApproval(approvalId: string, eventId: string, tx: Prisma.TransactionClient) {
    return Promise.all([
      tx.candidateApproval.update({
        where: { id: approvalId },
        data: { status: ApprovalStatus.REJECTED },
      }),
      tx.candidateEvent.update({
        where: { id: eventId },
        data: { status: EventStatus.REJECTED },
      }),
    ]);
  }

  advanceApproval(
    approvalId: string,
    eventId: string,
    nextStep: { id: string; stepOrder: number },
    tx: Prisma.TransactionClient,
  ) {
    return Promise.all([
      tx.candidateApproval.update({
        where: { id: approvalId },
        data: {
          currentStep: nextStep.stepOrder,
          pendingAtId: nextStep.id,
          status: ApprovalStatus.PENDING,
        },
      }),
      tx.candidateEvent.update({
        where: { id: eventId },
        data: { status: EventStatus.IN_APPROVAL },
      }),
    ]);
  }

  finalizeApproval(
    approvalId: string,
    eventId: string,
    requestId: string,
    tx: Prisma.TransactionClient,
  ) {
    return Promise.all([
      tx.candidateApproval.update({
        where: { id: approvalId },
        data: { status: ApprovalStatus.APPROVED },
      }),
      tx.candidateEvent.update({
        where: { id: eventId },
        data: { status: EventStatus.APPROVED },
      }),
      tx.candidateReOnboardingRequest.update({
        where: { id: requestId },
        data: { isApplied: true },
      }),
    ]);
  }
}
