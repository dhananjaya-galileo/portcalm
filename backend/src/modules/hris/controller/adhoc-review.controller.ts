import { Request, Response } from "express";
import { UserRequest } from "../../../types/express";
import { AdhocReviewService } from "../services/adhoc-review.service";
import { prisma } from "../../../lib/prisma";
import { Role } from "../../../config/roles";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

export class AdhocReviewController {
  private service = new AdhocReviewService();

  /** Resolve the Employee record for the logged-in user */
  private async resolveEmployee(req: Request) {
    const user = (req as UserRequest).user;
    const emp = await prisma.employee.findFirst({
      where: { OR: [{ employeeId: user.id }, { email: user.email }], isDeleted: false },
      select: { id: true },
    });
    if (!emp) throw new ErrorHandler("No employee record found for this user", 404);
    return emp;
  }

  // ── SUPERVISOR ────────────────────────────────────────────────────────────

  /** POST /hris/adhoc-reviews — Supervisor initiates a new review */
  create = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const emp = await this.resolveEmployee(req);
    const {
      employeeId,
      rating,
      remarks,
      evaluationData,
      reviewPeriod,
      isPromotionRecommended,
      isSalaryAdjustmentRecommended,
      salaryIncrementAmount,
      recommendedDesignationId,
      effectiveDate,
    } = req.body;

    const data = await this.service.createReview({
      supervisorId: emp.id,
      supervisorUserId: user.id,
      employeeId,
      rating: Number(rating),
      remarks,
      evaluationData,
      reviewPeriod,
      isPromotionRecommended,
      isSalaryAdjustmentRecommended,
      salaryIncrementAmount: salaryIncrementAmount ? Number(salaryIncrementAmount) : undefined,
      recommendedDesignationId,
      effectiveDate: effectiveDate ? new Date(effectiveDate) : undefined,
    });

    return { success: true, message: "Adhoc review created", data };
  };

  /** GET /hris/adhoc-reviews/my-reviews — Supervisor sees their own reviews, filtered by status group and paginated server-side */
  getMySupervisorReviews = async (req: Request, _res: Response) => {
    const emp = await this.resolveEmployee(req);
    const statusGroup = (req.query.status as string | undefined)?.toUpperCase() as
      | "IN_PROGRESS"
      | "APPROVED"
      | "CANCELLED"
      | "ALL"
      | undefined;
    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 10;
    const search = (req.query.search as string) || undefined;

    const { data, pagination } = await this.service.getMyReviewsPaginated(emp.id, {
      statusGroup,
      page,
      limit,
      search,
    });
    return { success: true, data, pagination };
  };

  /** PATCH /hris/adhoc-reviews/:id/resubmit — Supervisor resubmits after correction */
  resubmit = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const data = await this.service.resubmit(id, req.body);
    return { success: true, message: "Review resubmitted", data };
  };

  // ── EMPLOYEE ──────────────────────────────────────────────────────────────

  /** GET /hris/adhoc-reviews/pending-for-me — Employee sees their pending reviews */
  getPendingForEmployee = async (req: Request, _res: Response) => {
    const emp = await this.resolveEmployee(req);
    const data = await this.service.getMyPendingReviews(emp.id);
    return { success: true, data };
  };

  /** POST /hris/adhoc-reviews/:id/acknowledge — Employee initial acknowledgement */
  acknowledge = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { comment, isOneOnOneDiscussion } = req.body;
    const data = await this.service.employeeAcknowledge(id, comment, isOneOnOneDiscussion);
    return { success: true, message: "Review acknowledged", data };
  };

  /** PATCH /hris/adhoc-reviews/:id/final-sign-off — Employee final sign-off */
  finalSignOff = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { comment } = req.body;
    const data = await this.service.employeeFinalSignOff(id, comment);
    return { success: true, message: "Final sign-off completed", data };
  };

  // ── DIVISION HEAD ─────────────────────────────────────────────────────────

  /** GET /hris/adhoc-reviews/pending-approvals — Division Head sees queue */
  getPendingApprovals = async (_req: Request, _res: Response) => {
    const data = await this.service.getPendingForDivisionHead();
    return { success: true, data };
  };

  /** GET /hris/adhoc-reviews/approved-approvals — Division Head sees history */
  getApprovedApprovals = async (_req: Request, _res: Response) => {
    const data = await this.service.getApprovedForDivisionHead();
    return { success: true, data };
  };

  /** PATCH /hris/adhoc-reviews/:id/approve — Division Head approves (first or final) */
  approve = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { comment } = req.body;
    const data = await this.service.divisionApprove(id, comment);
    return { success: true, message: "Adhoc review approved", data };
  };

  /** PATCH /hris/adhoc-reviews/:id/request-correction — Division Head requests correction */
  requestCorrection = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { correctionDetails } = req.body;
    const data = await this.service.requestCorrection(id, correctionDetails);
    return { success: true, message: "Correction requested", data };
  };

  // ── CANCEL / WITHDRAW ───────────────────────────────────────────────────────

  /** POST /hris/adhoc-reviews/:id/cancel-or-withdraw — Supervisor/Employee requests it, Division Head/HR Ops/HR Manager can act on behalf */
  cancelOrWithdraw = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { reason, type } = req.body;
    const user = (req as UserRequest).user;

    const employeeId = user.role === Role.EMPLOYEE ? (await this.resolveEmployee(req)).id : undefined;

    const data = await this.service.requestCancelOrWithdraw(
      id,
      { userId: user.id, employeeId, role: user.role as Role },
      reason,
      type,
    );
    return { success: true, message: "Cancel/withdraw request submitted", data };
  };

  /** GET /hris/adhoc-reviews/cancel-withdrawals — Division Head sees pending + decided cancel/withdraw requests, paginated */
  getCancelWithdrawals = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const { page, limit, search } = req.query;

    const result = await this.service.getCancelWithdrawals(
      { userId: user.id, role: user.role as Role },
      {
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        search: search as string,
      },
    );

    return {
      success: true,
      data: result.data,
      pagination: { page: result.page, limit: result.limit, total: result.total, totalPages: result.totalPages },
      pendingCount: result.pendingCount,
    };
  };

  /** PATCH /hris/adhoc-reviews/:id/cancel-withdraw/approve — Division Head approves a pending cancel/withdraw request */
  approveCancelWithdraw = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { comment } = req.body;
    const user = (req as UserRequest).user;

    const data = await this.service.decideCancelWithdraw(
      id,
      { userId: user.id, role: user.role as Role },
      "APPROVE",
      comment,
    );
    return { success: true, message: "Cancel/withdraw request approved", data };
  };

  /** PATCH /hris/adhoc-reviews/:id/cancel-withdraw/reject — Division Head rejects a pending cancel/withdraw request */
  rejectCancelWithdraw = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { comment } = req.body;
    const user = (req as UserRequest).user;

    const data = await this.service.decideCancelWithdraw(
      id,
      { userId: user.id, role: user.role as Role },
      "REJECT",
      comment,
    );
    return { success: true, message: "Cancel/withdraw request rejected", data };
  };

  // ── SHARED ────────────────────────────────────────────────────────────────

  /** GET /hris/adhoc-reviews/:id — Get single review */
  getById = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const review = await this.service.getById(req.params.id, { id: user.id, role: user.role, email: user.email });
    if (!review) throw new ErrorHandler("Adhoc review not found", 404);
    return { success: true, data: review };
  };

  /** GET /hris/adhoc-reviews — HR Ops / Admin: all reviews */
  getAll = async (req: Request, _res: Response) => {
    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 20;
    const search = (req.query.search as string) || undefined;
    const result = await this.service.getAll({ page, limit, search });
    return { success: true, ...result };
  };
}
