import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { VisaApprovalService } from "../services/visaReviewer.service";
import { DivisionDashboardStatsService } from "../../onboarding/services/divisionDashboardStats.service";
import type { DivisionDashboardStatsQueryInput } from "../../onboarding/validators/divisionDashboardStats.schema";
import { ApprovalAction } from "../../../../prisma/generated/prisma/enums";
import { Role } from "../../../config/roles";
import { CandidateService } from "../../onboarding/services/candidate.service";

export class VisaReviewerController extends BaseController {
  private service = new VisaApprovalService();
  private dashboardStatsService = new DivisionDashboardStatsService();
  private candidateService = new CandidateService();

  /** GET Visa Reviewer dashboard stats: day / month / year counts */
  getDashboardStats = async (req: Request, _res: Response) => {
    const data = await this.dashboardStatsService.getVisaReviewerDashboardStats(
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
      this.service.getReview(candidateId),
      this.candidateService.getCandidateById(candidateId, user),
    ]);

    return { ...candidate, onboardingTimeline };
  };

  getDashboardSummary = async (req: Request, _res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const summary = await this.service.getDashboardSummary(userId, role);
    return {
      success: true,
      data: summary,
    };
  };

  /** Clicked a Visa Reviewer stat card: the candidates behind it (shared by
   *  the list and its Excel export). Other roles get none. */
  private getStatsCardIds = async (req: Request) => {
    const { role } = (req as UserRequest).user;
    const statsCard = req.query.statsCard as string | undefined;
    const statsDate = req.query.statsDate as string | undefined;
    if (role !== Role.VISA_REVIEWER || !statsCard || !statsDate) return undefined;
    return new DivisionDashboardStatsService().getVisaReviewerCardIds(
      statsCard,
      statsDate,
    );
  };

  getAllCandidates = async (req: Request, res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const status = req.query.status as ApprovalAction | undefined;
    const page = Math.max(1, parseInt(String(req.query.page || "1"), 10));
    const limit = Math.min(
      100,
      Math.max(1, parseInt(String(req.query.limit || "10"), 10))
    );
    const search = (req.query.search as string)?.trim() || "";
    const entryType = (req.query.entryType as string)?.trim() || "";
    const divisionCode = (req.query.divisionCode as string)?.trim() || "";
    const subdivisionCode = (req.query.subdivisionCode as string)?.trim() || "";
    const nationality = (req.query.nationality as string)?.trim() || undefined;
    const employmentType = (req.query.employmentType as string)?.trim() || undefined;
    const pendingPoliceClearance = req.query.pendingPoliceClearance === "true";
    const stageFilter = (req.query.stageFilter as string)?.trim() || undefined;

    // Day / month filter — validated ISO date strings from the client.
    const parseDateParam = (value: unknown): Date | undefined => {
      if (!value) return undefined;
      const date = new Date(String(value));
      return Number.isNaN(date.getTime()) ? undefined : date;
    };
    const createdFrom = parseDateParam(req.query.createdFrom);
    const createdTo = parseDateParam(req.query.createdTo);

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

    // Clicked a stat card: only the candidates behind it.
    const onlyIds = await this.getStatsCardIds(req);

    const result = await this.service.getAllCandidateForOnboarding({
      onlyIds,
      userId,
      role,
      status,
      page,
      limit,
      search,
      entryType,
      divisionCode,
      subdivisionCode,
      nationality,
      employmentType,
      pendingPoliceClearance,
      createdFrom,
      createdTo,
      stageFilter,
    });

    return {
      success: true,
      data: result.data,
      pagination: result.pagination,
    };
  };

  exportCandidatesExcel = async (req: Request, res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const status = req.query.status as ApprovalAction | undefined;
    const search = (req.query.search as string)?.trim() || undefined;
    const entryType = (req.query.entryType as string)?.trim() || undefined;
    const divisionCode = (req.query.divisionCode as string)?.trim() || undefined;
    const subdivisionCode = (req.query.subdivisionCode as string)?.trim() || undefined;
    const nationality = (req.query.nationality as string)?.trim() || undefined;
    const employmentType = (req.query.employmentType as string)?.trim() || undefined;
    const pendingPoliceClearance = req.query.pendingPoliceClearance === "true";
    const stageFilter = (req.query.stageFilter as string)?.trim() || undefined;

    const parseDateParam = (value: unknown): Date | undefined => {
      if (!value) return undefined;
      const date = new Date(String(value));
      return Number.isNaN(date.getTime()) ? undefined : date;
    };
    const createdFrom = parseDateParam(req.query.createdFrom);
    const createdTo = parseDateParam(req.query.createdTo);

    // Export follows a clicked stat card, like the list.
    const onlyIds = await this.getStatsCardIds(req);

    const buffer = await this.service.exportCandidatesExcel({
      onlyIds,
      userId,
      role,
      status,
      search,
      entryType,
      divisionCode,
      subdivisionCode,
      nationality,
      employmentType,
      pendingPoliceClearance,
      createdFrom,
      createdTo,
      stageFilter,
    });

    const date = new Date().toISOString().slice(0, 10);
    const statusLabel = status ? `-${status.toLowerCase()}` : "";
    const filename = `visa-reviewer-applications${statusLabel}-${date}.xlsx`;

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(buffer);
  };

  approve = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    const approvedBy = (req as UserRequest).user; // if you use auth middleware

    if (!approvedBy) throw new ErrorHandler("User not found", 400);

    const result = await this.service.approve(candidateId, approvedBy, comment);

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

    const result = await this.service.requestCorrection(
      candidateId,
      rejectedBy,
      comment
    );

    return {
      success: true,
      message: "Candidate rejected by visa reviewer",
      data: result,
    };
  };
}
