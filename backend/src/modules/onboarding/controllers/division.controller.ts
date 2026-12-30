import { Request, Response } from "express";
import { CandidateService } from "../services/candidate.service";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { DivisionService } from "../services/division.service";
import { ApprovalAction } from "../../../../prisma/generated/prisma/enums";
import { Role } from "../../../config/roles";
import { DepartmentService } from "../services/department.service";
import { CandidateCoolingPeriodService } from "../services/candidateCoolingPeriod.service";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { emitSidebarStatsUpdate } from "../../../socket/socket";
import { HcuWorkOrderService } from "../../visa/services/hcuWorkorder.service";
import { RestampingService } from "../services/restamping.service";
import { CandidateRestampingService } from "../services/candidateRestamping.service";
import { CandidateLeReapplyService } from "../services/candidateLeReapply.service";
import { CandidateReOnboardingService } from "../services/candidateReOnboarding.service";
import { BulkCandidateExcelService } from "../services/bulkCandidateExcel.service";
import { DivisionDashboardStatsService } from "../services/divisionDashboardStats.service";
import {
  DivisionDashboardStatsQueryInput,
  ScopedDashboardStatsQueryInput,
} from "../validators/divisionDashboardStats.schema";

export class DivisionController extends BaseController {
  private candidateService = new CandidateService();
  private divisionService = new DivisionService();
  private departmentService = new DepartmentService();
  private coolingPeriodService = new CandidateCoolingPeriodService();
  private divisionsRepository = new DivisionsRepository();
  private hcuWorkOrderService = new HcuWorkOrderService();
  private restampingService = new RestampingService();
  private candidateRestampingService = new CandidateRestampingService();
  private candidateLeReapplyService = new CandidateLeReapplyService();
  private candidateReOnboardingService = new CandidateReOnboardingService();
  private bulkCandidateExcelService = new BulkCandidateExcelService();
  private divisionDashboardStatsService = new DivisionDashboardStatsService();

  /** GET division head dashboard summary: counts, recent activity, lastUpdated */
  getDashboardSummary = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    // Only the Division Head dashboard narrows the summary by division.
    const divisionCode = req.query.divisionCode as string | undefined;
    const subdivisionCode = req.query.subdivisionCode as string | undefined;
    const scope =
      user.role === Role.DIVISION_HEAD && (divisionCode || subdivisionCode)
        ? await this.divisionDashboardStatsService.getDivisionHeadScope(user.id, {
            divisionCode,
            subdivisionCode,
          })
        : undefined;
    const summary = await this.divisionService.getDashboardSummary(user, scope);
    return {
      success: true,
      data: summary,
    };
  };

  /** GET Division ER dashboard stats: day / month / year counts + live pending */
  getDivisionErDashboardStats = async (req: Request, res: Response) => {
    const user = (req as UserRequest).user;
    const stats =
      await this.divisionDashboardStatsService.getDivisionErDashboardStats(
        user.id,
        req.query as DivisionDashboardStatsQueryInput,
      );
    return {
      success: true,
      data: stats,
    };
  };

  /** GET Division Head dashboard stats: day / month / year counts */
  getDivisionHeadDashboardStats = async (req: Request, res: Response) => {
    const user = (req as UserRequest).user;
    const stats =
      await this.divisionDashboardStatsService.getDivisionHeadDashboardStats(
        user.id,
        req.query as ScopedDashboardStatsQueryInput,
      );
    return {
      success: true,
      data: stats,
    };
  };

  /** GET sidebar stats for badges (pendingOffers, leArrival) */
  getSidebarStats = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    let pendingOffers = 0;
    let leArrival = 0;

    try {
      const candidates = await this.candidateService.getDivisionErCandidatesByOfferStatus(
        user.id,
        "pending",
      );
      pendingOffers = candidates?.length || 0;
    } catch (err) {
      console.error("Error fetching pending offers count", err);
    }

    try {
      const { candidates } = await this.divisionService.getCandidatesWithLeVisaIssuedByUserScope(
        user.id,
      );
      if (Array.isArray(candidates)) {
        leArrival = candidates.filter((c: any) => {
          if (!!c.hcuAppointmentConfirm) return false;
          const hasPaymentSlip = !!c.hasPaymentSlip;
          const hasArrivalOrHealth =
            !!c.arrivalDateTime ||
            !!c.arrivalDateToSriLanka ||
            !!c.healthCheckAppointment;
          return hasPaymentSlip || hasArrivalOrHealth;
        }).length;
      }
    } catch (err) {
      console.error("Error fetching le arrival count", err);
    }

    let pendingResignationEr = 0;
    let pendingResignationHead = 0;
    try {
      const counts = await Promise.all([
        this.divisionService.getPendingResignationCount("PENDING_DIVISION_ER", user.id),
        this.divisionService.getPendingResignationCount("PENDING_DIVISION_HEAD_APPROVAL", user.id),
      ]);
      pendingResignationEr = counts[0];
      pendingResignationHead = counts[1];
    } catch (err) {
      console.error("Error fetching resignation counts", err);
    }

    let rvPending = 0;
    try {
      rvPending = await this.divisionService.getTotalRvPendingCount(user.id);
    } catch (err) {
      console.error("Error fetching rv pending count", err);
    }

    let pendingDiscontinuations = 0;
    try {
      pendingDiscontinuations = await this.divisionService.getPendingDiscontinuationCount(user.id);
    } catch (err) {
      console.error("Error fetching pending discontinuations count", err);
    }

    let pendingBehavioralIssues = 0;
    try {
      pendingBehavioralIssues = await this.divisionService.getPendingBehavioralIssuesCount(user.id);
    } catch (err) {
      console.error("Error fetching pending behavioral issues count", err);
    }

    let pendingUnauthorizedAbsence = 0;
    try {
      pendingUnauthorizedAbsence = await this.divisionService.getPendingUnauthorizedAbsenceCount(user.id);
    } catch (err) {
      console.error("Error fetching pending unauthorized absence count", err);
    }

    const stats = {
      pendingOffers,
      leArrival,
      pendingResignationEr,
      pendingResignationHead,
      rvPending,
      pendingDiscontinuations,
      pendingBehavioralIssues,
      pendingUnauthorizedAbsence,
    };

    // 📊 Broadcast to all connected Division ER / Division Head users in real time
    emitSidebarStatsUpdate([Role.DIVISION_ER, Role.DIVISION_HEAD], stats);

    return {
      success: true,
      data: stats,
    };
  };

  getCandidatesPaginated = async (req: Request, _res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;

    const page = Math.max(1, parseInt(String(req.query.page ?? "1"), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit ?? "10"), 10) || 10));
    const search = req.query.search ? String(req.query.search).trim() : undefined;

    const typeParam = req.query.type ? String(req.query.type) : undefined;
    const isExpat =
      typeParam === "expat" ? true : typeParam === "local" ? false : undefined;

    const workflowStatus = req.query.workflow ? String(req.query.workflow) : undefined;
    const contractStatusParam = req.query.contractStatus
      ? String(req.query.contractStatus)
      : undefined;
    const contractStatus =
      contractStatusParam === "active" || contractStatusParam === "inactive"
        ? contractStatusParam
        : undefined;

    const activeCarder =
      req.query.activeCarder === "true" || req.query.activeCarder === "1"
        ? true
        : undefined;

    const pendingAtStepRaw = req.query.pendingAtStep;
    const pendingAtStep =
      pendingAtStepRaw !== undefined
        ? parseInt(String(pendingAtStepRaw), 10)
        : undefined;

    const divisionCode = req.query.divisionCode ? String(req.query.divisionCode) : undefined;
    const subDivisionCode = req.query.subDivisionCode
  ? String(req.query.subDivisionCode)
  : undefined;
    const employmentType = req.query.employmentType ? String(req.query.employmentType) : undefined;
    const formStatus = req.query.formStatus ? String(req.query.formStatus) : undefined;

    // Created date range (day / month filter) — validated ISO date strings from the client.
    const parseDateParam = (value: unknown): Date | undefined => {
      if (!value) return undefined;
      const date = new Date(String(value));
      return Number.isNaN(date.getTime()) ? undefined : date;
    };
    const createdFrom = parseDateParam(req.query.createdFrom);
    const createdTo = parseDateParam(req.query.createdTo);

    // When approvedByCurrentRole=true, find candidates where the requesting user's role
    // has an APPROVED transaction — matches the "Approved Applications" page semantics.
    const approvedByRole =
      req.query.approvedByCurrentRole === "true" ? role : undefined;

    // When returnedByCurrentRole=true, find candidates the requesting user's role
    // sent back for correction — matches the "Reverted Applications" page semantics.
    const returnedByRole =
      req.query.returnedByCurrentRole === "true" ? role : undefined;

    // Clicked a dashboard stat card: only the candidates behind that card + day.
    const statsCard = req.query.statsCard as string | undefined;
    const statsDate = req.query.statsDate as string | undefined;
    let statsCandidateIds: string[] | undefined;
    if (statsCard && statsDate) {
      statsCandidateIds =
        role === Role.DIVISION_HEAD
          ? await this.divisionDashboardStatsService.getDivisionHeadCardCandidateIds(
              userId,
              statsCard,
              statsDate,
              {
                divisionCode: req.query.statsDivisionCode as string | undefined,
                subdivisionCode: req.query.statsSubdivisionCode as
                  | string
                  | undefined,
              },
            )
          : await this.divisionDashboardStatsService.getDivisionErCardCandidateIds(
              userId,
              statsCard,
              statsDate,
            );
    }

    const result = await this.divisionService.getDivisionErCandidatesPaginated(userId, {
        page,
        limit,
        search,
        isExpat,
        workflowStatus,
        approvedByRole,
        returnedByRole,
        contractStatus,
        activeCarder,
        pendingAtStep: Number.isFinite(pendingAtStep) ? pendingAtStep : undefined,
        divisionCode,
        subDivisionCode,
        employmentType,
        formStatus,
        createdFrom,
        createdTo,
        statsCandidateIds,
    });

    return {
      success: true,
      ...result,
    };
  };

  getCandidatesMetadata = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const data = await this.divisionService.getCandidatesMetadata(userId);
    return { success: true, data };
  };

  getAllCandidates = async (req: Request, _res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const status = req.query.status as ApprovalAction | undefined; // PENDING , APPROVED, REVERTED
    const activeCarder =
      req.query.activeCarder === "true" || req.query.activeCarder === "1";

    const allowedStatuses: string[] = [
      ApprovalAction.PENDING,
      ApprovalAction.APPROVED,
      ApprovalAction.REJECTED,
      ApprovalAction.RETURNED,
      ApprovalAction.CANCELLED,
      ApprovalAction.RESUBMITTED,
      "CORRECTION_REQUESTED",
    ];
    if (status && !allowedStatuses.includes(status)) {
      throw new ErrorHandler("Invalid status value", 400);
    }
    const candidates = await this.divisionService.getAllCandidatesWithTimeLine(
      userId,
      role,
      status,
      activeCarder,
    );

    return {
      success: true,
      data: candidates,
    };
  };

  getById = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const candidate = await this.candidateService.getCandidateById(
      req.params.id,
      user
    );
    return {
      success: true,
      data: candidate,
    };
  };

  markDivisionErJoined = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { joiningDate } = req.body;
    const { id: userId, role } = (req as UserRequest).user;

    const result = await this.divisionService.markDivisionErJoined(
      candidateId,
      joiningDate,
      { id: userId, role: role as Role },
    );

    return {
      success: true,
      message: "Division ER marked candidate as joined",
      data: result,
    };
  };

  confirmDivisionHeadJoined = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { id: userId } = (req as UserRequest).user;

    const result = await this.divisionService.confirmDivisionHeadJoined(
      candidateId,
      userId,
    );

    return {
      success: true,
      message: "Division Head confirmed candidate joined",
      data: result,
    };
  };

  getDivisionHeadJoinedCandidates = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { page, limit, search } = req.query;

    const result = await this.divisionService.getDivisionHeadJoinedCandidates(
      userId,
      {
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        search: search ? String(search) : undefined,
      },
    );

    return {
      success: true,
      data: result,
    };
  };

  updateDivisionErJoiningDate = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { joiningDate } = req.body;
    const { role } = (req as UserRequest).user;

    const result = await this.divisionService.updateDivisionErJoiningDate(
      candidateId,
      joiningDate,
      role,
    );

    return {
      success: true,
      message: "Joining date updated",
      data: result,
    };
  };

  getAllEmployeesByLeVisaIssued = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit as string) || 25));
    const search = (req.query.search as string)?.trim() || undefined;
    const statusFilterRaw = req.query.statusFilter as string | undefined;
    const statusFilter =
      statusFilterRaw === "pending" || statusFilterRaw === "booked" || statusFilterRaw === "slot-not-available"
        ? statusFilterRaw
        : "all";

    const result = await this.divisionService.getEmployeesWithLeVisaIssuedByUserScopePaginated(
      userId,
      { page, limit, search, statusFilter },
    );

    return {
      success: true,
      employees: result.employees,
      scopeAssigned: result.scopeAssigned,
      statusCounts: result.statusCounts,
      pagination: result.pagination,
    };
  };

  getAllDependantsByLeVisaIssued = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit as string) || 25));
    const search = (req.query.search as string)?.trim() || undefined;
    const statusFilterRaw = req.query.statusFilter as string | undefined;
    const statusFilter =
      statusFilterRaw === "pending" || statusFilterRaw === "booked" || statusFilterRaw === "slot-not-available"
        ? statusFilterRaw
        : "all";

    const result = await this.divisionService.getDependantsWithLeVisaIssuedByUserScopePaginated(
      userId,
      { page, limit, search, statusFilter },
    );

    return {
      success: true,
      dependants: result.dependants,
      scopeAssigned: result.scopeAssigned,
      statusCounts: result.statusCounts,
      pagination: result.pagination,
    };
  };

  getAllCandidatesByLeVisaIssued = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit as string) || 25));
    const search = (req.query.search as string)?.trim() || undefined;
    const statusFilterRaw = req.query.statusFilter as string | undefined;
    const statusFilter =
      statusFilterRaw === "pending" || statusFilterRaw === "booked" || statusFilterRaw === "slot-not-available"
        ? statusFilterRaw
        : "all";

    const result = await this.divisionService.getCandidatesWithLeVisaIssuedByUserScopePaginated(
      userId,
      { page, limit, search, statusFilter },
    );

    return {
      success: true,
      candidates: result.candidates,
      scopeAssigned: result.scopeAssigned,
      statusCounts: result.statusCounts,
      pagination: result.pagination,
    };
  };

  /** GET ?status=accept|pending|reject|all - Division ER candidates by offer status */
  getDivisionErCandidatesByOfferStatus = async (
    req: Request,
    _res: Response,
  ) => {
    const { id: userId } = (req as UserRequest).user;
    const status = req.query.status as
      | "accept"
      | "pending"
      | "reject"
      | "all"
      | undefined;

    if (
      status &&
      !["accept", "pending", "reject", "all"].includes(status.toLowerCase())
    ) {
      throw new ErrorHandler(
        "Invalid status. Use accept, pending, reject, or all",
        400,
      );
    }

    const candidates =
      await this.candidateService.getDivisionErCandidatesByOfferStatus(
        userId,
        status?.toLowerCase() as "accept" | "pending" | "reject" | "all",
      );

    return {
      success: true,
      data: candidates,
    };
  };

  create = async (req: Request, _res: Response) => {
    const payload = req.body;

    // Handle optional fields() upload format
    const uploadedFiles = req.files as
      | { [fieldname: string]: Express.Multer.File[] }
      | undefined;

    // Flatten to single array (or empty array if no files)
    const files: Express.Multer.File[] = uploadedFiles
      ? Object.values(uploadedFiles).flat()
      : [];

    // console.log("Files received:", files.length);

    const user = (req as UserRequest).user;
    const candidate = await this.divisionService.createCandidate(
      payload,
      user,
      files.length > 0 ? files : undefined, // Pass undefined if no files
    );

    return {
      success: true,
      data: candidate,
    };
  };

  update = async (req: Request, _res: Response) => {
    const divisionEr = (req as UserRequest).user; // if you use auth middleware
    if (!divisionEr) throw new ErrorHandler("User not found", 400);
    const candidate = await this.divisionService.updateCandidate(
      req.params.id,
      req.body,
      divisionEr,
    );
    return {
      success: true,
      data: candidate,
    };
  };

  updateFlightAndHealthCheck = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);

    const result = await this.divisionService.updateFlightAndHealthCheck(
      candidateId,
      req.body,
      (req as any).user,
    );

    return {
      success: true,
      message: "Flight details and health check updated successfully",
      data: result,
    };
  };

  approveArrivalDetails = async (req: Request, res: Response) => {
    const { id } = req.params;
    const { scope } = req.body;
    const result = await this.divisionService.approveArrivalDetails(
      id,
      scope,
      (req as any).user,
    );
    return res.status(200).json(result);
  };

  rejectArrivalDetails = async (req: Request, res: Response) => {
    const { id } = req.params;
    const { reason, scope } = req.body;
    const result = await this.divisionService.rejectArrivalDetails(
      id,
      reason,
      scope,
      (req as any).user,
    );
    return res.status(200).json(result);
  };

  markPersonNotArrived = async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await this.divisionService.markPersonNotArrived(
      id,
      req.body,
      (req as any).user,
    );
    return res.status(200).json(result);
  };

  resetHcuAppointmentConfirm = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);

    const result =
      await this.divisionService.resetHcuAppointmentConfirm(candidateId);

    return {
      success: true,
      message: "HCU appointment confirm reset to false",
      data: result,
    };
  };

  getCandidatesForHcuAppointment = async (_req: Request, _res: Response) => {
    const candidates =
      await this.divisionService.getCandidatesForHcuAppointment(true);
    return {
      success: true,
      data: candidates,
    };
  };

  getCandidatesPendingHcuAppointment = async (req: Request, _res: Response) => {
    const divisionCode = req.query.divisionCode as string | undefined;
    const subdivisionCode = req.query.subdivisionCode as string | undefined;
    const candidates =
      await this.divisionService.getCandidatesForHcuAppointment(
        false,
        divisionCode,
        subdivisionCode,
      );
    return {
      success: true,
      data: candidates,
    };
  };

  /** LE completed with arrival + health data – for Visa Team Head to book or mark slot not available */
  getLeCompletedForHcuBooking = async (_req: Request, _res: Response) => {
    const candidates =
      await this.divisionService.getLeCompletedCandidatesForHcuBooking();
    return {
      success: true,
      data: candidates,
    };
  };

  getHcuStatusUpdateCandidates = async (_req: Request, _res: Response) => {
    const candidates =
      await this.divisionService.getHcuStatusUpdateCandidates();
    return {
      success: true,
      data: candidates,
    };
  };

  getEmployeesForHcuSlotConfirmPaginated = async (req: Request, _res: Response) => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 10));
    const search = (req.query.search as string) || undefined;
    const rawStatus = req.query.statusFilter as string | undefined;
    const statusFilter =
      rawStatus === "confirmed" || rawStatus === "all"
        ? (rawStatus as "confirmed" | "all")
        : "pending";

    const result = await this.divisionService.getEmployeesForHcuSlotConfirmPaginated({
      page, limit, search, statusFilter,
    });

    return {
      success: true,
      employees: result.employees,
      statusCounts: result.statusCounts,
      pagination: result.pagination,
    };
  };

  getDependantsForHcuSlotConfirmPaginated = async (req: Request, _res: Response) => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 10));
    const search = (req.query.search as string) || undefined;
    const rawStatus = req.query.statusFilter as string | undefined;
    const statusFilter =
      rawStatus === "confirmed" || rawStatus === "all"
        ? (rawStatus as "confirmed" | "all")
        : "pending";

    const result = await this.divisionService.getDependantsForHcuSlotConfirmPaginated({
      page, limit, search, statusFilter,
    });

    return {
      success: true,
      dependants: result.dependants,
      statusCounts: result.statusCounts,
      pagination: result.pagination,
    };
  };

  getCandidatesForHcuSlotConfirmPaginated = async (req: Request, _res: Response) => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 10));
    const search = (req.query.search as string) || undefined;
    const rawStatus = (req.query.statusFilter as string) || "pending";
    const statusFilter =
      rawStatus === "confirmed" || rawStatus === "all"
        ? (rawStatus as "confirmed" | "all")
        : "pending";

    const result = await this.divisionService.getCandidatesForHcuSlotConfirmPaginated({
      page,
      limit,
      search,
      statusFilter,
    });

    return {
      success: true,
      candidates: result.candidates,
      statusCounts: result.statusCounts,
      pagination: result.pagination,
    };
  };

  getSubDivisionByLobCode = async (req: Request, _res: Response) => {
    const { lobCode } = req.params;

    const subDivision =
      await this.divisionService.getSubDivisionByLobCode(lobCode);

    return {
      success: true,
      data: subDivision,
    };
  };

  getMySubdivisionRange = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const data = await this.divisionService.getMySubdivisionRange(userId);
    return {
      success: true,
      data,
    };
  };

  getAllDepartments = async (_req: Request, _res: Response) => {
    const departments = await this.departmentService.getAllDepartments();

    const filteredDepartments = departments.map((dept) => ({
      id: dept.id,
      name: dept.name,
      designations:
        dept.designations?.map((d) => ({
          id: d.id,
          title: d.title,
          level: d.level ?? "",
          departmentId: dept.id,
        })) ?? [],
    }));

    return {
      success: true,
      data: filteredDepartments,
    };
  };

  // GET department by ID (with designations)
  getDepartmentById = async (req: Request, _res: Response) => {
    const { id } = req.params;

    const department = await this.departmentService.getDepartmentById(id);

    // console.log("department", department);

    if (!department) {
      // return {
      //   success: false,
      //   message: "Department not found",
      // };
      throw new ErrorHandler("Department not found", 404);
    }

    const filteredDepartment = {
      id: department.id,
      name: department.name,
      designations: department.designations.map((d) => ({
        id: d.id,
        title: d.title,
        level: d.level,
      })),
    };

    return {
      success: true,
      data: filteredDepartment,
    };
  };

  // GET /employees-by-department?departmentId=xxx
  getEmployeesByDepartment = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const departmentId = req.query.departmentId as string;

    if (!departmentId) {
      throw new ErrorHandler("Department ID is required", 400);
    }

    const employees =
      await this.divisionService.getEmployeesByDepartmentForDivisionER(
        user.id,
        departmentId,
      );

    return {
      success: true,
      data: employees,
    };
  };

  // POST /assign-supervisor
  assignSupervisor = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;

    const { supervisorEmail, subordinateIds, departmentId } = req.body;

    const result = await this.divisionService.assignSupervisor(user.id, {
      supervisorEmail,
      subordinateIds,
      departmentId,
    });

    return {
      success: true,
      message: "Supervisor assigned successfully",
      data: result,
    };
  };

  // GET /supervisors/:supervisorId/subordinates
  getSupervisorTree = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const { supervisorId } = req.params;

    const hierarchy = await this.divisionService.getSupervisorTree(
      user.id,
      supervisorId,
    );

    return {
      success: true,
      data: hierarchy,
    };
  };

  getCandidate = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const user = (req as UserRequest).user;

    const candidate = await this.divisionService.getReview(candidateId, user);
    // console.log(candidateId);

    return candidate;
  };

  approve = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    const approvedBy = (req as UserRequest).user; // if you use auth middleware

    if (!approvedBy) throw new ErrorHandler("User not found", 400);

    const result = await this.divisionService.approve(
      candidateId,
      approvedBy,
      comment,
    );

    return {
      success: true,
      message: "Candidate approved by division head",
      data: result,
    };
  };

  reject = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    const rejectedBy = (req as UserRequest).user; // if you use auth middleware

    if (!rejectedBy) throw new ErrorHandler("User not found", 400);

    const result = await this.divisionService.reject(
      candidateId,
      rejectedBy,
      comment,
    );

    return {
      success: true,
      message: "Candidate rejected by division head",
      data: result,
    };
  };

  requestCorrection = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    const rejectedBy = (req as UserRequest).user; // if you use auth middleware

    if (!rejectedBy) throw new ErrorHandler("User not found", 400);

    const result = await this.divisionService.requestCorrection(
      candidateId,
      rejectedBy,
      comment,
    );

    return {
      success: true,
      message: "Candidate rejected by division head",
      data: result,
    };
  };

  resolveCorrection = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const user = (req as UserRequest).user;
    if (!user) throw new ErrorHandler("User not found", 400);

    const result = await this.divisionService.resolveCorrection(candidateId, user);

    return {
      success: true,
      message: "Correction resolved successfully",
      data: result,
    };
  };

  // GET /assigned-supervisors – employees who already have a supervisor assigned
  getAssignedSupervisors = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;

    const data = await this.divisionService.getAssignedSupervisors(user.id);

    return {
      success: true,
      message: "Assigned supervisors fetched successfully",
      data,
    };
  };

  getCandidatesWithEntryVisaEmbassyStamp = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.divisionService.getCandidatesWithEntryVisaEmbassyStamp(userId);
    return {
      success: true,
      ...result,
    };
  };

  approveEntryVisaEmbassyStamp = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);

    const result = await this.divisionService.approveEntryVisaEmbassyStamp(candidateId);
    return {
      success: true,
      message: "Entry Visa Embassy Stamp approved successfully",
      data: result,
    };
  };

  rejectEntryVisaEmbassyStamp = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);

    const result = await this.divisionService.rejectEntryVisaEmbassyStamp(candidateId);
    return {
      success: true,
      message: "Entry Visa Embassy Stamp rejected successfully",
      data: result,
    };
  };

  checkExistingRecord = async (req: Request, _res: Response) => {
    const { email, contactNumber, nicOrPassport, tinNumber } = req.query as {
      email?: string;
      contactNumber?: string;
      nicOrPassport?: string;
      tinNumber?: string;
    };

    if (!email && !contactNumber && !nicOrPassport && !tinNumber) {
      throw new ErrorHandler(
        "At least one of email, contactNumber, nicOrPassport, or tinNumber is required",
        400,
      );
    }

    const result = await this.divisionService.checkExistingRecord({
      email,
      contactNumber,
      nicOrPassport,
      tinNumber,
    });

    return {
      success: true,
      data: result,
    };
  };

  checkCoolingPeriod = async (req: Request, _res: Response) => {
    const { email, phoneNumber, nicOrPassport } = req.query as {
      email?: string;
      phoneNumber?: string;
      nicOrPassport?: string;
    };

    if (!email && !phoneNumber && !nicOrPassport) {
      throw new ErrorHandler("At least one of email, phoneNumber, or nicOrPassport is required", 400);
    }

    const result = await this.coolingPeriodService.checkCandidateIsBlocked({
      email,
      phoneNumber,
      nicOrPassport,
    });

    return {
      success: true,
      data: result,
    };
  };

  getCoolingPeriodCandidates = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const activeOnly = req.query.activeOnly !== "false"; // default: active only

    const { productCodes, lobCodes } =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(userId);

    const records = await this.coolingPeriodService.getAll({
      activeOnly,
      divisionCodes: productCodes.length > 0 ? productCodes : undefined,
      subdivisionCodes: lobCodes.length > 0 ? lobCodes : undefined,
    });

    return {
      success: true,
      data: records,
    };
  };

  pushToCoolingPeriod = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);

    const candidate = await this.candidateService.getCandidateById(candidateId, (req as UserRequest).user);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    if (candidate.divisionErMarkJoined) {
      throw new ErrorHandler("Cannot push a joined candidate to the not joined", 400);
    }

    const { blockedReason, blockedUntil } = req.body;

    // Create not joined record first (saves identifiers before candidate is wiped)
    const record = await this.coolingPeriodService.createCoolingPeriod({
      candidateId,
      email: candidate.email,
      phoneNumber: candidate.contactNumber,
      nicOrPassport: candidate.nicOrPassport,
      isPassport: candidate.isPassport,
      blockedReason,
      blockedUntil,
      divisionCode: candidate.divisionCode,
      subdivisionCode: candidate.subdivisionCode ?? undefined,
    });

    // Wipe the candidate and all related data
    await this.candidateService.deleteCandidate(candidateId);

    return {
      success: true,
      message: "Candidate pushed to not joined and record wiped successfully",
      data: record,
    };
  };

  getHcuBatchesForCurrentUser = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(
      1,
      Math.min(100, parseInt(req.query.limit as string) || 25),
    );
    const search = (req.query.search as string)?.trim() || undefined;
    const status = req.query.status as "all" | "OPEN" | "CLOSED" | undefined;

    const result = await this.hcuWorkOrderService.getBatchesForUser(userId, {
      page,
      limit,
      search,
      status,
    });

    return {
      success: true,
      data: result.batches,
      pagination: {
        page,
        limit,
        totalCount: result.totalCount,
        totalPages: result.totalPages,
      },
      scopeAssigned: result.scopeAssigned,
    };
  };

  getHcuBatchCandidatesForUser = async (req: Request, _res: Response) => {
    const { batchId } = req.params;
    if (!batchId) throw new ErrorHandler("batchId is required", 400);

    const { id: userId } = (req as UserRequest).user;
    const { lobCodes } = await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(userId);
    const subdivisionCodes = lobCodes.length > 0 ? lobCodes : undefined;

    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(
      1,
      Math.min(100, parseInt(req.query.limit as string) || 25),
    );
    const search = (req.query.search as string)?.trim() || undefined;
    const statusFilter =
      (req.query.statusFilter as
        | "all"
        | "pending"
        | "booked"
        | "hcu-cleared") || "all";

    const batch = await this.hcuWorkOrderService.getBatchById(batchId);
    if (batch?.batchType === "EMPLOYEE") {
      const data = await this.hcuWorkOrderService.getHcuBatchEmployeesFiltered(
        batchId,
        { page, limit, search, statusFilter, subdivisionCodes },
      );
      return {
        success: true,
        data: {
          candidates: data.candidates,
          totalCount: data.totalCount,
          totalPages: data.totalPages,
          statusCounts: data.statusCounts,
          pagination: data.pagination,
        },
      };
    }

    const data = await this.hcuWorkOrderService.getHcuBatchCandidatesFiltered(
      batchId,
      { page, limit, search, statusFilter, subdivisionCodes },
    );

    return {
      success: true,
      data: {
        candidates: data.candidates,
        totalCount: data.totalCount,
        totalPages: data.totalPages,
        statusCounts: data.statusCounts,
        pagination: data.pagination,
      },
    };
  };

  /** POST restamp passport for a specific visa immigration record */
  restampPassport = async (req: Request) => {
    const user = (req as UserRequest).user;
    const { employeeId, visaImmigrationId } = req.params;

    const {
      passportNumber,
      passportFullName,
      passportNationality,
      passportPlaceIssued,
      passportDateIssued,
      passportDateExpiry,
      passportComments,
    } = req.body;

    if (!passportNumber || !passportFullName || !passportNationality ||
      !passportPlaceIssued || !passportDateIssued || !passportDateExpiry) {
      throw new ErrorHandler("All passport fields are required", 400);
    }

    // Local disk file uploaded by uploadLocalStorage middleware
    const file = (req as any).file as Express.Multer.File | undefined;

    return this.restampingService.submitRestamping(employeeId, user.id, {
      visaImmigrationId,
      passportNumber,
      passportFullName,
      passportNationality,
      passportPlaceIssued,
      passportDateIssued,
      passportDateExpiry,
      passportComments: passportComments || null,
      file: file
        ? {
          localPath: file.path,
          originalName: file.originalname,
          mimeType: file.mimetype,
          size: file.size,
        }
        : undefined,
    });
  };

  /** GET restamping events scoped to the current division ER's division */
  getRestampingEvents = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const search = (req.query.search as string) || undefined;
    const result = await this.restampingService.getRestampingEventsByDivision(userId, { page, limit, search });
    return {
      success: true,
      ...result,
    };
  };

  /** GET restamping events pending approval at the current user's role */
  getRestampingEventsForApproval = async (req: Request, _res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const search = (req.query.search as string) || undefined;
    const result = await this.restampingService.getRestampingEventsForApproval(userId, role, { page, limit, search });
    return { success: true, ...result };
  };

  /** PUT update staged restamp request passport details (only when event is REJECTED) */
  updateRestampRequest = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { eventId, requestId } = req.params;
    const {
      passportNumber, passportFullName, passportNationality,
      passportPlaceIssued, passportDateIssued, passportDateExpiry, passportComments,
    } = req.body;

    if (!passportNumber || !passportFullName || !passportNationality ||
      !passportPlaceIssued || !passportDateIssued || !passportDateExpiry) {
      throw new ErrorHandler("All passport fields are required", 400);
    }

    return this.restampingService.updateRestampRequest(eventId, requestId, userId, {
      passportNumber, passportFullName, passportNationality,
      passportPlaceIssued, passportDateIssued, passportDateExpiry,
      passportComments: passportComments || null,
    });
  };

  /** POST reapply a rejected restamping event — resets to step 1 and records RESUBMITTED transaction */
  reapplyRestampingEvent = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { eventId } = req.params;
    return this.restampingService.reapplyRestampingEvent(eventId, userId);
  };

  /** POST approve or reject a restamping event approval step */
  actOnRestampingApproval = async (req: Request, _res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const { eventId } = req.params;
    const { action, comment } = req.body as {
      action: "APPROVE" | "REJECT";
      comment?: string;
    };

    if (!["APPROVE", "REJECT"].includes(action)) {
      throw new ErrorHandler("action must be APPROVE or REJECT", 400);
    }

    return this.restampingService.actOnRestampingApproval(
      eventId,
      action,
      userId,
      role,
      comment,
    );
  };

  // ── Candidate Restamping ────────────────────────────────────────────────────

  /** POST restamp passport for a candidate's visa immigration record */
  restampCandidatePassport = async (req: Request) => {
    const user = (req as UserRequest).user;
    const { candidateId, visaImmigrationId } = req.params;
    const {
      passportNumber, passportFullName, passportNationality,
      passportPlaceIssued, passportDateIssued, passportDateExpiry, passportComments,
    } = req.body;

    if (!passportNumber || !passportFullName || !passportNationality ||
      !passportPlaceIssued || !passportDateIssued || !passportDateExpiry) {
      throw new ErrorHandler("All passport fields are required", 400);
    }

    const file = (req as any).file as Express.Multer.File | undefined;

    return this.candidateRestampingService.submitRestamping(candidateId, user.id, {
      visaImmigrationId,
      passportNumber, passportFullName, passportNationality,
      passportPlaceIssued, passportDateIssued, passportDateExpiry,
      passportComments: passportComments || null,
      file: file
        ? { localPath: file.path, originalName: file.originalname, mimeType: file.mimetype, size: file.size }
        : undefined,
    });
  };

  /** GET candidate restamping events scoped to the current division ER's division */
  getCandidateRestampingEvents = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const search = (req.query.search as string) || undefined;
    const result = await this.candidateRestampingService.getRestampingEventsByDivision(userId, { page, limit, search });
    return { success: true, ...result };
  };

  /** GET candidate restamping events pending approval at the current user's role */
  getCandidateRestampingEventsForApproval = async (req: Request, _res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const search = (req.query.search as string) || undefined;
    const result = await this.candidateRestampingService.getCandidateRestampingEventsForApproval(userId, role, { page, limit, search });
    return { success: true, ...result };
  };

  /** POST approve or reject a candidate restamping event approval step */
  actOnCandidateRestampingApproval = async (req: Request, _res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const { eventId } = req.params;
    const { action, comment } = req.body as { action: "APPROVE" | "REJECT"; comment?: string };
    if (!["APPROVE", "REJECT"].includes(action)) {
      throw new ErrorHandler("action must be APPROVE or REJECT", 400);
    }
    return this.candidateRestampingService.actOnRestampingApproval(eventId, action, userId, role, comment);
  };

  /** POST reapply a rejected candidate restamping event */
  reapplyCandidateRestampingEvent = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { eventId } = req.params;
    return this.candidateRestampingService.reapplyRestampingEvent(eventId, userId);
  };

  getLeReapplyCandidates = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit as string) || 10));
    const search = (req.query.search as string) || undefined;
    const { candidates, totalCount, totalPages, scopeAssigned } =
      await this.divisionService.getLeReapplyCandidates(userId, { page, limit, search });
    return {
      success: true,
      data: candidates,
      scopeAssigned,
      pagination: { page, limit, totalCount, totalPages },
    };
  };

  getLeReapplyHistory = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit as string) || 20));
    const result = await this.divisionService.getLeReapplyHistory(userId, { page, limit });
    return {
      success: true,
      data: result.records,
      pagination: {
        page,
        limit,
        totalCount: result.totalCount,
        totalPages: result.totalPages,
      },
    };
  };

  markCandidateLeReapply = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { newCommencementDate } = req.body as { newCommencementDate?: string };
    const result = await this.divisionService.markCandidateLeReapply(candidateId, newCommencementDate);
    return { success: true, message: "Candidate marked for LE reapply", data: result };
  };

  /* -------------------------------------------------------------------------- */
  /*                     LE REAPPLY APPROVAL WORKFLOW                           */
  /* -------------------------------------------------------------------------- */

  submitLeReapplyForApproval = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { candidateId } = req.params;
    const { newCommencementDate, contractPeriodYears } = req.body as {
      newCommencementDate: string;
      contractPeriodYears: 1 | 2 | 3;
    };
    if (!newCommencementDate) throw new ErrorHandler("newCommencementDate is required", 400);
    if (![1, 2, 3].includes(contractPeriodYears)) throw new ErrorHandler("contractPeriodYears must be 1, 2, or 3", 400);
    return this.candidateLeReapplyService.submitLeReapply(candidateId, userId, {
      newCommencementDate,
      contractPeriodYears,
    });
  };

  getLeReapplyApprovalEvents = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const role = (req as UserRequest).user.role as string;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit as string) || 10));
    const search = (req.query.search as string) || undefined;
    const result = await this.candidateLeReapplyService.getLeReapplyEventsForApproval(
      userId, role, { page, limit, search },
    );
    return { success: true, ...result };
  };

  getLeReapplyEventsByDivision = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit as string) || 10));
    const search = (req.query.search as string) || undefined;
    const result = await this.candidateLeReapplyService.getLeReapplyEventsByDivision(
      userId, { page, limit, search },
    );
    return { success: true, ...result };
  };

  actOnLeReapplyApproval = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const role = (req as UserRequest).user.role as string;
    const { eventId } = req.params;
    const { action, comment } = req.body as { action: string; comment?: string };
    if (!["APPROVE", "REJECT"].includes(action)) {
      throw new ErrorHandler("action must be APPROVE or REJECT", 400);
    }
    return this.candidateLeReapplyService.actOnLeReapplyApproval(
      eventId, action as "APPROVE" | "REJECT", userId, role, comment,
    );
  };

  getLeReapplyHistoryForApprover = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { page, limit, search } = req.query;
    return this.candidateLeReapplyService.getLeReapplyHistoryForApprover(userId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      search: search as string | undefined,
    });
  };

  cancelLeReapplyEvent = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { eventId } = req.params;
    return this.candidateLeReapplyService.cancelLeReapplyEvent(eventId, userId);
  };

  reapplyLeReapplyEvent = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { eventId } = req.params;
    const { newCommencementDate, contractPeriodYears } = req.body;
    const payload =
      newCommencementDate && contractPeriodYears
        ? { newCommencementDate, contractPeriodYears: Number(contractPeriodYears) as 1 | 2 | 3 }
        : undefined;
    return this.candidateLeReapplyService.reapplyLeReapplyEvent(eventId, userId, payload);
  };

  /* -------------------------------------------------------------------------- */
  /*                     RE-ONBOARDING APPROVAL WORKFLOW                        */
  /* -------------------------------------------------------------------------- */

  submitReOnboarding = async (req: Request, _res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const { candidateId } = req.params;
    const { reason } = req.body as { reason: string };
    return this.candidateReOnboardingService.submitReOnboarding(
      candidateId,
      userId,
      reason,
      role as string,
    );
  };

  getReOnboardingEventsByDivision = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit as string) || 10));
    const search = (req.query.search as string) || undefined;
    const result = await this.candidateReOnboardingService.getReOnboardingEventsByDivision(
      userId, { page, limit, search },
    );
    return { success: true, ...result };
  };

  getReOnboardingApprovalEvents = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const role = (req as UserRequest).user.role as string;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit as string) || 10));
    const search = (req.query.search as string) || undefined;
    const result = await this.candidateReOnboardingService.getReOnboardingEventsForApproval(
      userId, role, { page, limit, search },
    );
    return { success: true, ...result };
  };

  actOnReOnboardingApproval = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const role = (req as UserRequest).user.role as string;
    const { eventId } = req.params;
    const { action, comment } = req.body as { action: "APPROVE" | "REJECT"; comment?: string };
    return this.candidateReOnboardingService.actOnReOnboardingApproval(
      eventId, action, userId, role, comment,
    );
  };

  getReOnboardingHistory = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit as string) || 10));
    const search = (req.query.search as string) || undefined;
    const result = await this.candidateReOnboardingService.getReOnboardingHistory(
      userId, { page, limit, search },
    );
    return { success: true, ...result };
  };

  /* -------------------------------------------------------------------------- */
  /*              CANCEL / WITHDRAW DIVISION HEAD APPROVAL WORKFLOW             */
  /* -------------------------------------------------------------------------- */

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
    return this.candidateService.actOnCancelOrWithdrawApproval(
      requestId,
      action,
      { id: userId, role: role as Role },
      comment,
    );
  };

  /* -------------------------------------------------------------------------- */
  /*                       PCEC COVER LETTER APPROVAL                           */
  /* -------------------------------------------------------------------------- */

  // ── Department & Designation Management (Super Admin only) ──────────────────

  createDepartment = async (req: Request, res: Response) => {
    const { name } = req.body;

    const department = await this.departmentService.createDepartment(name);

    return {
      success: true,
      message: "Department created successfully",
      data: {
        id: department.id,
        name: department.name,
        designations: [],
      },
    };
  };

  createDesignation = async (req: Request, _res: Response) => {
    const { departmentId } = req.params;
    const { title, level } = req.body;

    const designation = await this.departmentService.createDesignation({
      title,
      level,
      departmentId,
    });

    return {
      success: true,
      message: "Designation created successfully",
      data: designation,
    };
  };

  updateDesignation = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { title, level } = req.body;

    const designation = await this.departmentService.updateDesignation(id, {
      title,
      level,
    });

    return {
      success: true,
      message: "Designation updated successfully",
      data: designation,
    };
  };

  deleteDesignation = async (req: Request, _res: Response) => {
    const { id } = req.params;

    await this.departmentService.deleteDesignation(id);

    return {
      success: true,
      message: "Designation deleted successfully",
    };
  };

  getPcecApprovals = async (req: Request, _res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const { status, page, limit, search } = req.query as {
      status?: string;
      page?: string;
      limit?: string;
      search?: string;
    };
    const result = await this.divisionService.getPcecApprovals(
      userId,
      status as any,
      page ? Math.max(1, parseInt(page, 10)) : 1,
      limit ? Math.min(100, Math.max(1, parseInt(limit, 10))) : 10,
      search,
      role,
    );
    return { success: true, ...result };
  };

  approvePcecCoverLetter = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);
    const { id: reviewedBy } = (req as UserRequest).user;
    const result = await this.divisionService.approvePcecCoverLetter(candidateId, reviewedBy);
    return { success: true, message: "PCEC cover letter approved", data: result };
  };

  rejectPcecCoverLetter = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);
    const user = (req as UserRequest).user;
    const { notes } = req.body as { notes?: string };
    const result = await this.divisionService.rejectPcecCoverLetter(candidateId, user, notes);
    return { success: true, message: "PCEC cover letter rejected", data: result };
  };

  holdPcecCoverLetter = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) {
      throw new ErrorHandler("candidateId is required", 400);
    }
    const user = (req as UserRequest).user;
    const result = await this.divisionService.holdPcecCoverLetter(candidateId, user);
    return {
      success: true,
      message: "Candidate put on hold successfully",
      data: result,
    };
  };


resumePcecCoverLetter = async (req: Request, _res: Response) => {
  const { candidateId } = req.params;

  if (!candidateId) {
    throw new ErrorHandler("candidateId is required", 400);
  }

  const result = await this.divisionService.resumePcecCoverLetter(
    candidateId,
  );

  return {
    success: true,
    message: "Candidate resumed successfully",
    data: result,
  };
};

  requestPcecResubmission = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);
    const user = (req as UserRequest).user;
    const { reason } = req.body as { reason: string };
    const result = await this.divisionService.requestPcecResubmission(candidateId, user, reason);
    return { success: true, ...result };
  };

  reviewPcecResubmissionDivHead = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);
    const user = (req as UserRequest).user;
    const { action, notes } = req.body as { action: "APPROVE" | "REJECT"; notes?: string };
    if (!action) throw new ErrorHandler("action ('APPROVE' | 'REJECT') is required", 400);
    const result = await this.divisionService.reviewPcecResubmissionDivHead(candidateId, user, action, notes);
    return { success: true, ...result };
  };

  reviewPcecResubmissionVisaHead = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);
    const user = (req as UserRequest).user;
    const { action, notes } = req.body as { action: "APPROVE" | "REJECT"; notes?: string };
    if (!action) throw new ErrorHandler("action ('APPROVE' | 'REJECT') is required", 400);
    const result = await this.divisionService.reviewPcecResubmissionVisaHead(candidateId, user, action, notes);
    return { success: true, ...result };
  };

  resubmitPcecByDivisionEr = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);
    const user = (req as UserRequest).user;
    const { commencementDate, notes } = req.body as { commencementDate?: string; notes?: string };
    const result = await this.divisionService.resubmitPcecByDivisionEr(candidateId, user, { commencementDate, notes });
    return { success: true, ...result };
  };

  finalApprovePcecResubmissionDivHead = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);
    const user = (req as UserRequest).user;
    const { notes } = req.body as { notes?: string };
    const result = await this.divisionService.finalApprovePcecResubmissionDivHead(candidateId, user, notes);
    return { success: true, ...result };
  };

  getWorkOrderResubmissions = async (req: Request, _res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const data = await this.divisionService.getWorkOrderResubmissions(userId, role);
    return { success: true, data };
  };

  reviewWorkOrderResubmission = async (req: Request, _res: Response) => {
    const { resubmissionId } = req.params;
    if (!resubmissionId) throw new ErrorHandler("resubmissionId is required", 400);
    const user = (req as UserRequest).user;
    const { action, notes } = req.body as { action: "APPROVE" | "REJECT"; notes?: string };
    if (!action) throw new ErrorHandler("action ('APPROVE' | 'REJECT') is required", 400);
    const data = await this.divisionService.reviewWorkOrderResubmission(resubmissionId, user, action, notes);
    return { success: true, data };
  };

  getMatchingOpenDieBatchesForResubmission = async (req: Request, _res: Response) => {
    const { resubmissionId } = req.params;
    if (!resubmissionId) throw new ErrorHandler("resubmissionId is required", 400);
    const data = await this.divisionService.getMatchingOpenDieBatchesForResubmission(resubmissionId);
    return { success: true, data };
  };

  submitWoResubmissionUnder60 = async (req: Request, _res: Response) => {
    const { resubmissionId } = req.params;
    if (!resubmissionId) throw new ErrorHandler("resubmissionId is required", 400);
    const user = (req as UserRequest).user;
    const { targetDieBatchId } = req.body as { targetDieBatchId: string };
    if (!targetDieBatchId) throw new ErrorHandler("targetDieBatchId is required", 400);
    const data = await this.divisionService.submitWoResubmissionUnder60(resubmissionId, targetDieBatchId, user);
    return { success: true, data };
  };

  submitWoResubmissionOver60 = async (req: Request, _res: Response) => {
    const { resubmissionId } = req.params;
    if (!resubmissionId) throw new ErrorHandler("resubmissionId is required", 400);
    const user = (req as UserRequest).user;
    const { newCommencementDate, notes } = req.body as { newCommencementDate: string; notes?: string };
    const data = await this.divisionService.submitWoResubmissionOver60(resubmissionId, newCommencementDate, notes, user);
    return { success: true, data };
  };

  initiateStage2WoResubmission = async (req: Request, _res: Response) => {
    const { resubmissionId } = req.params;
    if (!resubmissionId) throw new ErrorHandler("resubmissionId is required", 400);
    const user = (req as UserRequest).user;
    const { reason } = req.body as { reason: string };
    const data = await this.divisionService.initiateStage2WoResubmission(resubmissionId, reason, user);
    return { success: true, data };
  };

  generateWoResubmissionOver60Letter = async (req: Request, _res: Response) => {
    const { resubmissionId } = req.params;
    if (!resubmissionId) throw new ErrorHandler("resubmissionId is required", 400);
    const { type } = req.body as { type: "CONTRACT" | "RECOMMENDATION" };
    if (type !== "CONTRACT" && type !== "RECOMMENDATION") {
      throw new ErrorHandler("type must be 'CONTRACT' or 'RECOMMENDATION'", 400);
    }
    const data = await this.divisionService.generateWoResubmissionOver60Letter(resubmissionId, type);
    return { success: true, data };
  };

  proceedWoResubmissionOver60ToLe = async (req: Request, _res: Response) => {
    const { resubmissionId } = req.params;
    if (!resubmissionId) throw new ErrorHandler("resubmissionId is required", 400);
    const user = (req as UserRequest).user;
    const data = await this.divisionService.proceedWoResubmissionOver60ToLe(resubmissionId, user);
    return { success: true, data };
  };


  downloadBulkCandidateTemplate = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const buffer = await this.bulkCandidateExcelService.generateTemplate(userId);
    const date = new Date().toISOString().slice(0, 10);
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="bulk_candidate_template_${date}.xlsx"`,
    );
    res.send(buffer);
  };

  parseBulkCandidateExcel = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const file = req.file;
    if (!file?.buffer?.length) {
      throw new ErrorHandler("Excel file is required", 400);
    }
    const result = await this.bulkCandidateExcelService.parseUploadedFile(
      file.buffer,
      userId,
    );
    return { success: true, data: result };
  };

  getPoliceClearanceDocuments = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);
    const result = await this.divisionService.getPoliceClearanceDocuments(userId, candidateId);
    return { success: true, data: result };
  };

  uploadPoliceClearance = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { candidateId } = req.params;
    const file = req.file;
    if (!candidateId) throw new ErrorHandler("candidateId is required", 400);
    if (!file) throw new ErrorHandler("File is required", 400);
    const { visaImmigrationId } = req.body as { visaImmigrationId?: string };
    const result = await this.divisionService.uploadPoliceClearance(
      userId,
      candidateId,
      file,
      visaImmigrationId || undefined,
    );
    return { success: true, message: "Police clearance uploaded", data: result };
  };

  approvePoliceClearance = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { documentId } = req.params;
    if (!documentId) throw new ErrorHandler("documentId is required", 400);
    const result = await this.divisionService.approvePoliceClearance(userId, documentId);
    return { success: true, message: "Police clearance approved", data: result };
  };

  rejectPoliceClearance = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { documentId } = req.params;
    if (!documentId) throw new ErrorHandler("documentId is required", 400);
    const { notes } = req.body as { notes?: string };
    const result = await this.divisionService.rejectPoliceClearance(userId, documentId, notes);
    return { success: true, message: "Police clearance rejected", data: result };
  };

  getPoliceClearanceCandidates = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { page, limit, search, status } = req.query as {
      page?: string;
      limit?: string;
      search?: string;
      status?: string;
    };
    const result = await this.divisionService.getPoliceClearanceCandidates(
      userId,
      page ? Math.max(1, parseInt(page, 10)) : 1,
      limit ? Math.min(100, Math.max(1, parseInt(limit, 10))) : 10,
      search,
      status === "approved" ? "approved" : "missing",
    );
    return { success: true, ...result };
  };
}
