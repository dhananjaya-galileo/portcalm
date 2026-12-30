import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

import { ApprovalAction } from "../../../../prisma/generated/prisma/enums";
import { Role } from "../../../config/roles";
import { emitSidebarStatsUpdate } from "../../../socket/socket";

import { VisaTeamheadService } from "../services/visaTeamHead.service";
import { DivisionDashboardStatsService } from "../../onboarding/services/divisionDashboardStats.service";
import type { DivisionDashboardStatsQueryInput } from "../../onboarding/validators/divisionDashboardStats.schema";
import { LeWorkOrderService } from "../services/leWorkorder.service";
import { HcuWorkOrderService } from "../services/hcuWorkorder.service";
import { PcecService } from "../services/pcec.service";
import { CandidateService } from "../../onboarding/services/candidate.service";

export class VisaTeamHeadController extends BaseController {
  private service = new VisaTeamheadService();
  private leWorkOrderService = new LeWorkOrderService();
  private hcuWorkOrderService = new HcuWorkOrderService();
  private pcecService = new PcecService();
  private candidateService = new CandidateService();

  getCandidate = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;

    const candidate = await this.service.getReview(candidateId);
    console.log(candidateId);

    return candidate;
  };

  /** GET Visa Team Head dashboard stats: day / month / year counts */
  getDashboardStats = async (req: Request, _res: Response) => {
    const data =
      await new DivisionDashboardStatsService().getVisaTeamHeadDashboardStats(
        req.query as DivisionDashboardStatsQueryInput,
      );
    return { success: true, data };
  };

  getDashboardSummary = async (req: Request, res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const summary = await this.service.getDashboardSummary(userId, role);
    return {
      success: true,
      data: summary,
    };
  };

  /** Clicked a Visa Team / Visa Team Head stat card: the records behind it
   *  (shared by the list and its Excel export). Other roles get none. */
  private getStatsCardIds = async (req: Request) => {
    const { role } = (req as UserRequest).user;
    const statsCard = req.query.statsCard as string | undefined;
    const statsDate = req.query.statsDate as string | undefined;
    if (!statsCard || !statsDate) return undefined;
    return new DivisionDashboardStatsService().getVisaRoleCardIds(
      role,
      statsCard,
      statsDate,
    );
  };

  getAllCandidates = async (req: Request, res: Response) => {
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
        ApprovalAction.RESUBMITTED
      ].includes(status)
    ) {
      throw new ErrorHandler("Invalid status value", 400);
    }

    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize as string) || 10));
    const pendingPoliceClearance = req.query.pendingPoliceClearance === "true";

    const search = (req.query.search as string | undefined)?.trim() || undefined;
    const divisionCode = (req.query.divisionCode as string | undefined) || undefined;
    const subdivisionCode = (req.query.subdivisionCode as string | undefined) || undefined;
    const nationality = (req.query.nationality as string | undefined) || undefined;
    const employmentType = (req.query.employmentType as string | undefined) || undefined;
    const stageFilter = (req.query.stageFilter as string)?.trim() || undefined;

    // Created date range (day / month filter) — validated ISO date strings from the client.
    const parseDateParam = (value: unknown): Date | undefined => {
      if (!value) return undefined;
      const date = new Date(String(value));
      return Number.isNaN(date.getTime()) ? undefined : date;
    };
    const createdFrom = parseDateParam(req.query.createdFrom);
    const createdTo = parseDateParam(req.query.createdTo);

    // Clicked a stat card: only the records behind it.
    const onlyIds = await this.getStatsCardIds(req);

    const result = await this.service.getAllCandidateForOnboarding(
      userId,
      role,
      status,
      page,
      pageSize,
      pendingPoliceClearance,
      { search, divisionCode, subdivisionCode, nationality, employmentType, createdFrom, createdTo, stageFilter, onlyIds },
    );

    // From a stat card the list can mix candidates still waiting at this step
    // with ones that have moved on; flag the waiting ones (same rule as the
    // Pending list) so they still open with their actions.
    let pendingIds: Set<string> | null = null;
    if (onlyIds && result.data.length > 0) {
      const pageIds = result.data.map((c) => c.id);
      const pending = await this.service.getAllCandidateForOnboarding(
        userId,
        role,
        ApprovalAction.PENDING,
        1,
        pageIds.length,
        false,
        { onlyIds: pageIds },
      );
      pendingIds = new Set(pending.data.map((c) => c.id));
    }
    const data = pendingIds
      ? result.data.map((c) => ({
        ...c,
        pendingAtYourStep: pendingIds.has(c.id),
      }))
      : result.data;

    return {
      success: true,
      data,
      pagination: {
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      },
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
      message: "Candidate approved by visa team head",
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
      message: "Candidate rejected by visa team head",
      data: result,
    };
  };

  requestPoliceClearanceCorrection = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    const rejectedBy = (req as UserRequest).user;

    if (!rejectedBy) throw new ErrorHandler("User not found", 400);

    const result = await this.service.requestPoliceClearanceCorrection(
      candidateId,
      rejectedBy,
      comment,
    );

    return {
      success: true,
      message: "Police clearance correction request sent to the division",
      data: result,
    };
  };

  signPoliceClearanceOfferLetter = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);

    const file = req.file ?? null;

    const user = (req as UserRequest).user;
    if (!user) throw new ErrorHandler("User not found", 400);

    const result = await this.service.signPoliceClearanceOfferLetter(
      candidateId,
      file,
      user,
    );

    return {
      success: true,
      message: "Police clearance offer letter signed successfully",
      data: result,
    };
  };

  generatePoliceClearanceOfferLetter = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);

    const result =
      await this.service.generatePoliceClearanceOfferLetter(candidateId);

    return {
      success: true,
      message:
        "Police clearance offer letter generated and uploaded successfully",
      data: result,
    };
  };

  getCandidatesWithoutPoliceClearance = async (req: Request, _res: Response) => {
    const page = req.query.page ? parseInt(String(req.query.page)) : 1;
    const limit = req.query.limit ? parseInt(String(req.query.limit)) : 10;
    const search = req.query.search as string | undefined;
    const designation = req.query.designation as string | undefined;
    const offerLetterStatus = req.query.offerLetterStatus as
      | "pending"
      | "approved"
      | "all"
      | undefined;

    const data = await this.service.getCandidatesWithoutPoliceClearance({
      page,
      limit,
      search,
      designation,
      offerLetterStatus,
    });

    return {
      success: true,
      data,
    };
  };

  /** Dashboard widget: expats with an approved offer letter still missing police clearance. */
  getExpatsAwaitingPoliceClearance = async (req: Request, _res: Response) => {
    const page = req.query.page ? parseInt(String(req.query.page)) : 1;
    const limit = req.query.limit ? parseInt(String(req.query.limit)) : 10;
    const search = req.query.search as string | undefined;

    const data = await this.service.getExpatsAwaitingPoliceClearance({
      page,
      limit,
      search,
    });

    return {
      success: true,
      data,
    };
  };

  getPoliceClearanceStatus = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);
    const candidateService = new CandidateService();
    const data = await candidateService.checkPoliceClearanceStatus(candidateId);
    return { success: true, data };
  };

  async getBatches(_req: Request, _res: Response) {
    const batches = await this.leWorkOrderService.getBatches();

    return {
      success: true,
      data: batches,
    };
  }

  async generatePcecBatches(req: Request, _res: Response) {
    const { leBatchId } = req.body;

    const result =
      await this.pcecService.generatePcecBatchesFromLeBatch(leBatchId);

    return {
      success: true,
      data: result,
    };
  }

  async getPcecBatches(_req: Request, _res: Response) {
    const batches = await this.pcecService.getAllPcecBatches();

    return {
      success: true,
      data: batches,
    };
  }

  async getOpenPcecBatches(_req: Request, _res: Response) {
    const batches = await this.pcecService.getOpenPcecBatches();

    return {
      success: true,
      data: batches,
    };
  }

  async getHcuBatches(_req: Request, _res: Response) {
    const batches = await this.hcuWorkOrderService.getBatches();

    return {
      success: true,
      data: batches,
    };
  }

  exportCandidatesExcel = async (req: Request, res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const status = req.query.status as ApprovalAction | undefined;

    const search = (req.query.search as string | undefined)?.trim() || undefined;
    const divisionCode = (req.query.divisionCode as string | undefined) || undefined;
    const subdivisionCode = (req.query.subdivisionCode as string | undefined) || undefined;
    const nationality = (req.query.nationality as string | undefined) || undefined;
    const employmentType = (req.query.employmentType as string | undefined) || undefined;
    const stageFilter = (req.query.stageFilter as string | undefined)?.trim() || undefined;
    const pendingPoliceClearance = req.query.pendingPoliceClearance === "true";

    const parseDateParam = (value: unknown): Date | undefined => {
      if (!value) return undefined;
      const date = new Date(String(value));
      return Number.isNaN(date.getTime()) ? undefined : date;
    };
    const createdFrom = parseDateParam(req.query.createdFrom);
    const createdTo = parseDateParam(req.query.createdTo);

    // Export follows a clicked stat card, like the list.
    const onlyIds = await this.getStatsCardIds(req);

    const buffer = await this.service.exportCandidatesExcel(
      userId,
      role,
      status,
      pendingPoliceClearance,
      { search, divisionCode, subdivisionCode, nationality, employmentType, createdFrom, createdTo, stageFilter, onlyIds },
    );
    const date = new Date().toISOString().slice(0, 10);
    const statusLabel = status ? `-${status.toLowerCase()}` : "";
    const filename = `visa-applications${statusLabel}-${date}.xlsx`;

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(buffer);
  };

  getSidebarStats = async (_req: Request, _res: Response) => {
    const data = await this.service.getSidebarStats();

    // 📊 Broadcast stats to all Visa Team roles
    emitSidebarStatsUpdate([Role.VISA_TEAM_HEAD, Role.VISA_TEAM], data);

    return {
      success: true,
      data,
    };
  };

  getCancelOrWithdrawApprovals = async (req: Request, res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit as string) || 10));
    const category = req.query.category as "REOPEN" | "CANCEL_WITHDRAW" | undefined;
    const { requests, pagination } =
      await this.candidateService.getPendingCancelOrWithdrawApprovals(userId, role as Role, { page, limit, category });
    return { success: true, data: requests, pagination };
  };

  actOnCancelOrWithdrawApproval = async (req: Request, res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const { requestId } = req.params;
    const { action, comment } = req.body as { action: "APPROVE" | "REJECT"; comment?: string };
    const result = await this.candidateService.actOnCancelOrWithdrawApproval(
      requestId,
      action,
      { id: userId, role: role as Role },
      comment,
    );
    return { success: true, ...result };
  };
}
