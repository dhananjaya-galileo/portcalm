import { BaseService } from "../../../core/BaseService";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { Role } from "../../../config/roles";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { logAudit } from "../../audit/hooks/manualAuditHook";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { HrOpsAllowanceRepository } from "../repositories/hrOpsAllowance.repository";
import { AppNotificationService } from "./onboarding.notification.service";

export class HrOpsAllowanceService extends BaseService {
  private repository = new HrOpsAllowanceRepository();
  private employeeRepository = new EmployeeMasterDataRepository();
  private divisionsRepository = new DivisionsRepository();
  private notificationService = new AppNotificationService();

  /** Map of candidateId -> open rejection, for the HR Ops pending list. */
  async getOpenRejectionsByCandidate(candidateIds: string[]) {
    if (!candidateIds.length) return new Map<string, Awaited<ReturnType<HrOpsAllowanceRepository["findOpenRejection"]>>>();
    const rows = await this.repository.findOpenRejections(candidateIds);
    const map = new Map<string, (typeof rows)[number]>();
    for (const r of rows) if (!map.has(r.candidateId)) map.set(r.candidateId, r);
    return map;
  }

  /** confirm-allowance-review must not run while a rejection is open. */
  async assertNoOpenRejection(candidateId: string) {
    const open = await this.repository.findOpenRejection(candidateId);
    if (open) {
      throw new ErrorHandler(
        "This allowance review was rejected and is waiting for the Division ER / Head to resubmit.",
        409,
      );
    }
  }

  async rejectAllowanceReview(candidateId: string, actor: { id: string; role: string }, reason: string) {
    const candidate = await this.repository.findCandidateForReview(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);
    if (!candidate.allowances.length) {
      throw new ErrorHandler("No allowance details were submitted for this candidate", 400);
    }

    // Once the letter exists the review is done: nothing left to reject.
    if (candidate.employees) {
      const existingDoc = await this.employeeRepository.findDocumentByDocTypeAndEmployeeId(
        DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT,
        candidate.employees.id,
      );
      if (existingDoc) {
        throw new ErrorHandler("The allowance letter was already generated, so it can no longer be rejected", 409);
      }
    }

    if (await this.repository.findOpenRejection(candidateId)) {
      throw new ErrorHandler("This allowance review is already rejected", 409);
    }

    const rejection = await this.repository.createRejection({
      candidateId,
      reason,
      rejectedBy: actor.id,
      rejectedByRole: actor.role,
    });

    await logAudit({
      action: "REJECT",
      entity: "OnboardingAllowanceRejection",
      entityId: rejection.id,
      after: { candidateId, reason },
    });

    this.notifyDivision(candidate, {
      title: "Allowance Review Rejected",
      message: `The allowance review for ${candidate.fullName} was rejected by HR Ops. Reason: ${reason}`,
      event: "ONBOARDING_ALLOWANCE_REJECTED",
    });

    return rejection;
  }

  /** Division ER / Head: allowances corrected, send the review back to HR Ops. */
  async resubmitAllowanceReview(candidateId: string, actor: { id: string; role: string }) {
    const candidate = await this.repository.findCandidateForReview(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);
    await this.assertInScope(candidate, actor);

    const closed = await this.repository.closeOpenRejections(candidateId, actor.id);
    if (!closed) throw new ErrorHandler("There is no open rejection for this candidate", 409);

    await logAudit({
      action: "RESUBMIT",
      entity: "OnboardingAllowanceRejection",
      entityId: candidateId,
      after: { candidateId },
    });

    this.notificationService
      .notifyRole(Role.HR_OPS, {
        title: "Allowance Review Resubmitted",
        message: `The allowance review for ${candidate.fullName} was resubmitted for your confirmation.`,
        candidateId: candidate.id,
        event: "ONBOARDING_ALLOWANCE_RESUBMITTED",
        redirectUrl: "/hr-ops/onboarding-allowance-review",
      })
      .catch(() => { });

    return { candidateId, resubmitted: true };
  }

  /** Open rejections of candidates in the Division ER / Head's scope. */
  async getOpenRejectionsForScope(actor: { id: string; role: string }) {
    const rejections = await this.repository.findOpenRejections();
    if (!rejections.length) return [];
    const scope =
      actor.role === Role.SUPER_ADMIN
        ? { productCodes: null, lobCodes: null }
        : await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(actor.id);
    const candidates = await this.repository.findCandidatesInScope(
      rejections.map((r) => r.candidateId),
      scope.productCodes,
      scope.lobCodes,
    );
    const byId = new Map(candidates.map((c) => [c.id, c]));
    return rejections
      .filter((r) => byId.has(r.candidateId))
      .map((r) => ({
        id: r.id,
        candidateId: r.candidateId,
        candidateName: byId.get(r.candidateId)!.fullName,
        reason: r.reason,
        rejectedByRole: r.rejectedByRole,
        rejectedAt: r.rejectedAt,
      }));
  }

  private async assertInScope(
    candidate: { divisionCode: string; subdivisionCode: string | null },
    actor: { id: string; role: string },
  ) {
    if (actor.role === Role.SUPER_ADMIN) return;
    const { productCodes, lobCodes } =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(actor.id);
    const divisionOk = productCodes.includes(candidate.divisionCode);
    const lobOk = !candidate.subdivisionCode || lobCodes.includes(candidate.subdivisionCode);
    if (!divisionOk || !lobOk) throw new ErrorHandler("This candidate is outside your division scope", 403);
  }

  private notifyDivision(
    candidate: { id: string; divisionCode: string; subdivisionCode: string | null },
    payload: { title: string; message: string; event: string },
  ) {
    for (const role of [Role.DIVISION_ER, Role.DIVISION_HEAD]) {
      this.notificationService
        .notifyRole(role, {
          ...payload,
          candidateId: candidate.id,
          divisionCode: candidate.divisionCode,
          subdivisionCode: candidate.subdivisionCode ?? undefined,
          redirectUrl: role === Role.DIVISION_HEAD ? "/division-head/allowance-rejections" : "/division-er/allowance-rejections",
        })
        .catch(() => { });
    }
  }
}
