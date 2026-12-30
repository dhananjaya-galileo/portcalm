import { Request, Response } from "express";
import { UserRequest } from "../../../types/express";
import { PerformanceService } from "../services/performance.service";
import { prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { Role } from "../../../config/roles";

export class PerformanceController {
  private service = new PerformanceService();

  createReview = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const { employeeId, rating, remarks, reviewPeriod, evaluation, type } = req.body;

    const supervisorEmployee = await prisma.employee.findFirst({
      where: {
        OR: [{ employeeId: user.id }, { email: user.email }],
        isDeleted: false,
      },
    });

    if (!supervisorEmployee) {
      throw new ErrorHandler("User is not associated with any employee record", 400);
    }

    const data = await this.service.createReview({
      supervisorId: supervisorEmployee.id,
      employeeId: employeeId,
      rating,
      remarks,
      reviewPeriod,
      evaluation,
      type,
    });

    return {
      success: true,
      message: "Performance review created successfully",
      data,
    };
  };

  getMyReviews = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;

    const employee = await prisma.employee.findFirst({
      where: {
        OR: [{ employeeId: user.id }, { email: user.email }],
        isDeleted: false,
      },
    });

    if (!employee) {
      throw new ErrorHandler("User is not associated with any employee record", 400);
    }

    const data = await this.service.getMyReviews(employee.id);

    return {
      success: true,
      message: "Reviews fetched successfully",
      data,
    };
  };

  divisionApprove = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { comment } = req.body;

    const data = await this.service.divisionApproveReview(id, comment);

    return {
      success: true,
      message: "Review approved by Division Head",
      data,
    };
  };

  acknowledge = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { comment, isOneOnOneDiscussion } = req.body;

    const data = await this.service.acknowledgeReview(id, comment, isOneOnOneDiscussion);

    return {
      success: true,
      message: "Review acknowledged successfully",
      data,
    };
  };

  requestCorrection = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { comment } = req.body;

    const data = await this.service.requestReviewCorrection(id, comment);

    return {
      success: true,
      message: "Review correction requested",
      data,
    };
  };

  resubmit = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { rating, remarks, evaluation, reviewPeriod, type } = req.body;

    const data = await this.service.resubmitReview(id, {
      rating,
      remarks,
      evaluation,
      reviewPeriod,
      type,
    });

    return {
      success: true,
      message: "Review resubmitted successfully",
      data,
    };
  };

  finalSignOff = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { comment } = req.body;

    const data = await this.service.finalEmployeeSignOff(id, comment);

    return {
      success: true,
      message: "Final sign-off completed successfully",
      data,
    };
  };

  finalDivisionApproval = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { comment } = req.body;

    const data = await this.service.finalDivisionApproval(id, comment);

    return {
      success: true,
      message: "Review approved by Division Head (Final)",
      data,
    };
  };

  getApproved = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const page = req.query.page ? Number(req.query.page) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const search = (req.query.search as string) || undefined;
    const rating = req.query.rating ? Number(req.query.rating) : undefined;
    const reviewPeriod = (req.query.reviewPeriod as string) || undefined;

    const result = await this.service.getApprovedReviews({
      page,
      limit,
      search,
      rating,
      reviewPeriod,
      userId: user?.id,
      role: user?.role,
    });

    return {
      success: true,
      message: "Approved reviews fetched successfully",
      data: result.data,
      ...(result.pagination && { pagination: result.pagination }),
    };
  };



  getById = async (req: Request, _res: Response) => {
    const id = req.params.id;
    const user = (req as UserRequest).user;
    const review = await this.service.getReviewById(id, { id: user.id, role: user.role, email: user.email });
    if (!review) throw new ErrorHandler("Review not found", 404);
    return {
      success: true,
      data: review,
    };
  };

  getEmployeePerformanceStats = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const stats = await this.service.getEmployeePerformanceStats(user);

    return {
      success: true,
      data: stats,
    };
  };

  getPendingAcknowledgements = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const data = await this.service.getPendingAcknowledgements(user);

    return {
      success: true,
      message: "Pending reviews fetched successfully",
      data,
    };
  };

  getMyAllowances = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;

    const employee = await prisma.employee.findFirst({
      where: {
        OR: [{ employeeId: user.id }, { email: user.email }],
        isDeleted: false,
      },
      select: { id: true },
    });

    if (!employee) {
      return {
        success: true,
        data: { activeAllowances: [], allowanceLetters: [] },
      };
    }

    const data = await this.service.getMyAllowances(employee.id);

    return {
      success: true,
      message: "Allowances fetched successfully",
      data,
    };
  };

  getPerformanceHistory = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const data = await this.service.getPerformanceHistory(user);

    return {
      success: true,
      message: "Performance history fetched successfully",
      data,
    };
  };

  // ── CANCEL / WITHDRAW ───────────────────────────────────────────────────────

  /** POST /performances/:id/cancel-or-withdraw — Supervisor/Employee requests it, Division Head/HR Ops/HR Manager can act on behalf */
  cancelOrWithdraw = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { reason, type } = req.body;
    const user = (req as UserRequest).user;

    let employeeId: string | undefined;
    if (user.role === Role.EMPLOYEE) {
      const employee = await prisma.employee.findFirst({
        where: { OR: [{ employeeId: user.id }, { email: user.email }], isDeleted: false },
        select: { id: true },
      });
      if (!employee) {
        throw new ErrorHandler("User is not associated with any employee record", 400);
      }
      employeeId = employee.id;
    }

    const data = await this.service.requestCancelOrWithdraw(
      id,
      { userId: user.id, employeeId, role: user.role as Role },
      reason,
      type,
    );
    return { success: true, message: "Cancel/withdraw request submitted", data };
  };

  /** GET /performances/cancel-withdrawals — Division Head sees pending + decided cancel/withdraw requests, paginated */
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

  /** PATCH /performances/:id/cancel-withdraw/approve — Division Head approves a pending cancel/withdraw request */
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

  /** PATCH /performances/:id/cancel-withdraw/reject — Division Head rejects a pending cancel/withdraw request */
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
}
