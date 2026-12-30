import { Role } from "../../../config/roles";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { PerformanceRepository } from "../repository/performance.repository";
import { PIPStatus, CancelWithdrawType, CancelWithdrawStatus } from "../../../../prisma/generated/prisma/enums";
import { PIPRepository } from "../repository/pip.repository";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { HrisAccessService, HrisActor } from "./hris-access.service";

export class PerformanceService {
  private repo = new PerformanceRepository();
  private access = new HrisAccessService();
  private pipRepo = new PIPRepository();
  private appNotificationService = new AppNotificationService();

  /** Blocks every normal workflow action while a cancel/withdraw request is awaiting Division Head approval. */
  private assertNotPendingCancelWithdraw(review: { cancelWithdrawStatus: CancelWithdrawStatus }) {
    if (review.cancelWithdrawStatus === CancelWithdrawStatus.PENDING_APPROVAL) {
      throw new ErrorHandler("A cancel/withdraw request is pending approval for this review", 400);
    }
  }

  async createReview(data: {
    supervisorId: string;
    employeeId: string;
    rating: number;
    remarks?: string;
    reviewPeriod: string;
    type?: "PROBATION" | "CONTRACT_RENEWAL";
    evaluation?: {
      criteria: {
        attendance: number;
        punctuality: number;
        knowledgeOfWork: number;
        acceptingResponsibilities: number;
        teamwork: number;
        willingnessToImprove: number;
        adherenceToRules: number;
        contributionToCompanyProgress: number;
      };
      outcome: {
        promotionRecommended: boolean;
        salaryAdjustmentRecommended: boolean;
        salaryIncrementAmount?: number | null;
        recommendedDesignationId?: string;
        effectiveDate?: string;
        probationStatus: "CONFIRMED" | "EXTENDED" | "NOT_CONFIRMED" | null;
      };
      meta: {
        evaluationDate: string;
        periodLabel: string;
        periodOtherText?: string;
        feedback?: string;
        evaluatorName?: string;
        evaluatorDesignation?: string;
      };
    };
  }) {
    if (data.rating < 1 || data.rating > 5) {
      throw new ErrorHandler("Rating must be between 1 and 5", 400);
    }

    // 🔒 PIP BLOCK: Prevent recommending increments and promotions if in ACTIVE/EXTENDED PIP
    const activePip = await this.pipRepo.findActivePIPByEmployeeId(
      data.employeeId,
    );
    if (
      activePip &&
      (data.evaluation?.outcome.promotionRecommended ||
        data.evaluation?.outcome.salaryAdjustmentRecommended)
    ) {
      throw new ErrorHandler("This employee is currently on an active Performance Improvement Plan (PIP). Promotions and salary increments cannot be recommended until the PIP is successfully closed.", 400);
    }

    const { evaluation, ...base } = data;

    let finalRemarks = base.remarks ?? "";
    if (evaluation) {
      const lines: string[] = [];
      lines.push("EMPLOYEE PERFORMANCE EVALUATION");
      if (evaluation.meta.evaluationDate) {
        lines.push(`Date of Evaluation: ${evaluation.meta.evaluationDate}`);
      }
      lines.push(`Period of Evaluation: ${evaluation.meta.periodLabel}`);
      if (evaluation.meta.periodOtherText) {
        lines.push(`Period (Other): ${evaluation.meta.periodOtherText}`);
      }
      lines.push("");
      lines.push("Criteria Ratings (1–5):");
      lines.push(`1. Attendance: ${evaluation.criteria.attendance}`);
      lines.push(`2. Punctuality: ${evaluation.criteria.punctuality}`);
      lines.push(
        `3. Knowledge of work & performance: ${evaluation.criteria.knowledgeOfWork}`,
      );
      lines.push(
        `4. Accepting Responsibilities: ${evaluation.criteria.acceptingResponsibilities}`,
      );
      lines.push(`5. Teamwork: ${evaluation.criteria.teamwork}`);
      lines.push(
        `6. Willingness to improve: ${evaluation.criteria.willingnessToImprove}`,
      );
      lines.push(
        `7. Adherence to company rules & regulations including QMS: ${evaluation.criteria.adherenceToRules}`,
      );
      lines.push(
        `8. Contribution to Company Progress: ${evaluation.criteria.contributionToCompanyProgress}`,
      );
      lines.push("");

      if (evaluation.meta.feedback) {
        lines.push("Feedback:");
        lines.push(evaluation.meta.feedback);
        lines.push("");
      }

      lines.push("Evaluation Outcome:");
      lines.push(
        `- Promotion Recommended: ${evaluation.outcome.promotionRecommended ? "Yes" : "No"}`,
      );
      lines.push(
        `- Salary Adjustment Recommended: ${evaluation.outcome.salaryAdjustmentRecommended ? "Yes" : "No"}`,
      );
      if (evaluation.outcome.probationStatus) {
        lines.push(`- Probation Status: ${evaluation.outcome.probationStatus}`);
      }
      lines.push("");

      if (
        evaluation.meta.evaluatorName ||
        evaluation.meta.evaluatorDesignation
      ) {
        lines.push("Evaluation done by:");
        if (evaluation.meta.evaluatorName) {
          lines.push(`Name: ${evaluation.meta.evaluatorName}`);
        }
        if (evaluation.meta.evaluatorDesignation) {
          lines.push(`Designation: ${evaluation.meta.evaluatorDesignation}`);
        }
        lines.push("");
      }

      const richText = lines.join("\n");
      finalRemarks = finalRemarks ? `${finalRemarks}\n\n${richText}` : richText;
    }

    const review = await this.repo.create({
      ...base,
      remarks: finalRemarks,
      evaluationData: evaluation ?? undefined,
      status: "PENDING_EMPLOYEE_ACKNOWLEDGEMENT",
      type: data.type ?? "PROBATION",
      isPromotionRecommended: evaluation?.outcome.promotionRecommended ?? false,
      isSalaryAdjustmentRecommended:
        evaluation?.outcome.salaryAdjustmentRecommended ?? false,
      salaryIncrementAmount: evaluation?.outcome.salaryIncrementAmount ?? null,
      recommendedDesignationId:
        evaluation?.outcome.recommendedDesignationId || undefined,
      effectiveDate: evaluation?.outcome.effectiveDate
        ? new Date(evaluation.outcome.effectiveDate)
        : undefined,
    });

    if (data.type === "CONTRACT_RENEWAL") {
      const outcome = evaluation?.outcome as any;
      const contractAction = outcome?.contractAction || "RENEW";

      await this.repo.upsertContractRenewal(review.id, {
        recommendedAction: contractAction,
        supervisorId: data.supervisorId,
        employeeId: data.employeeId,
        status: "PENDING",
      });
    }

    const employee = await this.repo.findEmployeeMinimal(data.employeeId);

    if (employee?.email) {
      const user = await this.repo.findUserByEmailMinimal(employee.email);
      if (user?.id) {
        const typeLabel = (data.type || "PROBATION").replace(/_/g, " ");
        await this.appNotificationService.notifyUserById(user.id, {
          title: `New ${typeLabel} Review`,
          message: `Your supervisor has submitted your ${typeLabel.toLowerCase()} review. Please acknowledge it.`,
          candidateId: data.employeeId,
          event: "PERFORMANCE_REVIEW_ACK_REQUIRED",
          redirectUrl: `/employee/performance`,
        });
      }
    }

    return review;
  }

  async getMyReviews(employeeId: string) {
    return this.repo.findByUser(employeeId);
  }

  async getReviewById(id: string, actor: HrisActor) {
    const review = await this.repo.findReviewDetail(id);
    if (review) await this.access.assertCanViewReview(actor, review);
    return review;
  }

  async getPendingAcknowledgements(user: any) {
    const employee = await this.repo.findEmployeeByCriteria({
      OR: [{ employeeId: user.id }, { email: user.email }],
    });

    if (!employee) return [];

    return this.repo.getPendingAcknowledgements(employee.id);
  }

  async divisionApproveReview(reviewId: string, comment?: string) {
    const review = await this.repo.findById(reviewId);

    if (!review) throw new ErrorHandler("Review not found", 404);
    this.assertNotPendingCancelWithdraw(review);

    if (review.type === "ADHOC") {
      if (
        review.status !== "PENDING_DIVISION_APPROVAL" &&
        review.status !== "PENDING_DIVISION_FINAL_APPROVAL"
      ) {
        throw new ErrorHandler(
          "Adhoc review must be acknowledged by employee before division approval",
         400);
      }
    } else if (review.status !== "PENDING_DIVISION_APPROVAL") {
      throw new ErrorHandler(
        "Review must be acknowledged by employee before division approval",
       400);
    }

    const updated = await this.repo.approveByDivision(reviewId, comment);

    if (
      updated.type === "CONTRACT_RENEWAL" ||
      updated.type === "PROBATION" ||
      updated.type === "ANNUAL_PERFORMANCE" ||
      updated.type === "ADHOC"
    ) {
      const outcome = (updated.evaluationData as any)?.outcome;
      const empData = await this.repo.findEmployeeMinimal(updated.employeeId);
      const empName = empData?.fullName || "an employee";
      const isExpat = empData?.isExpat || false;

      if (updated.type === "CONTRACT_RENEWAL") {
        await this.repo.upsertContractRenewal(updated.id, {
          recommendedAction: outcome?.contractAction || "RENEW",
          isDivisionApproved: true,
          divisionApprovedAt: new Date(),
          isEmployeeAcknowledged: true,
          employeeAcknowledgedAt: new Date(),
          status:
            outcome?.contractAction === "DISCONTINUE" ||
            outcome?.contractAction === "TERMINATE"
              ? "REJECTED"
              : "APPROVED",
          employeeId: updated.employeeId,
          supervisorId: updated.supervisorId,
        });
      }

      const isDiscontinued =
        (updated.type === "CONTRACT_RENEWAL" &&
          (outcome?.contractAction === "DISCONTINUE" ||
            outcome?.contractAction === "TERMINATE")) ||
        (updated.type === "PROBATION" &&
          (outcome?.probationStatus === "NOT_CONFIRMED" ||
            outcome?.probationStatus === "DISCONTINUED"));

      if (isDiscontinued) {
        const actionLabel =
          updated.type === "PROBATION"
            ? "not confirmed"
            : outcome?.contractAction?.toLowerCase() || "discontinued";
        const jsonEffectiveDate = outcome?.effectiveDate;
        const lwdStr = updated.effectiveDate || jsonEffectiveDate;
        const lwd = lwdStr ? new Date(lwdStr) : new Date();

        const linkedPip = await this.repo.findLinkedPip(updated.id);

        if (linkedPip) {
          await this.repo.updatePipStatus(linkedPip.id, {
            status: PIPStatus.FAILED,
            isDivisionApproved: true,
            divisionApprovedAt: new Date(),
            divisionComment: comment,
          });
        }

        const discontinuationService =
          new (require("./discontinuation.service").DiscontinuationService)();
        await discontinuationService.initiateDiscontinuation(
          updated.id,
          lwd,
          comment ||
            `${updated.type === "PROBATION" ? "Probation" : "Contract"} ${actionLabel} by Supervisor & Approved by Division Head`,
        );

        await this.appNotificationService.notifyRole(Role.HR_OPS, {
          title: "Employee Discontinuation",
          message: `The ${updated.type === "PROBATION" ? "probation" : "contract"} for ${empName} has been ${actionLabel}. Please process exit checklist.`,
          candidateId: updated.employeeId,
          event: "DISCONTINUATION_INITIATED",
          redirectUrl: `/hr-ops/discontinuations`,
          divisionCode: (empData as any)?.divisionCode,
        });

        return updated;
      }

      const linkedPip = await this.repo.findLinkedPip(updated.id);

      if (linkedPip) {
        await this.repo.updatePipStatus(linkedPip.id, {
          status: PIPStatus.SUCCESS,
          isDivisionApproved: true,
          divisionApprovedAt: new Date(),
          divisionComment: comment,
        });
      }

      if (
        updated.type === "PROBATION" ||
        updated.type === "ANNUAL_PERFORMANCE" ||
        updated.type === "ADHOC" ||
        linkedPip
      ) {
        const confirmationService =
          new (require("./confirmation.service").ConfirmationService)();
        try {
          if (
            (updated.type === "ANNUAL_PERFORMANCE" ||
              updated.type === "ADHOC") &&
            !updated.isSalaryAdjustmentRecommended &&
            !updated.isPromotionRecommended
          ) {
            // Skip if no recommendations
          } else {
            await confirmationService.pushToConfirmation(
              updated.id,
              updated.supervisorId,
              {
                comment: comment || "Auto-pushed after division approval",
                salaryIncrement: updated.isSalaryAdjustmentRecommended,
                promotion: updated.isPromotionRecommended,
                autoApprove: true,
              },
            );
          }
        } catch (err) {
          console.error("Auto-push to confirmation failed:", err);
        }
      }

      if (updated.type === "CONTRACT_RENEWAL" && !isExpat) {
        await this.appNotificationService.notifyRole(Role.HR_OPS, {
          title: "Contract Renewal Approved: Preparation Required",
          message: `Performance review for ${empName} has been approved for contract renewal. Please prepare the allowance letter.`,
          candidateId: updated.employeeId,
          event: "CONTRACT_RENEWAL_APPROVED",
          redirectUrl: `/hr-ops/reviews`,
          divisionCode: (empData as any)?.divisionCode,
        });

        await this.appNotificationService.notifyRole(Role.ONBOARDING_REVIEWER, {
          title: "Contract Renewal Approved: Renewal Required",
          message: `Performance review for ${empName} has been approved. Please initiate the contract renewal process.`,
          candidateId: updated.employeeId,
          event: "CONTRACT_RENEWAL_APPROVED",
          redirectUrl: `/onboarding/contract-renewals`,
          divisionCode: (empData as any)?.divisionCode,
        });

        await this.appNotificationService.notifyRole(Role.ONBOARDING_APPROVER, {
          title: "Contract Renewal Approved: Renewal Required",
          message: `Performance review for ${empName} has been approved. Please review and approve the contract renewal.`,
          candidateId: updated.employeeId,
          event: "CONTRACT_RENEWAL_APPROVED",
          redirectUrl: `/onboarding/contract-renewals`,
          divisionCode: (empData as any)?.divisionCode,
        });
      }

      if (isExpat) {
        const msg = `Performance review for expatriate ${empName} has been approved. Please initiate the visa renewal process.`;

        await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
          title: "Visa Renewal Required: Performance Approved",
          message: msg,
          candidateId: updated.employeeId,
          event: "VISA_RENEWAL_REQUIRED",
          redirectUrl: `/division-er/rv-renewal`,
          divisionCode: (empData as any)?.divisionCode,
        });

        // Notify HR Ops to generate the allowance letter for this expat employee
        await this.appNotificationService.notifyRole(Role.HR_OPS, {
          title: "Allowance Letter Generation Required",
          message: `Contract renewal for expatriate ${empName} has been approved. Please generate the allowance letter.`,
          candidateId: updated.employeeId,
          event: "CONTRACT_RENEWAL_APPROVED",
          redirectUrl: `/hr-ops/allowance-letter-generation`,
          divisionCode: (empData as any)?.divisionCode,
        });

        await this.appNotificationService.notifyEmployee(updated.employeeId, {
          title: "Visa Renewal Process Initiated",
          message:
            "Your contract renewal has been approved, and your visa renewal process has been initiated.",
          event: "VISA_RENEWAL_INITIATED",
          redirectUrl: "/employee/profile",
        });
      }
    }

    return updated;
  }

  async acknowledgeReview(
    reviewId: string,
    comment?: string,
    isOneOnOneDiscussion?: boolean,
  ) {
    const review = await this.repo.findById(reviewId);
    if (!review) throw new ErrorHandler("Review not found", 404);
    this.assertNotPendingCancelWithdraw(review);

    const updated = await this.repo.acknowledge(
      reviewId,
      comment,
      isOneOnOneDiscussion,
    );
    const empData = await this.repo.findEmployeeMinimal(updated.employeeId);

    const typeLabel = (updated.type || "PERFORMANCE").replace(/_/g, " ");

    // If it's an ADHOC review and it was in FINAL_SIGN_OFF, it moves to FINAL_APPROVAL
    if (
      updated.type === "ADHOC" &&
      updated.status === "PENDING_EMPLOYEE_FINAL_SIGN_OFF"
    ) {
      await this.repo.updateStatus(
        updated.id,
        "PENDING_DIVISION_FINAL_APPROVAL",
      );
    }

    await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
      title: `${typeLabel} Review Acknowledged`,
      message: `${empData?.fullName || "An employee"} has acknowledged their ${typeLabel.toLowerCase()} review and it is now pending your approval.`,
      candidateId: updated.employeeId,
      event: "PERFORMANCE_REVIEW_ACKNOWLEDGED",
      redirectUrl: `/division-head/reviews/${updated.id}`,
      divisionCode: (empData as any)?.divisionCode,
    });

    return updated;
  }

  async requestReviewCorrection(reviewId: string, comment?: string) {
    const review = await this.repo.findById(reviewId);
    if (review) this.assertNotPendingCancelWithdraw(review);
    const updated = await this.repo.requestCorrection(reviewId, comment);

    // For ADHOC, we keep the correction state clear
    if (review?.type === "ADHOC") {
      await this.repo.updateStatus(reviewId, "CORRECTION_REQUIRED");
    }

    const supervisor = await this.repo.findEmployeeMinimal(
      updated.supervisorId,
    );

    if (supervisor?.email) {
      const user = await this.repo.findUserByEmailMinimal(supervisor.email);
      if (user?.id) {
        const typeLabel = (updated.type || "PERFORMANCE").replace(/_/g, " ");
        await this.appNotificationService.notifyUserById(user.id, {
          title: `${typeLabel} Review Correction Required`,
          message: `Division Head has requested corrections for your ${typeLabel.toLowerCase()} review: ${comment ?? "No comment provided"}`,
          candidateId: updated.employeeId,
          event: "PERFORMANCE_REVIEW_CORRECTION_REQUIRED",
          redirectUrl: `/employee/supervisor/reviews`,
        });
      }
    }

    return updated;
  }

  async resubmitReview(
    reviewId: string,
    data: {
      rating: number;
      remarks: string;
      evaluation?: any;
      reviewPeriod?: string;
      type?: string;
    },
  ) {
    const review = await this.repo.findById(reviewId);
    if (!review) throw new ErrorHandler("Review not found", 404);
    this.assertNotPendingCancelWithdraw(review);

    // 🔒 PIP BLOCK: Prevent recommending increments and promotions if in ACTIVE/EXTENDED PIP
    const activePip = await this.pipRepo.findActivePIPByEmployeeId(
      review.employeeId,
    );
    if (
      activePip &&
      (data.evaluation?.outcome?.promotionRecommended ||
        data.evaluation?.outcome?.salaryAdjustmentRecommended)
    ) {
      throw new ErrorHandler(
        "This employee is currently on an active Performance Improvement Plan (PIP). Promotions and salary increments cannot be recommended until the PIP is successfully closed.",
       400);
    }

    const { evaluation, ...rest } = data;

    let finalRemarks = rest.remarks;

    if (evaluation) {
      const lines: string[] = [];
      lines.push("EMPLOYEE PERFORMANCE EVALUATION (RESUBMITTED)");
      if (evaluation.meta.evaluationDate) {
        lines.push(`Date of Evaluation: ${evaluation.meta.evaluationDate}`);
      }
      lines.push(`Period of Evaluation: ${evaluation.meta.periodLabel}`);
      if (evaluation.meta.periodOtherText) {
        lines.push(`Period (Other): ${evaluation.meta.periodOtherText}`);
      }
      lines.push("");
      lines.push("Criteria Ratings (1–5):");
      lines.push(`1. Attendance: ${evaluation.criteria.attendance}`);
      lines.push(`2. Punctuality: ${evaluation.criteria.punctuality}`);
      lines.push(
        `3. Knowledge of work & performance: ${evaluation.criteria.knowledgeOfWork}`,
      );
      lines.push(
        `4. Accepting Responsibilities: ${evaluation.criteria.acceptingResponsibilities}`,
      );
      lines.push(`5. Teamwork: ${evaluation.criteria.teamwork}`);
      lines.push(
        `6. Willingness to improve: ${evaluation.criteria.willingnessToImprove}`,
      );
      lines.push(
        `7. Adherence to company rules: ${evaluation.criteria.adherenceToRules}`,
      );
      lines.push(
        `8. Contribution to Company Progress: ${evaluation.criteria.contributionToCompanyProgress}`,
      );
      lines.push("");
      if (evaluation.meta.feedback) {
        lines.push(`Feedback: ${evaluation.meta.feedback}`);
      }
      const richText = lines.join("\n");
      finalRemarks = finalRemarks ? `${finalRemarks}\n\n${richText}` : richText;
    }

    const updated = await this.repo.resubmit(reviewId, {
      ...rest,
      remarks: finalRemarks,
      evaluationData: evaluation ?? undefined,
      isPromotionRecommended:
        evaluation?.outcome?.promotionRecommended ?? false,
      isSalaryAdjustmentRecommended:
        evaluation?.outcome?.salaryAdjustmentRecommended ?? false,
      salaryIncrementAmount: evaluation?.outcome?.salaryIncrementAmount ?? null,
      recommendedDesignationId:
        evaluation?.outcome?.recommendedDesignationId || undefined,
      effectiveDate: evaluation?.outcome?.effectiveDate
        ? new Date(evaluation.outcome.effectiveDate)
        : undefined,
    });

    // For ADHOC, if it was resubmitted after correction, move to FINAL_SIGN_OFF
    if (updated.type === "ADHOC") {
      await this.repo.updateStatus(
        updated.id,
        "PENDING_EMPLOYEE_FINAL_SIGN_OFF",
      );
    }

    const employee = await this.repo.findEmployeeMinimal(updated.employeeId);

    if (employee?.email) {
      const user = await this.repo.findUserByEmailMinimal(employee.email);
      if (user?.id) {
        const typeLabel = (updated.type || "PERFORMANCE").replace(/_/g, " ");
        await this.appNotificationService.notifyUserById(user.id, {
          title: `${typeLabel} Review Updated`,
          message: `Your supervisor has updated your ${typeLabel.toLowerCase()} review. Please acknowledge it again.`,
          candidateId: updated.employeeId,
          event: "PERFORMANCE_REVIEW_UPDATED",
          redirectUrl: `/employee/performance`,
        });
      }
    }

    return updated;
  }

  /**
   * Final sign-off by employee for Adhoc reviews after correction
   */
  async finalEmployeeSignOff(reviewId: string, comment?: string) {
    const review = await this.repo.findById(reviewId);
    if (!review || review.type !== "ADHOC") {
      throw new ErrorHandler("Final sign-off is only applicable for Adhoc reviews.", 400);
    }

    if (review.status !== "PENDING_EMPLOYEE_FINAL_SIGN_OFF") {
      throw new ErrorHandler("Review is not in a state for final sign-off.", 400);
    }
    this.assertNotPendingCancelWithdraw(review);

    const updated = await this.repo.acknowledge(reviewId, comment, true); // Assuming 1-to-1 discussion happened
    await this.repo.updateStatus(updated.id, "PENDING_DIVISION_FINAL_APPROVAL");

    const empData = await this.repo.findEmployeeMinimal(updated.employeeId);
    await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
      title: "Adhoc Review Final Sign-off",
      message: `${empData?.fullName || "An employee"} has provided final sign-off on an adhoc review. Pending your final approval.`,
      candidateId: updated.employeeId,
      event: "PERFORMANCE_REVIEW_FINAL_SIGNOFF",
      redirectUrl: `/division-head/reviews/${updated.id}`,
      divisionCode: (empData as any)?.divisionCode,
    });

    return updated;
  }

  /**
   * Final approval by Division Head for Adhoc reviews
   */
  async finalDivisionApproval(reviewId: string, comment?: string) {
    const review = await this.repo.findById(reviewId);
    if (!review || review.type !== "ADHOC") {
      throw new ErrorHandler("Final approval is only applicable for Adhoc reviews.", 400);
    }

    if (review.status !== "PENDING_DIVISION_FINAL_APPROVAL") {
      throw new ErrorHandler("Review is not in a state for final approval.", 400);
    }

    const updated = await this.divisionApproveReview(reviewId, comment);
    return updated;
  }

  async getApprovedReviews(opts?: {
    page?: number;
    limit?: number;
    search?: string;
    rating?: number;
    reviewPeriod?: string;
    userId?: string;
    role?: string;
  }) {
    if (
      opts &&
      (opts.page != null ||
        opts.limit != null ||
        opts.search ||
        opts.rating != null ||
        opts.reviewPeriod ||
        opts.userId ||
        opts.role)
    ) {
      return this.repo.getApprovedPaginated({
        page: opts.page ?? 1,
        limit: opts.limit ?? 10,
        search: opts.search,
        rating: opts.rating,
        reviewPeriod: opts.reviewPeriod,
        userId: opts.userId,
        role: opts.role,
      });
    }
    const data = await this.repo.getApproved(opts?.userId, opts?.role);
    return { data, pagination: null };
  }

  async getEmployeePerformanceStats(user: any) {
    const employee = await this.repo.findEmployeeByCriteria({
      OR: [{ employeeId: user.id }, { email: user.email }],
    });

    if (!employee)
      return {
        pendingReviews: 0,
        pendingConfirmations: 0,
        pendingPips: 0,
        totalPending: 0,
        pendingResignations: 0,
      };

    const employeeId = employee.id;
    const subordinateIds = await this.repo.findSubordinateIds(user.id);

    return this.repo.getEmployeeStats(employeeId, user.id, subordinateIds);
  }

  async getMyAllowances(employeeId: string) {
    return this.repo.getMyAllowances(employeeId);
  }

  async getPerformanceHistory(user: any) {
    const employee = await this.repo.findEmployeeByCriteria({
      OR: [{ employeeId: user.id }, { email: user.email }],
    });

    if (!employee)
      return { reviews: [], confirmations: [], pips: [], adhocReviews: [] };

    return this.repo.getPerformanceHistory(employee.id);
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
    if (!review) throw new ErrorHandler("Performance review not found", 404);

    const terminalStatuses = ["APPROVED_BY_DIVISION", "REJECTED", "CANCELLED"];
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

    if (actedBy.role === Role.DIVISION_HEAD || actedBy.role === Role.HRBP || actedBy.role === Role.HRBP_HEAD) {
      const lobCodes = await this.repo.getAccessibleSubdivisions(actedBy.userId, actedBy.role);
      if (!lobCodes || !lobCodes.includes(review.employee.subdivisionCode ?? "")) {
        throw new ErrorHandler("You are not authorized to act on this review", 403);
      }
    }

    const cancelType = type === "WITHDRAW" ? CancelWithdrawType.WITHDRAW : CancelWithdrawType.CANCEL;
    const actionLabel = cancelType === CancelWithdrawType.WITHDRAW ? "withdraw" : "cancel";

    // Division Head is also the approver for this workflow — nothing to route to.
    if (actedBy.role === Role.DIVISION_HEAD) {
      const updated = await this.repo.updateStatus(id, "CANCELLED" as any, {
        cancelWithdrawType: cancelType,
        cancelWithdrawReason: reason.trim(),
        cancelWithdrawRequestedById: actedBy.userId,
        cancelWithdrawRequestedAt: new Date(),
        cancelWithdrawDecisionById: actedBy.userId,
        cancelWithdrawDecisionAt: new Date(),
        cancelWithdrawDecisionComment: "Auto-approved (raised by Division Head)",
      });

      await this.appNotificationService.notifyEmployee(review.supervisorId, {
        title: `Performance Review ${actionLabel}led`,
        message: `${review.employee.fullName}'s performance review has been ${actionLabel}led by the Division Head.`,
        event: "PERFORMANCE_REVIEW_CANCELLED",
        redirectUrl: `/employee/supervisor/reviews`,
      }).catch(() => {});
      await this.appNotificationService.notifyEmployee(review.employeeId, {
        title: `Performance Review ${actionLabel}led`,
        message: `The performance review involving you has been ${actionLabel}led by the Division Head.`,
        event: "PERFORMANCE_REVIEW_CANCELLED",
        redirectUrl: `/employee/performance`,
      }).catch(() => {});

      return updated;
    }

    const updated = await this.repo.updateStatus(id, review.status as any, {
      cancelWithdrawType: cancelType,
      cancelWithdrawStatus: CancelWithdrawStatus.PENDING_APPROVAL,
      cancelWithdrawReason: reason.trim(),
      cancelWithdrawRequestedById: actedBy.userId,
      cancelWithdrawRequestedAt: new Date(),
    });

    await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
      title: `Performance Review — ${actionLabel === "withdraw" ? "Withdrawal" : "Cancellation"} Approval Required`,
      message: `A request to ${actionLabel} ${review.employee.fullName}'s performance review needs your approval.`,
      candidateId: review.id,
      candidateName: review.employee.fullName,
      event: "PERFORMANCE_REVIEW_CANCEL_WITHDRAW_REQUESTED",
      redirectUrl: `/division-head/reviews`,
    }).catch(() => {});

    return updated;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // DIVISION HEAD: Get pending + decided cancel/withdraw requests in one paginated list,
  // scoped to the acting Division Head's own subdivisions.
  // ─────────────────────────────────────────────────────────────────────────────
  async getCancelWithdrawals(
    actedBy: { userId: string; role: Role },
    params: { page?: number; limit?: number; search?: string },
  ) {
    const lobCodes = await this.repo.getAccessibleSubdivisions(actedBy.userId, actedBy.role);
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
    if (!review) throw new ErrorHandler("Performance review not found", 404);

    if (actedBy.role === Role.DIVISION_HEAD) {
      const lobCodes = await this.repo.getAccessibleSubdivisions(actedBy.userId, actedBy.role);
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
      (decision === "APPROVE" ? "CANCELLED" : review.status) as any,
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
          ? "/division-head/reviews"
          : requester.email === review.employee.email
            ? "/employee/performance"
            : "/employee/supervisor/reviews";

      await this.appNotificationService.notifyUserById(requester.id, {
        title: decision === "APPROVE" ? `Performance Review ${actionLabel} approved` : `Performance Review ${actionLabel} request rejected`,
        message:
          decision === "APPROVE"
            ? `Your request to ${isWithdraw ? "withdraw" : "cancel"} ${review.employee.fullName}'s performance review has been approved.`
            : `Your request to ${isWithdraw ? "withdraw" : "cancel"} ${review.employee.fullName}'s performance review has been rejected.`,
        event: decision === "APPROVE" ? "PERFORMANCE_REVIEW_CANCEL_WITHDRAW_APPROVED" : "PERFORMANCE_REVIEW_CANCEL_WITHDRAW_REJECTED",
        redirectUrl: requesterRedirectUrl,
      }).catch(() => {});
    }

    if (decision === "APPROVE") {
      await this.appNotificationService.notifyEmployee(review.employeeId, {
        title: `Performance Review ${actionLabel}`,
        message: `The performance review involving you has been ${isWithdraw ? "withdrawn" : "cancelled"}.`,
        event: "PERFORMANCE_REVIEW_CANCELLED",
        redirectUrl: `/employee/performance`,
      }).catch(() => {});
    }

    return updated;
  }
}
