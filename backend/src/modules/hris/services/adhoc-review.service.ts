import { AdhocReviewRepository } from "../repository/adhoc-review.repository";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import {
  AdhocReviewStatus,
  ReviewType,
  CancelWithdrawType,
  CancelWithdrawStatus,
} from "../../../../prisma/generated/prisma/enums";
import { Role } from "../../../config/roles";
import { prisma } from "../../../lib/prisma";
import { PerformanceRepository } from "../repository/performance.repository";
import { ConfirmationService } from "../services/confirmation.service";
import { emitSidebarStatsUpdate } from "../../../socket/socket";
import { DivisionHeadApprovalRepository } from "../repository/division-head-approval.repository";
import { PIPRepository } from "../repository/pip.repository";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { HrisAccessService, HrisActor } from "./hris-access.service";

export class AdhocReviewService {
  private repo = new AdhocReviewRepository();
  private access = new HrisAccessService();
  private divisionRepo = new DivisionHeadApprovalRepository();
  private notify = new AppNotificationService();
  private pipRepo = new PIPRepository();

  /** Blocks every normal workflow action while a cancel/withdraw request is awaiting Division Head approval. */
  private assertNotPendingCancelWithdraw(review: { cancelWithdrawStatus: CancelWithdrawStatus }) {
    if (review.cancelWithdrawStatus === CancelWithdrawStatus.PENDING_APPROVAL) {
      throw new ErrorHandler("A cancel/withdraw request is pending approval for this review", 400);
    }
  }

  private async broadcastStats() {
    try {
      const stats = await this.divisionRepo.getSidebarStatsCounts();
      emitSidebarStatsUpdate(
        [Role.HR_MANAGER, Role.HR_OPS, Role.DIVISION_HEAD, Role.ONBOARDING_REVIEWER, Role.DIVISION_ER],
        stats
      );
    } catch (err) {
      console.error("AdhocReviewService broadcastStats error:", err);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // SUPERVISOR: Initiate an adhoc review for a subordinate
  // ─────────────────────────────────────────────────────────────────────────────
  async createReview(data: {
    supervisorId: string;
    supervisorUserId: string;
    employeeId: string;
    rating: number;
    remarks?: string;
    evaluationData?: any;
    reviewPeriod: string;
    isPromotionRecommended?: boolean;
    isSalaryAdjustmentRecommended?: boolean;
    salaryIncrementAmount?: number;
    recommendedDesignationId?: string;
    effectiveDate?: Date;
  }) {
    const subordinate = await prisma.supervisorMapping.findFirst({
      where: {
        supervisorId: data.supervisorUserId,
        subordinateId: data.employeeId,
        subordinate: { isDeleted: false },
      },
    });
    if (!subordinate) {
      throw new ErrorHandler("Employee not found or is not an active subordinate", 404);
    }

    // 🔒 PIP BLOCK: Prevent recommending increments and promotions if in ACTIVE/EXTENDED PIP
    const activePip = await this.pipRepo.findActivePIPByEmployeeId(data.employeeId);
    if (activePip && (data.isPromotionRecommended || data.isSalaryAdjustmentRecommended)) {
        throw new ErrorHandler("This employee is currently on an active Performance Improvement Plan (PIP). Promotions and salary increments cannot be recommended until the PIP is successfully closed.", 400);
    }

    const review = await this.repo.create(data);

    // Notify the employee
    await this.notify.notifyEmployee(review.employeeId, {
      title: "Adhoc Performance Review — Action Required",
      message: `Your supervisor has submitted an Adhoc Performance Evaluation. Please review and acknowledge it.`,
      event: "ADHOC_REVIEW_INITIATED",
      redirectUrl: `/employee/performance`,
    }).catch(() => {});

    await this.broadcastStats();
    return review;
  }

  /** Enrich reviews with completion status from the confirmation flow */
  private async enrichIsFinished<T extends { status: AdhocReviewStatus; employeeId: string; supervisorId: string; reviewPeriod: string }>(
    reviews: T[],
  ): Promise<(T & { isFinished: boolean })[]> {
    return Promise.all(
      reviews.map(async (r) => {
        if (r.status !== AdhocReviewStatus.APPROVED_BY_DIVISION) {
          return { ...r, isFinished: false };
        }

        // Check if the proxy performance review has a signed confirmation letter
        const proxy = await prisma.performanceReview.findFirst({
          where: {
            employeeId: r.employeeId,
            supervisorId: r.supervisorId,
            type: ReviewType.ADHOC,
            reviewPeriod: r.reviewPeriod,
          },
          include: {
            confirmations: {
              include: {
                changeLogs: {
                  where: {
                    signedDocumentFileKey: { not: null },
                  },
                },
              },
            },
          },
        });

        const isFinished = !!proxy?.confirmations?.some((c) => c.changeLogs.length > 0);
        return { ...r, isFinished };
      })
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // SUPERVISOR: Get all reviews I created
  // ─────────────────────────────────────────────────────────────────────────────
  async getMySupervisorReviews(supervisorId: string) {
    const reviews = await this.repo.findBySupervisor(supervisorId);
    return this.enrichIsFinished(reviews);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // SUPERVISOR: Get reviews I created, filtered by status group and paginated server-side
  // ─────────────────────────────────────────────────────────────────────────────
  async getMyReviewsPaginated(
    supervisorId: string,
    params: { statusGroup?: "IN_PROGRESS" | "APPROVED" | "CANCELLED" | "ALL"; page?: number; limit?: number; search?: string },
  ) {
    const { data, pagination } = await this.repo.findBySupervisorPaginated(supervisorId, params);
    return { data: await this.enrichIsFinished(data), pagination };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // EMPLOYEE: Get reviews pending my acknowledgement / final sign-off
  // ─────────────────────────────────────────────────────────────────────────────
  async getMyPendingReviews(employeeId: string) {
    return this.repo.findPendingForEmployee(employeeId);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // EMPLOYEE: Acknowledge (initial)
  // ─────────────────────────────────────────────────────────────────────────────
  async employeeAcknowledge(id: string, comment?: string, isOneOnOneDiscussion?: boolean) {
    const review = await this.repo.findById(id);
    if (!review) throw new ErrorHandler("Adhoc review not found", 404);
    this.assertNotPendingCancelWithdraw(review);

    if (review.status !== AdhocReviewStatus.PENDING_EMPLOYEE_ACKNOWLEDGEMENT) {
      throw new ErrorHandler("Review is not pending employee acknowledgement", 409);
    }

    const updated = await this.repo.updateStatus(id, AdhocReviewStatus.PENDING_DIVISION_APPROVAL, {
      isEmployeeAcknowledged: true,
      employeeAcknowledgedAt: new Date(),
      employeeComment: comment ?? "",
      isOneOnOneDiscussion: isOneOnOneDiscussion ?? false,
    });

    // Notify Division Head
    await this.notify.notifyRole(Role.DIVISION_HEAD, {
      title: "Adhoc Review — Approval Required",
      message: `${review.employee.fullName}'s Adhoc Performance Evaluation has been acknowledged and needs your approval.`,
      candidateId: review.id,
      candidateName: review.employee.fullName,
      event: "ADHOC_REVIEW_ACKNOWLEDGED",
      redirectUrl: `/division-head/adhoc-reviews`,
    }).catch(() => {});

    await this.broadcastStats();
    return updated;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // EMPLOYEE: Final sign-off (after correction cycle)
  // ─────────────────────────────────────────────────────────────────────────────
  async employeeFinalSignOff(id: string, comment?: string) {
    const review = await this.repo.findById(id);
    if (!review) throw new ErrorHandler("Adhoc review not found", 404);
    this.assertNotPendingCancelWithdraw(review);

    if (review.status !== AdhocReviewStatus.PENDING_EMPLOYEE_FINAL_SIGN_OFF) {
      throw new ErrorHandler("Review is not pending employee final sign-off", 409);
    }

    const updated = await this.repo.updateStatus(id, AdhocReviewStatus.PENDING_DIVISION_FINAL_APPROVAL, {
      isEmployeeFinalSignOff: true,
      employeeFinalSignOffAt: new Date(),
      employeeFinalComment: comment ?? "",
    });

    await this.notify.notifyRole(Role.DIVISION_HEAD, {
      title: "Adhoc Review — Final Approval Required",
      message: `${review.employee.fullName} has completed their final sign-off. Please give your final approval.`,
      candidateId: review.id,
      candidateName: review.employee.fullName,
      event: "ADHOC_REVIEW_FINAL_SIGN_OFF",
      redirectUrl: `/division-head/adhoc-reviews`,
    }).catch(() => {});

    await this.broadcastStats();
    return updated;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // DIVISION HEAD: Get all adhoc reviews pending approval
  // ─────────────────────────────────────────────────────────────────────────────
  async getPendingForDivisionHead() {
    return this.repo.findPendingForDivisionHead();
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // DIVISION HEAD: Get all adhoc reviews approved
  // ─────────────────────────────────────────────────────────────────────────────
  async getApprovedForDivisionHead() {
    return this.repo.findApprovedForDivisionHead();
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // DIVISION HEAD: Approve (first approval OR final approval)
  // ─────────────────────────────────────────────────────────────────────────────
  async divisionApprove(id: string, comment?: string) {
    const review = await this.repo.findById(id);
    if (!review) throw new ErrorHandler("Adhoc review not found", 404);
    this.assertNotPendingCancelWithdraw(review);

    const validStatuses: AdhocReviewStatus[] = [
      AdhocReviewStatus.PENDING_DIVISION_APPROVAL,
      AdhocReviewStatus.PENDING_DIVISION_FINAL_APPROVAL,
    ];
    if (!validStatuses.includes(review.status)) {
      throw new ErrorHandler("Review is not pending Division Head approval", 409);
    }

    const isFinal = review.status === AdhocReviewStatus.PENDING_DIVISION_FINAL_APPROVAL;

    const updated = await this.repo.updateStatus(id, AdhocReviewStatus.APPROVED_BY_DIVISION, {
      isDivisionApproved: true,
      divisionApprovedAt: new Date(),
      divisionComment: comment ?? "",
      ...(isFinal && {
        isDivisionFinalApproved: true,
        divisionFinalApprovedAt: new Date(),
        divisionFinalComment: comment ?? "",
      }),
      isForwardedToHROps: true,
      forwardedToHROpsAt: new Date(),
    });

    // Notify HR Ops
    await this.notify.notifyRole(Role.HR_OPS, {
      title: "Adhoc Review Approved — Action Required",
      message: `${review.employee.fullName}'s Adhoc Performance Evaluation has been approved. Please apply the changes.`,
      candidateId: review.id,
      candidateName: review.employee.fullName,
      event: "ADHOC_REVIEW_APPROVED",
      redirectUrl: `/hr-ops/reviews`,
    }).catch(() => {});

    // Trigger Letter Generation Flow if there are recommendations
    if (updated.isSalaryAdjustmentRecommended || updated.isPromotionRecommended) {
      try {
        const perfRepo = new PerformanceRepository();
        const confService = new ConfirmationService();

        // 1. Create a proxy PerformanceReview of type ADHOC
        const proxyReview = await perfRepo.create({
          employeeId: updated.employeeId,
          supervisorId: updated.supervisorId,
          rating: updated.rating,
          reviewPeriod: updated.reviewPeriod,
          type: "ADHOC",
          status: "APPROVED_BY_DIVISION",
          isDivisionApproved: true,
          divisionApprovedAt: new Date(),
          divisionComment: updated.divisionComment || "Approved via Adhoc Review workflow",
          isPromotionRecommended: updated.isPromotionRecommended,
          isSalaryAdjustmentRecommended: updated.isSalaryAdjustmentRecommended,
          salaryIncrementAmount: updated.salaryIncrementAmount,
          recommendedDesignationId: updated.recommendedDesignationId,
          effectiveDate: updated.effectiveDate,
          evaluationData: updated.evaluationData,
          remarks: updated.remarks,
        });

        // 2. Push to Confirmation flow
        await confService.pushToConfirmation(proxyReview.id, updated.supervisorId, {
          comment: updated.divisionComment || "Auto-pushed from Adhoc Review approval",
          salaryIncrement: updated.isSalaryAdjustmentRecommended,
          promotion: updated.isPromotionRecommended,
          autoApprove: true,
        });
      } catch (err) {
        console.error("Failed to trigger letter generation flow for adhoc review:", err);
      }
    }

    // Notify the employee
    await this.notify.notifyEmployee(review.employeeId, {
      title: "Adhoc Review Approved",
      message: `Your Adhoc Performance Evaluation has been fully approved. HR Ops will contact you regarding the changes.`,
      event: "ADHOC_REVIEW_FULLY_APPROVED",
      redirectUrl: `/employee/performance`,
    }).catch(() => {});

    await this.broadcastStats();
    return updated;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // DIVISION HEAD: Request correction → goes back to Supervisor
  // ─────────────────────────────────────────────────────────────────────────────
  async requestCorrection(id: string, correctionDetails: string) {
    const review = await this.repo.findById(id);
    if (!review) throw new ErrorHandler("Adhoc review not found", 404);
    this.assertNotPendingCancelWithdraw(review);

    const validStatuses: AdhocReviewStatus[] = [
      AdhocReviewStatus.PENDING_DIVISION_APPROVAL,
      AdhocReviewStatus.PENDING_DIVISION_FINAL_APPROVAL,
    ];
    if (!validStatuses.includes(review.status)) {
      throw new ErrorHandler("Review is not pending Division Head approval", 409);
    }

    const updated = await this.repo.updateStatus(id, AdhocReviewStatus.CORRECTION_REQUIRED, {
      isDivisionRequestedCorrections: true,
      divisionRequestedCorrectionsAt: new Date(),
      correctionDetails,
    });

    // Notify supervisor
    await this.notify.notifyEmployee(review.supervisorId, {
      title: "Adhoc Review — Correction Required",
      message: `Division Head has requested corrections to the Adhoc Review for ${review.employee.fullName}.`,
      event: "ADHOC_REVIEW_CORRECTION_REQUIRED",
      redirectUrl: `/employee/supervisor/adhoc-reviews`,
    }).catch(() => {});

    await this.broadcastStats();
    return updated;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // SUPERVISOR: Resubmit after correction
  // ─────────────────────────────────────────────────────────────────────────────
  async resubmit(
    id: string,
    data: {
      rating?: number;
      remarks?: string;
      evaluationData?: any;
      isPromotionRecommended?: boolean;
      isSalaryAdjustmentRecommended?: boolean;
      salaryIncrementAmount?: number;
    },
  ) {
    const review = await this.repo.findById(id);
    if (!review) throw new ErrorHandler("Adhoc review not found", 404);
    this.assertNotPendingCancelWithdraw(review);

    if (review.status !== AdhocReviewStatus.CORRECTION_REQUIRED) {
      throw new ErrorHandler("Review does not require correction", 400);
    }

    // 🔒 PIP BLOCK: Prevent recommending increments and promotions if in ACTIVE/EXTENDED PIP
    const activePip = await this.pipRepo.findActivePIPByEmployeeId(review.employeeId);
    if (activePip && (data.isPromotionRecommended || data.isSalaryAdjustmentRecommended)) {
        throw new ErrorHandler("This employee is currently on an active Performance Improvement Plan (PIP). Promotions and salary increments cannot be recommended until the PIP is successfully closed.", 400);
    }

    const updated = await this.repo.updateStatus(id, AdhocReviewStatus.PENDING_EMPLOYEE_FINAL_SIGN_OFF, {
      ...data,
      isDivisionRequestedCorrections: false,
    });

    // Notify employee to do final sign-off
    await this.notify.notifyEmployee(review.employeeId, {
      title: "Adhoc Review Updated — Final Sign-off Required",
      message: `Your supervisor has updated the Adhoc Review. Please give your final sign-off.`,
      event: "ADHOC_REVIEW_RESUBMITTED",
      redirectUrl: `/employee/performance`,
    }).catch(() => {});

    await this.broadcastStats();
    return updated;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // CANCEL / WITHDRAW: Supervisor or Employee requests it (needs Division Head
  // approval); Division Head, HR Ops, or HR Manager raising it on behalf applies
  // immediately except when raised by Division Head, who is also the approver.
  // ─────────────────────────────────────────────────────────────────────────────
  async requestCancelOrWithdraw(
    id: string,
    actedBy: { userId: string; employeeId?: string; role: Role },
    reason: string,
    type: "CANCEL" | "WITHDRAW" = "CANCEL",
  ) {
    if (!reason?.trim()) throw new ErrorHandler("Reason is required", 400);

    const review = await this.repo.findById(id);
    if (!review) throw new ErrorHandler("Adhoc review not found", 404);

    const terminalStatuses: AdhocReviewStatus[] = [
      AdhocReviewStatus.APPROVED_BY_DIVISION,
      AdhocReviewStatus.REJECTED,
      AdhocReviewStatus.CANCELLED,
    ];
    if (terminalStatuses.includes(review.status)) {
      throw new ErrorHandler("This review has already been finalized and cannot be cancelled or withdrawn", 409);
    }
    this.assertNotPendingCancelWithdraw(review);

    if (
      actedBy.role === Role.EMPLOYEE &&
      actedBy.employeeId !== review.supervisorId &&
      actedBy.employeeId !== review.employeeId
    ) {
      throw new ErrorHandler("You are not authorized to cancel or withdraw this review", 403);
    }

    if (actedBy.role === Role.DIVISION_HEAD) {
      const lobCodes = await this.divisionRepo.getAccessibleSubdivisions(actedBy.userId, actedBy.role);
      if (!lobCodes || !lobCodes.includes(review.employee.subdivisionCode ?? "")) {
        throw new ErrorHandler("You are not authorized to act on this review", 403);
      }
    }

    const cancelType = type === "WITHDRAW" ? CancelWithdrawType.WITHDRAW : CancelWithdrawType.CANCEL;
    const actionLabel = cancelType === CancelWithdrawType.WITHDRAW ? "withdraw" : "cancel";

    // Division Head is also the approver for this workflow — nothing to route to.
    if (actedBy.role === Role.DIVISION_HEAD) {
      const updated = await this.repo.updateStatus(id, AdhocReviewStatus.CANCELLED, {
        cancelWithdrawType: cancelType,
        cancelWithdrawReason: reason.trim(),
        cancelWithdrawRequestedById: actedBy.userId,
        cancelWithdrawRequestedAt: new Date(),
        cancelWithdrawDecisionById: actedBy.userId,
        cancelWithdrawDecisionAt: new Date(),
        cancelWithdrawDecisionComment: "Auto-approved (raised by Division Head)",
      });

      await this.notify.notifyEmployee(review.supervisorId, {
        title: `Adhoc Review ${actionLabel}led`,
        message: `${review.employee.fullName}'s Adhoc Performance Evaluation has been ${actionLabel}led by the Division Head.`,
        event: "ADHOC_REVIEW_CANCELLED",
        redirectUrl: `/employee/supervisor/adhoc-reviews`,
      }).catch(() => {});
      await this.notify.notifyEmployee(review.employeeId, {
        title: `Adhoc Review ${actionLabel}led`,
        message: `The Adhoc Performance Evaluation involving you has been ${actionLabel}led by the Division Head.`,
        event: "ADHOC_REVIEW_CANCELLED",
        redirectUrl: `/employee/performance`,
      }).catch(() => {});

      await this.broadcastStats();
      return updated;
    }

    const updated = await this.repo.updateStatus(id, review.status, {
      cancelWithdrawType: cancelType,
      cancelWithdrawStatus: CancelWithdrawStatus.PENDING_APPROVAL,
      cancelWithdrawReason: reason.trim(),
      cancelWithdrawRequestedById: actedBy.userId,
      cancelWithdrawRequestedAt: new Date(),
    });

    await this.notify.notifyRole(Role.DIVISION_HEAD, {
      title: `Adhoc Review — ${actionLabel === "withdraw" ? "Withdrawal" : "Cancellation"} Approval Required`,
      message: `A request to ${actionLabel} ${review.employee.fullName}'s Adhoc Performance Evaluation needs your approval.`,
      candidateId: review.id,
      candidateName: review.employee.fullName,
      event: "ADHOC_REVIEW_CANCEL_WITHDRAW_REQUESTED",
      redirectUrl: `/division-head/adhoc-reviews`,
    }).catch(() => {});

    await this.broadcastStats();
    return updated;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // DIVISION HEAD: Get pending + decided cancel/withdraw requests in one paginated list
  // ─────────────────────────────────────────────────────────────────────────────
  async getCancelWithdrawals(
    actedBy: { userId: string; role: Role },
    params: { page?: number; limit?: number; search?: string },
  ) {
    const lobCodes = await this.divisionRepo.getAccessibleSubdivisions(actedBy.userId, actedBy.role);
    return this.repo.findCancelWithdrawalsPaginated({ ...params, lobCodes });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // DIVISION HEAD: Approve or reject a pending cancel/withdraw request
  // ─────────────────────────────────────────────────────────────────────────────
  async decideCancelWithdraw(
    id: string,
    actedBy: { userId: string; role: Role },
    decision: "APPROVE" | "REJECT",
    comment?: string,
  ) {
    const review = await this.repo.findById(id);
    if (!review) throw new ErrorHandler("Adhoc review not found", 404);

    if (actedBy.role === Role.DIVISION_HEAD) {
      const lobCodes = await this.divisionRepo.getAccessibleSubdivisions(actedBy.userId, actedBy.role);
      if (!lobCodes || !lobCodes.includes(review.employee.subdivisionCode ?? "")) {
        throw new ErrorHandler("You are not authorized to act on this review", 403);
      }
    }

    if (review.cancelWithdrawStatus !== CancelWithdrawStatus.PENDING_APPROVAL) {
      throw new ErrorHandler("There is no pending cancel/withdraw request for this review", 400);
    }

    const isWithdraw = review.cancelWithdrawType === CancelWithdrawType.WITHDRAW;
    const actionLabel = isWithdraw ? "withdrawal" : "cancellation";

    const updated = await this.repo.updateStatus(
      id,
      decision === "APPROVE" ? AdhocReviewStatus.CANCELLED : review.status,
      {
        cancelWithdrawStatus: CancelWithdrawStatus.NONE,
        cancelWithdrawDecisionById: actedBy.userId,
        cancelWithdrawDecisionAt: new Date(),
        cancelWithdrawDecisionComment: comment ?? "",
      },
    );

    // Notify whoever actually raised the request — not always the supervisor.
    const requester = review.cancelWithdrawRequestedBy;
    if (requester) {
      const requesterRedirectUrl =
        requester.role === "DIVISION_HEAD"
          ? "/division-head/adhoc-reviews"
          : requester.email === review.employee.email
            ? "/employee/performance"
            : "/employee/supervisor/adhoc-reviews";

      await this.notify.notifyUserById(requester.id, {
        title: decision === "APPROVE" ? `Adhoc Review ${actionLabel} approved` : `Adhoc Review ${actionLabel} request rejected`,
        message:
          decision === "APPROVE"
            ? `Your request to ${isWithdraw ? "withdraw" : "cancel"} ${review.employee.fullName}'s Adhoc Performance Evaluation has been approved.`
            : `Your request to ${isWithdraw ? "withdraw" : "cancel"} ${review.employee.fullName}'s Adhoc Performance Evaluation has been rejected.`,
        event: decision === "APPROVE" ? "ADHOC_REVIEW_CANCEL_WITHDRAW_APPROVED" : "ADHOC_REVIEW_CANCEL_WITHDRAW_REJECTED",
        redirectUrl: requesterRedirectUrl,
      }).catch(() => {});
    }

    if (decision === "APPROVE") {
      await this.notify.notifyEmployee(review.employeeId, {
        title: `Adhoc Review ${actionLabel}`,
        message: `The Adhoc Performance Evaluation involving you has been ${isWithdraw ? "withdrawn" : "cancelled"}.`,
        event: "ADHOC_REVIEW_CANCELLED",
        redirectUrl: `/employee/performance`,
      }).catch(() => {});
    }

    await this.broadcastStats();
    return updated;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // GET single review by ID
  // ─────────────────────────────────────────────────────────────────────────────
  async getById(id: string, actor: HrisActor) {
    const review = await this.repo.findById(id);
    if (review) await this.access.assertCanViewReview(actor, review);
    return review;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // GET all reviews (HR Ops / Admin)
  // ─────────────────────────────────────────────────────────────────────────────
  async getAll(params?: { page?: number; limit?: number; search?: string }) {
    return this.repo.findAll(params);
  }
}
