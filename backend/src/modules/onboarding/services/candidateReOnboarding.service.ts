// candidateReOnboarding.service.ts
import { prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { ApprovalAction, OnboardingStatus, Prisma } from "../../../../prisma/generated/prisma/client";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { CandidateRepository } from "../repositories/candidate.repository";
import { WorkflowRepository } from "../repositories/workflow.repository";
import { CandidateReOnboardingRepository } from "../repositories/candidateReOnboarding.repository";
import { CandidateRestoreRepository } from "../repositories/candidateRestore.repository";
import { AppNotificationService } from "./onboarding.notification.service";
import { Role } from "../../../config/roles";

export class CandidateReOnboardingService {
  private divisionsRepository = new DivisionsRepository();
  private candidateRepository = new CandidateRepository();
  private workflowRepository = new WorkflowRepository();
  private reOnboardingRepository = new CandidateReOnboardingRepository();
  private candidateRestoreRepository = new CandidateRestoreRepository();
  private appNotificationService = new AppNotificationService();

  async submitReOnboarding(
    candidateId: string,
    createdBy: string,
    reason: string,
    actedByRole: string,
  ) {
    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const form = await this.workflowRepository.getOnboardingForm(candidateId);
    if (!form) throw new ErrorHandler("Onboarding form not found", 404);

    if (
      form.status !== OnboardingStatus.CANCELLED &&
      form.status !== OnboardingStatus.REJECTED
    ) {
      throw new ErrorHandler(
        "Candidate is not in a withdrawn state eligible for re-onboarding",
        400,
      );
    }

    if ((candidate as { isExpat?: boolean }).isExpat) {
      throw new ErrorHandler(
        "Re-Onboarding is only available for Local candidates. Expat onboarding follows a separate workflow.",
        400,
      );
    }

    const hasOfferLetter = await this.candidateRepository.hasOfferLetterGenerated(
      candidateId,
      false,
    );
    if (!hasOfferLetter) {
      throw new ErrorHandler(
        "Offer Letter has not been issued yet for this candidate. Use the Restore action instead.",
        400,
      );
    }

    const existing = await this.reOnboardingRepository.findPendingEvent(candidateId);
    if (existing) {
      throw new ErrorHandler(
        "A Re-Onboarding request is already pending approval for this candidate.",
        409,
      );
    }

    // The cancelled record carries tagged NIC/email/phone. Report a clash with an
    // active record now, not when the final approver signs.
    const credentials = await this.candidateRestoreRepository.hasTaggedCredentials(candidateId);
    if (credentials?.tagged) {
      await this.candidateRestoreRepository.assertNoUniqueCollisions(
        candidateId,
        credentials.original,
      );
    }

    const template = await this.reOnboardingRepository.findActiveTemplate();
    if (!template) {
      throw new ErrorHandler(
        "No active approval template found for RE_ONBOARDING. Please configure one in Approval settings.",
        400,
      );
    }
    if (!template.steps || template.steps.length === 0) {
      throw new ErrorHandler(
        "The RE_ONBOARDING approval template has no steps configured.",
        400,
      );
    }

    const firstStep = template.steps[0];
    const event = await this.reOnboardingRepository.createEventWithApproval(
      candidateId,
      createdBy,
      reason,
      template.id,
      firstStep,
    );

    await this.workflowRepository.createTimelineEntry({
      formId: candidateId,
      stepOrder: form.currentStepOrder,
      role: actedByRole,
      action: ApprovalAction.RESUBMITTED,
      actedBy: createdBy,
      comment: `Re-Onboarding requested (same division/offer). Reason: ${reason.trim()}`,
    });

    await this.workflowRepository.createTimelineEntry({
      formId: candidateId,
      stepOrder: form.currentStepOrder,
      role: (firstStep as { role?: { name?: string } }).role?.name ?? "",
      action: ApprovalAction.PENDING,
      actedBy: createdBy,
      comment: "Re-Onboarding approval pending.",
    });

    return {
      success: true,
      message: "Re-Onboarding request submitted. Approval workflow has been initiated.",
      data: {
        eventId: event.id,
        totalSteps: template.steps.length,
      },
    };
  }

  async getReOnboardingEventsByDivision(
    userId: string,
    params?: { page?: number; limit?: number; search?: string },
  ) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(1, params?.limit ?? 10));
    const search = params?.search?.trim() || undefined;

    const { productCodes, lobCodes } =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(userId);
    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );

    const { events, totalCount } = await this.reOnboardingRepository.getEventsByDivision(
      filteredProductCodes,
      filteredLobCodes,
      { page, limit, search },
    );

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

  async getReOnboardingEventsForApproval(
    userId: string,
    userRole: string,
    params?: { page?: number; limit?: number; search?: string },
  ) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(1, params?.limit ?? 10));
    const search = params?.search?.trim() || undefined;

    const { productCodes, lobCodes } =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(userId);
    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );

    const { events, totalCount } = await this.reOnboardingRepository.getEventsForApproval(
      filteredProductCodes,
      filteredLobCodes,
      userRole,
      { page, limit, search },
    );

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

  async getReOnboardingHistory(
    userId: string,
    params?: { page?: number; limit?: number; search?: string },
  ) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(1, params?.limit ?? 10));
    const search = params?.search?.trim() || undefined;

    const { events, totalCount } = await this.reOnboardingRepository.getEventsHistory(
      userId,
      { page, limit, search },
    );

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

  async actOnReOnboardingApproval(
    eventId: string,
    action: "APPROVE" | "REJECT",
    actedByUserId: string,
    userRole: string,
    comment?: string,
  ) {
    const event = await this.reOnboardingRepository.findEventForAction(eventId);

    if (!event) throw new ErrorHandler("Re-Onboarding event not found", 404);
    if (!event.approval) throw new ErrorHandler("No approval record found for this event", 404);
    if (!event.reOnboardingRequest) {
      throw new ErrorHandler("No Re-Onboarding request found for this event", 404);
    }

    const approval = event.approval;

    if (approval.pendingAt.role.name !== userRole) {
      throw new ErrorHandler("You are not authorised to act on this approval step", 403);
    }
    if (approval.status !== "PENDING") {
      throw new ErrorHandler("This approval has already been resolved", 409);
    }

    const allSteps = approval.template.steps;
    const currentStepOrder = approval.currentStep;
    const candidateId = event.candidate.id;
    const reOnboardingRequestId = event.reOnboardingRequest.id;

    const form = await this.workflowRepository.getOnboardingForm(candidateId);
    if (!form) throw new ErrorHandler("Onboarding form not found", 404);
    const formStepOrder = form.currentStepOrder;

    return prisma.$transaction(async (rawTx) => {
      const tx = rawTx as unknown as Prisma.TransactionClient;

      await this.reOnboardingRepository.createApprovalTransaction(
        {
          approvalId: approval.id,
          stepOrder: currentStepOrder,
          userId: actedByUserId,
          action: action === "APPROVE" ? ApprovalAction.APPROVED : ApprovalAction.REJECTED,
          comment,
        },
        tx,
      );

      if (action === "REJECT") {
        await this.reOnboardingRepository.rejectApproval(approval.id, eventId, tx);

        await this.workflowRepository.createTimelineEntry(
          {
            formId: candidateId,
            stepOrder: formStepOrder,
            role: userRole,
            action: ApprovalAction.REJECTED,
            actedBy: actedByUserId,
            comment: comment
              ? `Re-Onboarding request rejected by ${userRole}. ${comment}`
              : `Re-Onboarding request rejected by ${userRole}.`,
          },
          tx,
        );

        return { success: true, message: "Re-Onboarding request rejected." };
      }

      const nextStep = allSteps.find((s) => s.stepOrder > currentStepOrder);

      if (nextStep) {
        await this.reOnboardingRepository.advanceApproval(approval.id, eventId, nextStep, tx);

        await this.workflowRepository.createTimelineEntry(
          {
            formId: candidateId,
            stepOrder: formStepOrder,
            role: userRole,
            action: ApprovalAction.APPROVED,
            actedBy: actedByUserId,
            comment: `Re-Onboarding step approved by ${userRole}. Moved to step ${nextStep.stepOrder}.`,
          },
          tx,
        );

        await this.workflowRepository.createTimelineEntry(
          {
            formId: candidateId,
            stepOrder: formStepOrder,
            role: (nextStep as { role?: { name?: string } }).role?.name ?? "",
            action: ApprovalAction.PENDING,
            actedBy: actedByUserId,
            comment: "Re-Onboarding approval pending.",
          },
          tx,
        );

        return { success: true, message: `Approved. Moved to step ${nextStep.stepOrder}.` };
      }

      // Final step (Onboarding Reviewer): reactivate the onboarding form on the same offer
      await this.reOnboardingRepository.finalizeApproval(
        approval.id,
        eventId,
        reOnboardingRequestId,
        tx,
      );

      // Resume at IN_PROGRESS (not APPROVED) — APPROVED is reserved for GM's
      // final sign-off, which happens after Division ER marks joined and the
      // Onboarding Reviewer generates the contract, same as any candidate at
      // this stage. Jumping straight to APPROVED would make the frontend
      // treat the form as fully complete (canShowOnboardingProceedActions
      // treats APPROVED as terminal), hiding the reviewer's Confirm action.
      // Remove the cancel tag from NIC/passport, email, phone, TIN and employee ID and
      // reactivate the login, otherwise the candidate cannot sign in after approval.
      await this.candidateRestoreRepository.restoreCredentials(candidateId, tx);
      await this.workflowRepository.reactivateFormInProgress(candidateId, tx);
      await this.candidateRepository.resetJoiningAndReviewerFlags(candidateId, tx);

      await this.workflowRepository.createApprovalTransaction(
        {
          formId: candidateId,
          stepOrder: formStepOrder,
          role: userRole,
          action: ApprovalAction.APPROVED,
          actedBy: actedByUserId,
          comment: `Re-Onboarding fully approved by ${userRole}. Candidate re-onboarded on the same offer after withdrawal.`,
        },
        tx,
      );

      await this.workflowRepository.createTimelineEntry(
        {
          formId: candidateId,
          stepOrder: formStepOrder,
          role: Role.DIVISION_ER,
          action: ApprovalAction.PENDING,
          actedBy: actedByUserId,
          comment: "Pending Division ER: mark candidate as joined to proceed with contract generation.",
        },
        tx,
      );

      await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
        title: "Re-Onboarding Approved",
        message: `${event.candidate.fullName}'s re-onboarding request has been fully approved. You may now mark them as joined.`,
        candidateId,
        event: "RE_ONBOARDING_APPROVED",
        redirectUrl: `/division-er/candidates/${candidateId}`,
        candidateName: event.candidate.fullName,
        divisionCode: event.candidate.divisionCode ?? undefined,
        subdivisionCode: event.candidate.subdivisionCode ?? undefined,
      });

      return {
        success: true,
        message: "Fully approved. Candidate has been re-onboarded on the same offer.",
      };
    });
  }
}
