import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { ApprovalAction } from "../../../../prisma/generated/prisma/enums";
import { VisaApproverService } from "../services/visaApprover.service";
import { DivisionDashboardStatsService } from "../../onboarding/services/divisionDashboardStats.service";
import type { DivisionDashboardStatsQueryInput } from "../../onboarding/validators/divisionDashboardStats.schema";
import { Role } from "../../../config/roles";
import { CandidateService } from "../../onboarding/services/candidate.service";

export class VisaApproverController extends BaseController {
  private visaApproverService = new VisaApproverService();
  private dashboardStatsService = new DivisionDashboardStatsService();
  private candidateService = new CandidateService();

  /** GET Visa Approver dashboard stats: day / month / year counts */
  getDashboardStats = async (req: Request, _res: Response) => {
    const data = await this.dashboardStatsService.getVisaApproverDashboardStats(
      req.query as DivisionDashboardStatsQueryInput,
    );
    return { success: true, data };
  };

  getCandidate = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const user = (req as UserRequest).user;

    // The Onboarding Timeline tab (stage stepper) is built once in
    // candidateService.getCandidateById — reuse it here instead of
    // duplicating its batch/document gathering in this review endpoint.
    const [candidate, { onboardingTimeline }] = await Promise.all([
      this.visaApproverService.getReview(candidateId),
      this.candidateService.getCandidateById(candidateId, user),
    ]);

    return { ...candidate, onboardingTimeline };
  };

  getAllCandidates = async (req: Request, _res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;

    const status = req.query.status as ApprovalAction | undefined;
    if (
      status &&
      ![
        ApprovalAction.PENDING,
        ApprovalAction.APPROVED,
        ApprovalAction.REJECTED,
        ApprovalAction.RETURNED,
        ApprovalAction.CANCELLED,
        ApprovalAction.RESUBMITTED,
      ].includes(status)
    ) {
      throw new ErrorHandler("Invalid status value", 400);
    }

    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 10));
    const search = (req.query.search as string) || undefined;
    const entryType = (req.query.entryType as string) || undefined;
    const divisionCode =
      (req.query.divisionCode as string)?.trim() || undefined;

    const subdivisionCode =
      (req.query.subdivisionCode as string)?.trim() || undefined;
    const sortBy = (req.query.sortBy as string) || undefined;
    const rawSortOrder = req.query.sortOrder as string;
    const sortOrder: "asc" | "desc" =
      rawSortOrder === "asc" || rawSortOrder === "desc" ? rawSortOrder : "desc";
    const stageFilter = (req.query.stageFilter as string)?.trim() || undefined;

    // Day / month filter — validated ISO date strings from the client.
    const parseDateParam = (value: unknown): Date | undefined => {
      if (!value) return undefined;
      const date = new Date(String(value));
      return Number.isNaN(date.getTime()) ? undefined : date;
    };
    const createdFrom = parseDateParam(req.query.createdFrom);
    const createdTo = parseDateParam(req.query.createdTo);

    // Clicked a Visa Approver stat card: only the candidates behind that card + day.
    const statsCard = req.query.statsCard as string | undefined;
    const statsDate = req.query.statsDate as string | undefined;
    const onlyIds =
      role === Role.VISA_APPROVER && statsCard && statsDate
        ? await new DivisionDashboardStatsService().getVisaApproverCardIds(
          statsCard,
          statsDate,
        )
        : undefined;

    const result = await this.visaApproverService.getAllCandidateForOnboarding(
      userId,
      role,
      { onlyIds, status, page, limit, search, entryType, divisionCode, subdivisionCode, sortBy, sortOrder, createdFrom, createdTo, stageFilter },
    );

    return {
      success: true,
      ...result,
    };
  };

  approve = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    const approvedBy = (req as UserRequest).user; // if you use auth middleware

    if (!approvedBy) throw new ErrorHandler("User not found", 400);

    const result = await this.visaApproverService.approve(candidateId, approvedBy, comment);

    return {
      success: true,
      message: "Candidate approved by visa reviewer",
      data: result,
    };
  };

  requestCorrection = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    const rejectedBy = (req as UserRequest).user; // if you use auth middleware

    if (!rejectedBy) throw new ErrorHandler("User not found", 400);

    const result = await this.visaApproverService.requestCorrection(
      candidateId,
      rejectedBy,
      comment,
    );

    return {
      success: true,
      message: "Candidate rejected by visa reviewer",
      data: result,
    };
  };
}