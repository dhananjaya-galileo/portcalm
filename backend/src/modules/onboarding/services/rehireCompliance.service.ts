import { RehireExemptionType } from "../../../../prisma/generated/prisma/client";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { prisma } from "../../../lib/prisma";
import { Role } from "../../../config/roles";
import { BaseService } from "../../../core/BaseService";
import { WorkflowRepository } from "../repositories/workflow.repository";
import { CandidateRepository } from "../repositories/candidate.repository";
import { RehireExemptionRepository } from "../repositories/rehireExemption.repository";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { AppNotificationService, PENDING_REDIRECT_BY_ROLE } from "./onboarding.notification.service";
import { HrbpService } from "./hrbp.service";
import {
  REHIRE_PREV_DIVISION_HEAD_STEP_OFFSET,
  REHIRE_REOPEN_GM_HR_STEP_OFFSET,
  REHIRE_REOPEN_STAGES,
  REHIRE_PERMANENT_REJECTION_MESSAGE,
} from "../../../constants/rehireCompliance.constants";

/**
 * Everything specific to the two "new approver class" stages of the rehire
 * compliance workflow — the Previous Division Head step, and the
 * GM-HR -> GM -> HR_MANAGER reopen/exemption chain. Keeps division.service.ts
 * and hrbp.service.ts from growing further; those two only own the parts of
 * the flow that reuse their existing rejoin machinery (the initial warning
 * and the HRBP virtual step).
 */
export class RehireComplianceService extends BaseService {
  private workflowRepo = new WorkflowRepository();
  private candidateRepo = new CandidateRepository();
  private rehireExemptionRepo = new RehireExemptionRepository();
  private divisionRepo = new DivisionsRepository();
  private appNotificationService = new AppNotificationService();
  // Reused for the candidate detail views (Personal/Employment/Documents/
  // Previous-Employment/Timeline) — same rich lookups HRBP already has,
  // just exposed here for the roles that don't have access to /hrbp/* but
  // are equally authorized to see full previous-employment detail: the
  // reopen-chain approvers (GENERAL_HR_MANAGER, GM, HR_MANAGER).
  private hrbpService = new HrbpService();

  // =====================================================
  // PREVIOUS DIVISION HEAD APPROVAL
  // =====================================================

  async getPreviousDivisionHeadPendingApprovals(
    userId: string,
    tab: "pending" | "approved" | "rejected" = "pending",
  ) {
    const { lobCodes } =
      await this.divisionRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    if (tab === "pending") {
      const forms = await prisma.onboardingForm.findMany({
        where: {
          isRejoin: true,
          isRehireRestricted: true,
          previousSubdivisionCode: { in: lobCodes },
          status: { notIn: ["APPROVED", "REJECTED"] },
          currentStepOrder: {
            gte: REHIRE_PREV_DIVISION_HEAD_STEP_OFFSET,
            lt: REHIRE_REOPEN_GM_HR_STEP_OFFSET,
          },
        },
        select: {
          id: true,
          candidateName: true,
          candidateType: true,
          status: true,
          previousSubdivisionCode: true,
        },
      });
      const identityById = await this.getIdentityByCandidateId(forms.map((f) => f.id));
      // form.id IS the candidate id (Employee/Candidate/OnboardingForm share
      // the same UUID for rejoins) — the frontend keys off `candidateId`.
      return forms.map((form) => ({
        ...form,
        candidateId: form.id,
        ...identityById.get(form.id),
      }));
    }

    const txAction = tab === "approved" ? "APPROVED" : "REJECTED";
    const txs = await prisma.approvalTransaction.findMany({
      where: {
        role: Role.DIVISION_HEAD,
        action: txAction,
        actedBy: userId,
        stepOrder: { gte: REHIRE_PREV_DIVISION_HEAD_STEP_OFFSET },
        form: { isRejoin: true, isRehireRestricted: true },
      },
      orderBy: { actedAt: "desc" },
      include: {
        form: {
          select: {
            id: true,
            candidateName: true,
            candidateType: true,
            status: true,
            previousSubdivisionCode: true,
          },
        },
      },
    });

    const identityById = await this.getIdentityByCandidateId(txs.map((tx) => tx.form.id));
    return txs.map((tx) => ({
      id: tx.form.id,
      candidateId: tx.form.id,
      candidateName: tx.form.candidateName,
      candidateType: tx.form.candidateType,
      status: tx.form.status,
      previousSubdivisionCode: tx.form.previousSubdivisionCode,
      action: tx.action,
      comment: tx.comment,
      actedAt: tx.actedAt,
      ...identityById.get(tx.form.id),
    }));
  }

  /** NIC/passport lookup for a batch of candidate ids (form.id IS candidate.id
   *  for rejoins) — kept as a single shared helper so every rehire-compliance
   *  list endpoint surfaces identity the same way. */
  private async getIdentityByCandidateId(candidateIds: string[]) {
    if (candidateIds.length === 0) return new Map();
    const candidates = await prisma.candidate.findMany({
      where: { id: { in: candidateIds } },
      select: { id: true, nicOrPassport: true, isPassport: true },
    });
    return new Map(
      candidates.map((c) => [c.id, { nicOrPassport: c.nicOrPassport, isPassport: c.isPassport }]),
    );
  }

  /**
   * Narrow candidate projection for the Previous Division Head screen — never
   * reuse candidate.service.ts's getCandidateById here, since that returns
   * current-division fields (divisionCode, subdivisionCode, designation,
   * salary, etc.) the Previous Division Head must not see.
   */
  async getPreviousDivisionHeadCandidateDetail(candidateId: string) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId },
      select: {
        id: true,
        fullName: true,
        nameWithInitials: true,
        dateOfBirth: true,
        nicOrPassport: true,
        email: true,
        contactNumber: true,
        previousEmployments: true,
        documents: {
          where: {
            documentType: { in: ["POLICE_CLEARANCE", "CV", "BIO_DATA"] },
          },
          select: { id: true, documentType: true, fileName: true, uploadedAt: true },
        },
      },
    });
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);
    return candidate;
  }

  async approvePreviousDivisionHead(
    candidateId: string,
    approvedBy: { id: string; role: Role; name: string },
    comment?: string,
  ) {
    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const form = await this.workflowRepo.getOnboardingForm(candidateId);
    if (!form) throw new ErrorHandler("Onboarding form not found", 404);

    if (!(form as any).isRejoin || !(form as any).isRehireRestricted) {
      throw new ErrorHandler(
        "This candidate does not require Previous Division Head approval",
        400,
      );
    }

    const { lobCodes } =
      await this.divisionRepo.getDivisionAndSubDivisionCodesByUserId(approvedBy.id);
    const previousSubdivisionCode = (form as any).previousSubdivisionCode;
    if (previousSubdivisionCode && !lobCodes.includes(previousSubdivisionCode)) {
      throw new ErrorHandler(
        "You are not the Division Head of the previous subdivision for this candidate",
        403,
      );
    }

    const pendingTx = form.transactions.find(
      (t) =>
        t.action === "PENDING" &&
        t.role === Role.DIVISION_HEAD &&
        t.stepOrder >= REHIRE_PREV_DIVISION_HEAD_STEP_OFFSET,
    );
    if (!pendingTx) {
      throw new ErrorHandler(
        "No pending Previous Division Head approval found for this candidate",
        400,
      );
    }

    return this.executeInTransaction(async (tx) => {
      await this.workflowRepo.createApprovalTransaction(
        {
          formId: form.id,
          stepOrder: pendingTx.stepOrder,
          role: Role.DIVISION_HEAD,
          action: "APPROVED",
          actedBy: approvedBy.id,
          comment,
        },
        tx,
      );

      const divisionHeadStepOrder =
        (form as any).divisionHeadStepOrder ??
        pendingTx.stepOrder - REHIRE_PREV_DIVISION_HEAD_STEP_OFFSET;
      const nextStep = await this.workflowRepo.getNextStep(
        form.workflowId,
        divisionHeadStepOrder,
        tx,
      );

      if (nextStep) {
        await this.workflowRepo.createApprovalTransaction(
          {
            formId: form.id,
            stepOrder: nextStep.stepOrder,
            role: nextStep.role,
            action: "PENDING",
            actedBy: approvedBy.id,
          },
          tx,
        );
        await this.workflowRepo.updateFormStep(form.id, nextStep.stepOrder, tx);
        await this.workflowRepo.updateFormStatus(form.id, "IN_PROGRESS", tx);

        await this.appNotificationService.notifyRole(nextStep.role, {
          title: "Rehire Candidate Awaiting Your Approval",
          message: `${candidate.fullName}'s rehire request has cleared the rehire compliance approval chain and is now pending your approval.`,
          candidateId,
          candidateName: candidate.fullName,
          approverName: approvedBy.name,
          event: "REHIRE_NEXT_APPROVAL_STEP",
          redirectUrl: PENDING_REDIRECT_BY_ROLE[nextStep.role]?.(candidateId, candidate.fullName),
        });
      } else {
        await this.workflowRepo.updateFormStatus(form.id, "APPROVED", tx);
      }

      return {
        success: true,
        message: "Rejoin candidate approved by Previous Division Head — standard onboarding resumed",
      };
    });
  }

  async rejectPreviousDivisionHead(
    candidateId: string,
    rejectedBy: { id: string; role: Role; name: string },
    comment: string,
  ) {
    if (!comment) throw new ErrorHandler("Comment is required for rejection", 400);

    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const form = await this.workflowRepo.getOnboardingForm(candidateId);
    if (!form) throw new ErrorHandler("Onboarding form not found", 404);

    if (!(form as any).isRejoin || !(form as any).isRehireRestricted) {
      throw new ErrorHandler(
        "This candidate does not require Previous Division Head approval",
        400,
      );
    }

    const { lobCodes } =
      await this.divisionRepo.getDivisionAndSubDivisionCodesByUserId(rejectedBy.id);
    const previousSubdivisionCode = (form as any).previousSubdivisionCode;
    if (previousSubdivisionCode && !lobCodes.includes(previousSubdivisionCode)) {
      throw new ErrorHandler(
        "You are not the Division Head of the previous subdivision for this candidate",
        403,
      );
    }

    const pendingTx = form.transactions.find(
      (t) =>
        t.action === "PENDING" &&
        t.role === Role.DIVISION_HEAD &&
        t.stepOrder >= REHIRE_PREV_DIVISION_HEAD_STEP_OFFSET,
    );
    if (!pendingTx) {
      throw new ErrorHandler(
        "No pending Previous Division Head approval found for this candidate",
        400,
      );
    }

    return this.executeInTransaction(async (tx) => {
      await this.workflowRepo.createApprovalTransaction(
        {
          formId: form.id,
          stepOrder: pendingTx.stepOrder,
          role: Role.DIVISION_HEAD,
          action: "REJECTED",
          actedBy: rejectedBy.id,
          comment,
        },
        tx,
      );
      await this.workflowRepo.updateFormStatus(form.id, "REJECTED", tx);

      await this.appNotificationService.notifyRehireRestrictionRejection(
        candidate.fullName,
        candidateId,
        candidate.divisionCode,
        candidate.subdivisionCode ?? undefined,
      );

      return { success: true, message: "Rejoin request rejected by Previous Division Head" };
    });
  }

  // =====================================================
  // REOPEN CHAIN — GENERAL_HR_MANAGER -> GM -> HR_MANAGER
  // =====================================================

  /** Rejected rehire-restricted forms that are still eligible to be reopened
   *  (not yet reopened, not permanently rejected). Used by the Division ER /
   *  Division Head "Reopen" screen — scoped to candidates onboarding through
   *  the caller's own division/subdivision. */
  async getReopenEligibleCandidates(actingUser: { id: string; role: Role }) {
    const { productCodes, lobCodes } =
      await this.divisionRepo.getDivisionAndSubDivisionCodesByUserId(actingUser.id);

    const scoped = await prisma.candidate.findMany({
      where: {
        divisionCode: { in: productCodes },
        ...(lobCodes.length > 0 ? { subdivisionCode: { in: lobCodes } } : {}),
      },
      select: { id: true, nicOrPassport: true, isPassport: true },
    });
    const scopedIds = scoped.map((c) => c.id);
    const identityById = new Map(
      scoped.map((c) => [c.id, { nicOrPassport: c.nicOrPassport, isPassport: c.isPassport }]),
    );

    const forms = await prisma.onboardingForm.findMany({
      where: {
        id: { in: scopedIds },
        isRejoin: true,
        isRehireRestricted: true,
        status: "REJECTED",
        isPermanentlyRejected: false,
        reopenCount: 0,
      },
      select: {
        id: true,
        candidateName: true,
        candidateType: true,
        status: true,
        previousSubdivisionCode: true,
      },
      orderBy: { candidateName: "asc" },
    });
    return forms.map((form) => ({
      ...form,
      candidateId: form.id,
      ...identityById.get(form.id),
    }));
  }

  /** Rehire requests the caller has already reopened (reopenCount >= 1),
   *  scoped to their own division/subdivision — the "History" tab on the
   *  Division ER / Division Head reopen screen. */
  async getReopenHistoryCandidates(actingUser: { id: string; role: Role }) {
    const { productCodes, lobCodes } =
      await this.divisionRepo.getDivisionAndSubDivisionCodesByUserId(actingUser.id);

    const scoped = await prisma.candidate.findMany({
      where: {
        divisionCode: { in: productCodes },
        ...(lobCodes.length > 0 ? { subdivisionCode: { in: lobCodes } } : {}),
      },
      select: { id: true, nicOrPassport: true, isPassport: true },
    });
    const scopedIds = scoped.map((c) => c.id);
    const identityById = new Map(
      scoped.map((c) => [c.id, { nicOrPassport: c.nicOrPassport, isPassport: c.isPassport }]),
    );

    const forms = await prisma.onboardingForm.findMany({
      where: {
        id: { in: scopedIds },
        isRejoin: true,
        isRehireRestricted: true,
        reopenCount: { gt: 0 },
      },
      select: {
        id: true,
        candidateName: true,
        candidateType: true,
        status: true,
        previousSubdivisionCode: true,
        currentStepOrder: true,
        divisionHeadStepOrder: true,
        isPermanentlyRejected: true,
      },
      orderBy: { candidateName: "asc" },
    });

    return forms.map((form) => {
      let reopenStatus: "PENDING" | "APPROVED" | "REJECTED";
      let stageLabel: string | null = null;
      if (form.status === "APPROVED") {
        reopenStatus = "APPROVED";
      } else if (form.status === "REJECTED" && (form as any).isPermanentlyRejected) {
        reopenStatus = "REJECTED";
      } else {
        reopenStatus = "PENDING";
        stageLabel = this.findCurrentReopenStage(form as any).stage?.role ?? null;
      }
      return {
        ...form,
        candidateId: form.id,
        reopenStatus,
        stageLabel,
        ...identityById.get(form.id),
      };
    });
  }

  async initiateReopen(candidateId: string, actedBy: { id: string; role: Role; name: string }) {
    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const { productCodes, lobCodes } =
      await this.divisionRepo.getDivisionAndSubDivisionCodesByUserId(actedBy.id);
    const inOwnDivision =
      productCodes.includes(candidate.divisionCode) &&
      (!candidate.subdivisionCode || lobCodes.includes(candidate.subdivisionCode));
    if (!inOwnDivision) {
      throw new ErrorHandler(
        "You are not authorized to reopen a rehire request outside your division",
        403,
      );
    }

    const form = await this.workflowRepo.getOnboardingForm(candidateId);
    if (!form) throw new ErrorHandler("Onboarding form not found", 404);

    if (!(form as any).isRejoin || !(form as any).isRehireRestricted) {
      throw new ErrorHandler(
        "Only a rehire-compliance-restricted request can be reopened through this chain",
        400,
      );
    }
    if (form.status !== "REJECTED") {
      throw new ErrorHandler("Only a rejected rehire request can be reopened", 400);
    }
    if ((form as any).isPermanentlyRejected) {
      throw new ErrorHandler(
        "This request was permanently rejected and cannot be reopened again",
        400,
      );
    }
    if (((form as any).reopenCount ?? 0) >= 1) {
      throw new ErrorHandler("This request has already been reopened once", 400);
    }

    const divisionHeadStepOrder = (form as any).divisionHeadStepOrder;
    if (divisionHeadStepOrder == null) {
      throw new ErrorHandler(
        "Cannot determine the workflow position to resume from",
        500,
      );
    }

    return this.executeInTransaction(async (tx) => {
      const firstStage = REHIRE_REOPEN_STAGES[0];
      const stepOrder = divisionHeadStepOrder + firstStage.offset;

      await this.workflowRepo.createApprovalTransaction(
        {
          formId: form.id,
          stepOrder,
          role: firstStage.role,
          action: "PENDING",
          actedBy: actedBy.id,
        },
        tx,
      );
      await this.workflowRepo.updateFormStep(form.id, stepOrder, tx);
      await this.workflowRepo.updateOnboardingForm(
        form.id,
        { reopenCount: ((form as any).reopenCount ?? 0) + 1 },
        tx,
      );

      await this.appNotificationService.notifyReopenChainRole(
        firstStage.role,
        candidate.fullName,
        candidateId,
      );

      return {
        success: true,
        message: "Rehire request reopened — routed to General Manager, HR for approval",
      };
    });
  }

  private findCurrentReopenStage(form: {
    currentStepOrder: number;
    [key: string]: unknown;
  }) {
    const divisionHeadStepOrder = (form as any).divisionHeadStepOrder;
    if (divisionHeadStepOrder == null) return { stageIndex: -1, stage: null };
    const stageIndex = REHIRE_REOPEN_STAGES.findIndex(
      (s) => form.currentStepOrder === divisionHeadStepOrder + s.offset,
    );
    return {
      stageIndex,
      stage: stageIndex === -1 ? null : REHIRE_REOPEN_STAGES[stageIndex],
    };
  }

  async getReopenPendingApprovals(
    role: Role,
    tab: "pending" | "approved" | "rejected" = "pending",
  ) {
    const stage = REHIRE_REOPEN_STAGES.find((s) => s.role === role);
    if (!stage) return [];

    if (tab === "pending") {
      return prisma.onboardingForm.findMany({
        where: {
          isRejoin: true,
          isRehireRestricted: true,
          status: { notIn: ["APPROVED", "REJECTED"] },
          transactions: {
            some: { role, action: "PENDING" },
          },
        },
        select: {
          id: true,
          candidateName: true,
          candidateType: true,
          status: true,
          currentStepOrder: true,
          divisionHeadStepOrder: true,
        },
      }).then((forms) =>
        forms
          .filter(
            (f) =>
              (f as any).divisionHeadStepOrder != null &&
              f.currentStepOrder === (f as any).divisionHeadStepOrder + stage.offset,
          )
          // form.id IS the candidate id (shared UUID for rejoins) — the
          // frontend keys off `candidateId`.
          .map((f) => ({ ...f, candidateId: f.id })),
      );
    }

    // approved / rejected — this role's own decisions in the reopen chain,
    // regardless of who currently holds the role (a team history view, same
    // semantics as the pending tab which isn't scoped to one specific user).
    const txAction = tab === "approved" ? "APPROVED" : "REJECTED";
    const txs = await prisma.approvalTransaction.findMany({
      where: {
        role,
        action: txAction,
        stepOrder: { gte: REHIRE_REOPEN_GM_HR_STEP_OFFSET },
        form: { isRejoin: true, isRehireRestricted: true },
      },
      orderBy: { actedAt: "desc" },
      include: {
        form: {
          select: {
            id: true,
            candidateName: true,
            candidateType: true,
            status: true,
            previousSubdivisionCode: true,
          },
        },
        user: { select: { id: true, name: true, email: true } },
      },
    });

    return txs.map((tx) => ({
      id: tx.form.id,
      candidateId: tx.form.id,
      candidateName: tx.form.candidateName,
      candidateType: tx.form.candidateType,
      status: tx.form.status,
      previousSubdivisionCode: tx.form.previousSubdivisionCode,
      action: tx.action,
      comment: tx.comment,
      actedAt: tx.actedAt,
      actedBy: tx.user,
    }));
  }

  /** Full candidate detail (personal/employment/documents) — same lookup
   *  HRBP uses, exposed here for the reopen-chain roles (GENERAL_HR_MANAGER,
   *  GM, HR_MANAGER) who don't have access to /hrbp/* but are equally
   *  authorized to see full previous-employment detail. */
  async getReopenCandidateDetail(candidateId: string) {
    return this.hrbpService.getReview(candidateId);
  }

  async getReopenCandidateWorkflow(candidateId: string) {
    return this.hrbpService.getCandidateWorkflowDetails(candidateId);
  }

  async approveReopenStage(
    candidateId: string,
    approvedBy: { id: string; role: Role; name: string },
    comment?: string,
  ) {
    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const form = await this.workflowRepo.getOnboardingForm(candidateId);
    if (!form) throw new ErrorHandler("Onboarding form not found", 404);

    const { stageIndex, stage } = this.findCurrentReopenStage(form as any);
    if (stageIndex === -1 || !stage) {
      throw new ErrorHandler(
        "This candidate is not currently pending a reopen-chain approval",
        400,
      );
    }
    if (approvedBy.role !== stage.role) {
      throw new ErrorHandler(`This step requires approval from ${stage.role}`, 403);
    }

    const pendingTx = form.transactions.find(
      (t) =>
        t.action === "PENDING" &&
        t.role === stage.role &&
        t.stepOrder === form.currentStepOrder,
    );
    if (!pendingTx) {
      throw new ErrorHandler("No pending approval found for this stage", 400);
    }

    const divisionHeadStepOrder = (form as any).divisionHeadStepOrder;

    return this.executeInTransaction(async (tx) => {
      await this.workflowRepo.createApprovalTransaction(
        {
          formId: form.id,
          stepOrder: pendingTx.stepOrder,
          role: stage.role,
          action: "APPROVED",
          actedBy: approvedBy.id,
          comment,
        },
        tx,
      );

      const nextStage = REHIRE_REOPEN_STAGES[stageIndex + 1];
      if (nextStage) {
        const nextStepOrder = divisionHeadStepOrder + nextStage.offset;
        await this.workflowRepo.createApprovalTransaction(
          {
            formId: form.id,
            stepOrder: nextStepOrder,
            role: nextStage.role,
            action: "PENDING",
            actedBy: approvedBy.id,
          },
          tx,
        );
        await this.workflowRepo.updateFormStep(form.id, nextStepOrder, tx);
        await this.appNotificationService.notifyReopenChainRole(
          nextStage.role,
          candidate.fullName,
          candidateId,
        );
        return {
          success: true,
          message: `Approved by ${stage.role} — forwarded to ${nextStage.role}`,
        };
      }

      // Final stage approved — resume standard onboarding
      const realNextStep = await this.workflowRepo.getNextStep(
        form.workflowId,
        divisionHeadStepOrder,
        tx,
      );
      if (realNextStep) {
        await this.workflowRepo.createApprovalTransaction(
          {
            formId: form.id,
            stepOrder: realNextStep.stepOrder,
            role: realNextStep.role,
            action: "PENDING",
            actedBy: approvedBy.id,
          },
          tx,
        );
        await this.workflowRepo.updateFormStep(form.id, realNextStep.stepOrder, tx);
        await this.workflowRepo.updateFormStatus(form.id, "IN_PROGRESS", tx);

        await this.appNotificationService.notifyRole(realNextStep.role, {
          title: "Rehire Candidate Awaiting Your Approval",
          message: `${candidate.fullName}'s reopened rehire request has been fully approved and is now pending your approval.`,
          candidateId,
          candidateName: candidate.fullName,
          approverName: approvedBy.name,
          event: "REHIRE_REOPEN_APPROVED_RESUMED",
          redirectUrl: PENDING_REDIRECT_BY_ROLE[realNextStep.role]?.(candidateId, candidate.fullName),
        });
      } else {
        await this.workflowRepo.updateFormStatus(form.id, "APPROVED", tx);
      }

      return {
        success: true,
        message: "Reopen chain fully approved — standard onboarding resumed",
      };
    });
  }

  async rejectReopenStage(
    candidateId: string,
    rejectedBy: { id: string; role: Role; name: string },
    comment: string,
  ) {
    if (!comment) throw new ErrorHandler("Comment is required for rejection", 400);

    const candidate = await this.candidateRepo.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const form = await this.workflowRepo.getOnboardingForm(candidateId);
    if (!form) throw new ErrorHandler("Onboarding form not found", 404);

    const { stageIndex, stage } = this.findCurrentReopenStage(form as any);
    if (stageIndex === -1 || !stage) {
      throw new ErrorHandler(
        "This candidate is not currently pending a reopen-chain approval",
        400,
      );
    }
    if (rejectedBy.role !== stage.role) {
      throw new ErrorHandler(`This step requires action from ${stage.role}`, 403);
    }

    const pendingTx = form.transactions.find(
      (t) =>
        t.action === "PENDING" &&
        t.role === stage.role &&
        t.stepOrder === form.currentStepOrder,
    );
    if (!pendingTx) {
      throw new ErrorHandler("No pending approval found for this stage", 400);
    }

    return this.executeInTransaction(async (tx) => {
      await this.workflowRepo.createApprovalTransaction(
        {
          formId: form.id,
          stepOrder: pendingTx.stepOrder,
          role: stage.role,
          action: "REJECTED",
          actedBy: rejectedBy.id,
          comment,
        },
        tx,
      );
      await this.workflowRepo.updateFormStatus(form.id, "REJECTED", tx);
      await this.workflowRepo.updateOnboardingForm(
        form.id,
        { isPermanentlyRejected: true },
        tx,
      );

      await this.appNotificationService.notifyRehireRestrictionRejection(
        candidate.fullName,
        candidateId,
        candidate.divisionCode,
        candidate.subdivisionCode ?? undefined,
      );

      return { success: true, message: REHIRE_PERMANENT_REJECTION_MESSAGE };
    });
  }

  // =====================================================
  // EXEMPTION REQUESTS
  // =====================================================

  async requestExemption(
    employeeId: string,
    exemptionType: RehireExemptionType,
    reason: string,
    requestedBy: string,
  ) {
    if (!reason) {
      throw new ErrorHandler("A reason is required for an exemption request", 400);
    }

    const firstStep = await this.rehireExemptionRepo.getFirstActiveStep();
    if (!firstStep) {
      throw new ErrorHandler(
        "The rehire exemption approval flow has not been configured yet. Please contact Super Admin.",
        409,
      );
    }

    return this.executeInTransaction(async (tx) => {
      const request = await this.rehireExemptionRepo.create(
        {
          employeeId,
          exemptionType,
          reason,
          requestedBy,
          currentStepOrder: firstStep.order,
        },
        tx,
      );

      await this.rehireExemptionRepo.createTransaction(
        {
          requestId: request.id,
          stepOrder: firstStep.order,
          role: firstStep.allowedRoles[0] ?? "",
          action: "PENDING",
          actedBy: requestedBy,
        },
        tx,
      );

      await this.notifyExemptionStage(firstStep.allowedRoles, request.id, employeeId);

      return request;
    });
  }

  /** Requests currently pending at a step the caller's role is allowed to act on. */
  async listExemptionRequestsForRole(role: Role) {
    const steps = await this.rehireExemptionRepo.getSteps(false);
    const stepOrders = steps
      .filter((s) => s.allowedRoles.includes(role))
      .map((s) => s.order);
    return this.rehireExemptionRepo.findPendingAtStepOrders(stepOrders);
  }

  private async resolveExemptionStage(requestId: string, actingRole: Role) {
    const exemption = await this.rehireExemptionRepo.findById(requestId);
    if (!exemption) throw new ErrorHandler("Exemption request not found", 404);
    if (exemption.status !== "PENDING" || exemption.currentStepOrder == null) {
      throw new ErrorHandler("This exemption request has already been decided", 400);
    }

    const step = await this.rehireExemptionRepo.getStepByOrder(exemption.currentStepOrder);
    if (!step || !step.isActive) {
      throw new ErrorHandler(
        "The approval step this request is waiting on is no longer configured. Please contact Super Admin.",
        409,
      );
    }
    if (!step.allowedRoles.includes(actingRole)) {
      throw new ErrorHandler(
        `This stage requires approval from one of: ${step.allowedRoles.join(", ")}`,
        403,
      );
    }

    return { exemption, step };
  }

  async approveExemptionStage(
    id: string,
    approvedBy: { id: string; role: Role },
    comment?: string,
  ) {
    const { exemption, step } = await this.resolveExemptionStage(id, approvedBy.role);

    return this.executeInTransaction(async (tx) => {
      await this.rehireExemptionRepo.createTransaction(
        {
          requestId: id,
          stepOrder: step.order,
          role: approvedBy.role,
          action: "APPROVED",
          actedBy: approvedBy.id,
          comment,
        },
        tx,
      );

      const nextStep = await this.rehireExemptionRepo.getNextActiveStep(step.order);
      if (nextStep) {
        await this.rehireExemptionRepo.updateCurrentStep(id, nextStep.order, tx);
        await this.rehireExemptionRepo.createTransaction(
          {
            requestId: id,
            stepOrder: nextStep.order,
            role: nextStep.allowedRoles[0] ?? "",
            action: "PENDING",
            actedBy: approvedBy.id,
          },
          tx,
        );
        await this.notifyExemptionStage(nextStep.allowedRoles, id, exemption.employeeId);
        return { success: true, message: `Approved — forwarded to ${nextStep.label}` };
      }

      await this.rehireExemptionRepo.updateCurrentStep(id, null, tx);
      await this.rehireExemptionRepo.updateStatus(id, "APPROVED", tx);
      return { success: true, message: "Exemption request fully approved" };
    });
  }

  async rejectExemptionStage(
    id: string,
    rejectedBy: { id: string; role: Role },
    comment: string,
  ) {
    if (!comment) throw new ErrorHandler("Comment is required for rejection", 400);
    const { step } = await this.resolveExemptionStage(id, rejectedBy.role);

    return this.executeInTransaction(async (tx) => {
      await this.rehireExemptionRepo.createTransaction(
        {
          requestId: id,
          stepOrder: step.order,
          role: rejectedBy.role,
          action: "REJECTED",
          actedBy: rejectedBy.id,
          comment,
        },
        tx,
      );
      await this.rehireExemptionRepo.updateStatus(id, "REJECTED", tx);
      return { success: true, message: "Exemption request rejected" };
    });
  }

  private async notifyExemptionStage(allowedRoles: string[], requestId: string, employeeId: string) {
    await Promise.all(
      allowedRoles.map((role) =>
        this.appNotificationService.notifyRole(role, {
          title: "Rehire Exemption Approval Required",
          message: "A rehire exemption request is pending your approval.",
          candidateId: requestId,
          event: "REHIRE_EXEMPTION_APPROVAL_REQUIRED",
          redirectUrl: `/super-admin/rehire-exemption-workflow`,
        }),
      ),
    );
    void employeeId; // kept for signature clarity / future use (e.g. resolving employee name for the message)
  }

  // =====================================================
  // EXEMPTION APPROVAL FLOW CONFIG (Super Admin) — mirrors the
  // BillingApprovalFlowStep config pattern: order + label + allowedRoles[],
  // fully editable at runtime with no schema change or redeploy.
  // =====================================================

  async getExemptionFlowSteps() {
    return this.rehireExemptionRepo.getSteps(true);
  }

  async replaceExemptionFlow(steps: { order: number; label: string; allowedRoles: string[] }[]) {
    if (steps.length === 0) throw new ErrorHandler("Flow must have at least one step", 400);
    const orders = steps.map((s) => s.order);
    if (new Set(orders).size !== orders.length) {
      throw new ErrorHandler("Step orders must be unique", 400);
    }
    await this.rehireExemptionRepo.replaceSteps(steps);
    return this.rehireExemptionRepo.getSteps(true);
  }

  async createExemptionFlowStep(data: { order: number; label: string; allowedRoles: string[] }) {
    const existing = await this.rehireExemptionRepo.getStepByOrder(data.order);
    if (existing) {
      throw new ErrorHandler(`A step with order ${data.order} already exists`, 409);
    }
    return this.rehireExemptionRepo.createStep(data);
  }

  async updateExemptionFlowStep(
    id: string,
    data: { order?: number; label?: string; allowedRoles?: string[]; isActive?: boolean },
  ) {
    const step = await this.rehireExemptionRepo.findStepById(id);
    if (!step) throw new ErrorHandler("Flow step not found", 404);
    if (data.order !== undefined && data.order !== step.order) {
      const conflict = await this.rehireExemptionRepo.getStepByOrder(data.order);
      if (conflict) {
        throw new ErrorHandler(`A step with order ${data.order} already exists`, 409);
      }
    }
    return this.rehireExemptionRepo.updateStep(id, data);
  }

  async deleteExemptionFlowStep(id: string) {
    const step = await this.rehireExemptionRepo.findStepById(id);
    if (!step) throw new ErrorHandler("Flow step not found", 404);
    await this.rehireExemptionRepo.deleteStep(id);
  }

  // =====================================================
  // FULL HISTORY — GM-HR / GM / HR_MANAGER visibility only
  // =====================================================

  async getFullRehireHistoryForEmployee(employeeId: string) {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        fullName: true,
        employeeId: true,
        divisionCode: true,
        subdivisionCode: true,
        dateOfInactive: true,
        isBlacklisted: true,
        blacklistReason: true,
        blacklistedAt: true,
      },
    });
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    const form = await this.workflowRepo.getOnboardingForm(employeeId);
    const exemptions = await prisma.rehireExemptionRequest.findMany({
      where: { employeeId },
      orderBy: { createdAt: "desc" },
      include: { transactions: { orderBy: { actedAt: "asc" } } },
    });

    return { employee, form, exemptions };
  }
}
