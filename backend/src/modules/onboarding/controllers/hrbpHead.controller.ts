import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { HrbpHeadService } from "../services/hrbpHead.service";
import { DivisionDashboardStatsService } from "../services/divisionDashboardStats.service";
import type { ScopedDashboardStatsQueryInput } from "../validators/divisionDashboardStats.schema";
import { Role } from "../../../config/roles";
import {
  parseCandidateExportQuery,
  parseDateRangeQuery,
  parseEmployeeExportQuery,
  sendHrMasterExcel,
} from "../utils/hrMasterExportQuery.utils";

export class HrbpHeadController extends BaseController {
  private service = new HrbpHeadService();
  private dashboardStatsService = new DivisionDashboardStatsService();

  /** Clicked an HRBP Head stat card: the records behind that card + day.
   *  These lists also serve executives, which have no such cards. */
  private getStatsCardIds = async (req: Request) => {
    const { id: userId, role } = (req as UserRequest).user;
    const statsCard = req.query.statsCard as string | undefined;
    const statsDate = req.query.statsDate as string | undefined;
    if (role !== Role.HRBP_HEAD || !statsCard || !statsDate) return undefined;
    return this.dashboardStatsService.getHrbpHeadCardIds(
      userId,
      statsCard,
      statsDate,
      {
        divisionCode: req.query.statsDivisionCode as string | undefined,
        subdivisionCode: req.query.statsSubdivisionCode as string | undefined,
      },
    );
  };

  getAllCandidates = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const dateRange = parseDateRangeQuery(req);
    const result = await this.service.getAllCandidates(userId, {
      onlyIds: await this.getStatsCardIds(req),
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      search: req.query.search as string | undefined,
      divisionCode: req.query.divisionCode as string | undefined,
      subDivisionCode: req.query.subDivisionCode as string | undefined,
      candidateType: req.query.candidateType as "LOCAL" | "EXPAT" | undefined,
      status: req.query.status as string | undefined,
      commencementDate: req.query.commencementDate as string | undefined,
      fromDate: dateRange.fromDate,
      toDate: dateRange.toDate,
      // Division Head approved date (day / month filter) — distinct from the
      // commencementDate fromDate/toDate above.
      createdFrom: req.query.createdFrom as string | undefined,
      createdTo: req.query.createdTo as string | undefined,
      stepOrders: req.query.stepOrders
        ? String(req.query.stepOrders)
          .split(",")
          .map((v) => Number(v.trim()))
          .filter((n) => Number.isFinite(n))
        : undefined,
      excludeStatus: req.query.excludeStatus as string | undefined,
      summaryScope: req.query.summaryScope as
        | "filtered"
        | "unfiltered"
        | undefined,
      currentRole: req.query.currentRole as string | undefined,
      stageKey: req.query.stageKey as string | undefined,
    });

    return this.sendSuccess(res, result, "Candidates fetched successfully");
  };

  getDashboardSummary = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getDashboardSummary(userId);
    return this.sendSuccess(res, result, "Dashboard summary fetched successfully");
  };

  /** GET HRBP Head dashboard stats: day / month / year counts */
  getDashboardStats = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.dashboardStatsService.getHrbpHeadDashboardStats(
      userId,
      req.query as ScopedDashboardStatsQueryInput,
    );
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    return this.sendSuccess(res, result, "Dashboard stats fetched successfully");
  };

  getEmployeeDetails = async (req: Request, res: Response) => {

    const { id: userId } = (req as UserRequest).user;
    const { id } = req.params;

    const result = await this.service.getEmployeeDetails(userId, id);

    return this.sendSuccess(
      res,
      result,
      "Employee details fetched successfully"
    );
  };

  getAllEmployees = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const activeCarderQuery = req.query.activeCarder as string | undefined;

    const activeCarder =
      activeCarderQuery === "false"
        ? false
        : activeCarderQuery === "all"
          ? undefined
          : activeCarderQuery === "true"
            ? true
            : undefined;

    const isExpatQuery = req.query.isExpat as string | undefined;
    const isExpat =
      isExpatQuery === "true"
        ? true
        : isExpatQuery === "false"
          ? false
          : undefined;

    const result = await this.service.getAllEmployees(userId, {
      onlyIds: await this.getStatsCardIds(req),
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      search: req.query.search as string | undefined,
      divisionCode: req.query.divisionCode as string | undefined,
      subDivisionCode: req.query.subDivisionCode as string | undefined,
      employmentStatus: req.query.employmentStatus as string | undefined,
      department: req.query.department as string | undefined,
      designation: req.query.designation as string | undefined,
      activeCarder,
      isExpat,
      includeFilterOptions: req.query.includeFilterOptions === "true",
      ...parseDateRangeQuery(req),
    });

    return this.sendSuccess(res, result, "Employees fetched successfully");
  };

  getCandidateDetails = async (req: Request, res: Response) => {
    const { candidateId } = req.params;

    const result = await this.service.getReview(
      candidateId,
      (req as UserRequest).user,
    );

    return this.sendSuccess(
      res,
      result,
      "Candidate details fetched successfully",
    );
  };

  getCandidateWorkflowDetails = async (req: Request, res: Response) => {
    const { candidateId } = req.params;

    const result = await this.service.getCandidateWorkflowDetails(candidateId);

    return this.sendSuccess(
      res,
      result,
      "Candidate workflow fetched successfully",
    );
  };

  getAllContracts = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;

    const contracts = await this.service.getAllContracts(userId);

    return this.sendSuccess(
      res,
      contracts,
      "Employee contracts fetched successfully",
    );
  };

  getDivisionErJoinedCandidates = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;

    const result = await this.service.getDivisionErJoinedCandidates(userId);

    return this.sendSuccess(
      res,
      result,
      "Joined candidates fetched successfully",
    );
  };

  getEmployeesOnProbation = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 10;
    const search = req.query.search as string | undefined;
    const department = req.query.department as string | undefined;
    const status = req.query.status as string | undefined;

    const result = await this.service.getEmployeesOnProbation(userId, {
      page,
      limit,
      search,
      department,
      status,
    });

    return this.sendSuccess(
      res,
      result,
      "Employees on probation fetched successfully",
    );
  };

  // ============================= REPORTS =============================
  getTotalEmployeesReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getTotalEmployeesReport(userId);
    return this.sendSuccess(res, result, "Total employees report fetched successfully");
  };

  getDivisionEmployeesReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const divisionCode = req.query.divisionCode as string | undefined;
    const subDivisionCode = req.query.subDivisionCode as string | undefined;
    const result = await this.service.getDivisionEmployeesReport(userId, {
      divisionCode,
      subDivisionCode,
    });
    return this.sendSuccess(res, result, "Division-wise employees report fetched successfully");
  };

  getTotalVisaStampedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const result = await this.service.getTotalVisaStampedReport(userId, { from, to });
    return this.sendSuccess(res, result, "Total visa stamped report fetched successfully");
  };

  getDivisionVisaStampedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const divisionCode = req.query.divisionCode as string | undefined;
    const result = await this.service.getDivisionVisaStampedReport(userId, { from, to, divisionCode });
    return this.sendSuccess(res, result, "Division-wise visa stamped report fetched successfully");
  };

  getTotalLandingEndorsementIssuedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const status = req.query.status as string | undefined;
    const result = await this.service.getTotalLandingEndorsementIssuedReport(userId, { from, to, status });
    return this.sendSuccess(res, result, "Total landing endorsement issued report fetched successfully");
  };

  getDivisionLandingEndorsementIssuedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const divisionCode = req.query.divisionCode as string | undefined;
    const result = await this.service.getDivisionLandingEndorsementIssuedReport(userId, { from, to, divisionCode });
    return this.sendSuccess(res, result, "Division-wise landing endorsement issued report fetched successfully");
  };

  getTotalApprovedEmployeesReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const employmentStatus = req.query.employmentStatus as string | undefined;
    const result = await this.service.getTotalApprovedEmployeesReport(userId, {
      from,
      to,
      employmentStatus,
    });
    return this.sendSuccess(res, result, "Total approved employee report fetched successfully");
  };

  getDivisionApprovedEmployeesReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const divisionCode = req.query.divisionCode as string | undefined;
    const employmentStatus = req.query.employmentStatus as string | undefined;
    const result = await this.service.getDivisionApprovedEmployeesReport(userId, {
      divisionCode,
      employmentStatus,
    });
    return this.sendSuccess(res, result, "Division-wise approved employee report fetched successfully");
  };

  getMonthWiseVisaStampedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const month = req.query.month as string | undefined;
    const result = await this.service.getMonthWiseVisaStampedReport(userId, month);
    return this.sendSuccess(res, result, "Month-wise visa stamped report fetched successfully");
  };

  getTotalLandingEndorsementExpiredReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const result = await this.service.getTotalLandingEndorsementExpiredReport(userId, { from, to });
    return this.sendSuccess(res, result, "Total landing endorsement expired report fetched successfully");
  };

  getMonthWiseLandingEndorsementExpiredReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const month = req.query.month as string | undefined;
    const result = await this.service.getMonthWiseLandingEndorsementExpiredReport(userId, month);
    return this.sendSuccess(res, result, "Month-wise landing endorsement expired report fetched successfully");
  };

  getLandingEndorsementReissuedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const status = req.query.status as string | undefined;
    const result = await this.service.getLandingEndorsementReissuedReport(userId, { from, to, status });
    return this.sendSuccess(res, result, "Landing endorsement re-issued report fetched successfully");
  };

  getDivisionLandingEndorsementReissuedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const divisionCode = req.query.divisionCode as string | undefined;
    const result = await this.service.getDivisionLandingEndorsementReissuedReport(userId, {
      from,
      to,
      divisionCode,
    });
    return this.sendSuccess(res, result, "Division-wise landing endorsement re-issued report fetched successfully");
  };

  getDivisionOfferLetterIssuedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const result = await this.service.getDivisionOfferLetterIssuedReport(userId, { from, to });
    return this.sendSuccess(
      res,
      result,
      "Division-wise offer letter issued report fetched successfully",
    );
  };

  getDivisionOfferLetterAcceptedReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const result = await this.service.getDivisionOfferLetterAcceptedReport(userId, { from, to });
    return this.sendSuccess(
      res,
      result,
      "Division-wise offer letter accepted report fetched successfully",
    );
  };

  getAuditLogTurnaroundReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getAuditLogTurnaroundReport(userId, {
      division: req.query.division as string | undefined,
      task: req.query.task as string | undefined,
      submittedFrom: req.query.submittedFrom as string | undefined,
      submittedTo: req.query.submittedTo as string | undefined,
      completedFrom: req.query.completedFrom as string | undefined,
      completedTo: req.query.completedTo as string | undefined,
    });
    return this.sendSuccess(res, result, "Audit log turnaround report fetched successfully");
  };

  getReportsSummary = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    const month = req.query.month as string | undefined;
    const result = await this.service.getReportsSummary(userId, { from, to, month });
    return this.sendSuccess(res, result, "Reports summary fetched successfully");
  };

  exportEmployeesExcel = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { buffer, filename } = await this.service.exportEmployeesExcel(
      userId,
      parseEmployeeExportQuery(req),
    );
    sendHrMasterExcel(res, buffer, filename);
  };

  exportCandidatesExcel = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { buffer, filename } = await this.service.exportCandidatesExcel(
      userId,
      parseCandidateExportQuery(req),
    );
    sendHrMasterExcel(res, buffer, filename);
  };
}
