import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { ApprovalAction } from "../../../../prisma/generated/prisma/enums";
import { PoeaVisaProcessorService } from "../services/poeaVisaProcessor.service";
import { DivisionDashboardStatsService } from "../../onboarding/services/divisionDashboardStats.service";
import type { DivisionDashboardStatsQueryInput } from "../../onboarding/validators/divisionDashboardStats.schema";
import { CandidateService } from "../../onboarding/services/candidate.service";

export class PoeaVisaProcessorController extends BaseController {
  private service = new PoeaVisaProcessorService();
  private dashboardStatsService = new DivisionDashboardStatsService();
  private candidateService = new CandidateService();

  /** GET POEA dashboard stats: day / month / year counts */
  getDashboardStats = async (req: Request, _res: Response) => {
    const data = await this.dashboardStatsService.getPoeaDashboardStats(
      req.query as DivisionDashboardStatsQueryInput,
    );
    return { success: true, data };
  };

  getDashboardSummary = async (req: Request, _res: Response) => {
    const { role } = (req as UserRequest).user;
    const summary = await this.service.getDashboardSummary(role);
    return {
      success: true,
      data: summary,
    };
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

  // controller.ts

getAllCandidates = async (req: Request, _res: Response) => {
  const { id: userId, role, email: _email } = (req as UserRequest).user;
  const status = req.query.status as ApprovalAction | undefined;
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 10;
  const search = req.query.search as string || "";
  const divisionCode = req.query.divisionCode as string || "";
  const subdivisionCode = req.query.subdivisionCode as string || "";
  const sortBy = req.query.sortBy as string || "updatedAt";
  const sortOrder = (req.query.sortOrder as string || "desc") as "asc" | "desc";
  const stageFilter =
  (req.query.stageFilter as string | undefined) || undefined;

  if (
    status &&
    ![
      ApprovalAction.PENDING,
      ApprovalAction.APPROVED,
      ApprovalAction.REJECTED,
      ApprovalAction.RETURNED,
      ApprovalAction.CANCELLED,
      ApprovalAction.RESUBMITTED
    ].includes(status)
  ) {
    throw new ErrorHandler("Invalid status value", 400);
  }

  // Clicked a dashboard stat card: only the candidates behind that card + day.
  const statsCard = req.query.statsCard as string | undefined;
  const statsDate = req.query.statsDate as string | undefined;
  const onlyIds =
    statsCard && statsDate
      ? await this.dashboardStatsService.getPoeaCardCandidateIds(
          statsCard,
          statsDate,
        )
      : undefined;

  const result = await this.service.getAllCandidateForOnboarding(
    userId,
    role,
    status,
    {
      onlyIds,
      page,
      limit,
      search,
      divisionCode,
      subdivisionCode,
      sortBy,
      sortOrder,
      stageFilter
    }
  );

  return {
    success: true,
    data: result.data,
    total: result.total,
    page: result.page,
    limit: result.limit,
    totalPages: result.totalPages,
  };
};

  approve = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    const approvedBy = (req as UserRequest).user; // if you use auth middleware

    if (!approvedBy) throw new ErrorHandler("User not found", 400);

    const result = await this.service.approve(candidateId, approvedBy, comment);

    return {
      success: true,
      message: "Candidate approved by poea visa processor",
      data: result,
    };
  };

  updatePoeaClearanceDate = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { poeaClearanceDate } = req.body;

    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);
    if (!poeaClearanceDate)
      throw new ErrorHandler("POEA clearance issuance date is required", 400);

    const result = await this.service.updatePoeaClearanceDate(
      candidateId,
      new Date(poeaClearanceDate),
    );

    return {
      success: true,
      message: "POEA clearance issuance date updated successfully",
      data: result,
    };
  };

  updateAirmailNumber = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { airmailNumber } = req.body;

    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);
    if (!airmailNumber) throw new ErrorHandler("Airmail number is required", 400);

    const result = await this.service.updateAirmailNumber(candidateId, airmailNumber);

    return {
      success: true,
      message: "Airmail number updated successfully",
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
      comment,
    );

    return {
      success: true,
      message: "Candidate rejected by poea visa processor",
      data: result,
    };
  };
}
