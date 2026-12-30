import { Request, Response } from "express";
import { CandidateService } from "../services/candidate.service";
import { BaseController } from "../../../core/BaseController";
// import { ApprovalWorkflowService } from "../services/approvalWorkflow.service";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { UserRequest } from "../../../types/express";
import { ApprovalAction } from "../../../../prisma/generated/prisma/enums";
import { Role } from "../../../config/roles";
import { SeniorManagerHrService } from "../services/seniorManagerHr.service";
import { GmService } from "../services/gm.service";
import { SubDivisionBulkUpdateDto } from "../validators/subDivisionBulkUpdate.schema";
import { adminService } from "../../user/services/admin.service";
import { ExecutiveService } from "../services/executive.service";
import { DivisionDashboardStatsService } from "../services/divisionDashboardStats.service";
import type { DivisionDashboardStatsQueryInput } from "../validators/divisionDashboardStats.schema";
import { emitSidebarStatsUpdate } from "../../../socket/socket";

export class ExecutiveController extends BaseController {
  private candidateService = new CandidateService();
  private executiveService = new ExecutiveService();
  private seniorManagerHrService = new SeniorManagerHrService();
  private gmService = new GmService();
  private dashboardStatsService = new DivisionDashboardStatsService();

  /** GET executive dashboard stats (day / month / year) for the user's role */
  getDashboardStats = async (req: Request, res: Response) => {
    const { role } = (req as UserRequest).user;
    const data = await this.dashboardStatsService.getExecutiveDashboardStats(
      role,
      req.query as DivisionDashboardStatsQueryInput,
    );
    return { success: true, data };
  };

  getAllCandidates = async (req: Request, _res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const status = req.query.status as ApprovalAction | undefined; // PENDING , APPROVED, REVERTED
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

    const page = req.query.page
      ? parseInt(String(req.query.page), 10)
      : undefined;
    const limit = req.query.limit
      ? parseInt(String(req.query.limit), 10)
      : undefined;
    const search = (req.query.search as string) ?? undefined;
    const employmentType = (req.query.employmentType as string) ?? undefined;
    const divisionCode = (req.query.divisionCode as string) ?? undefined;
    const subdivisionCode = (req.query.subdivisionCode as string) ?? undefined;
    const isExpat = req.query.isExpat as "LOCAL" | "EXPAT" | "all" | undefined;
    const formStatus = (req.query.formStatus as string) ?? undefined;
    const pendingAtRole = (req.query.pendingAtRole as string) ?? undefined;

    // Created date range (day / month filter) — validated ISO date strings from the client.
    const parseDateParam = (value: unknown): Date | undefined => {
      if (!value) return undefined;
      const date = new Date(String(value));
      return Number.isNaN(date.getTime()) ? undefined : date;
    };
    const createdFrom = parseDateParam(req.query.createdFrom);
    const createdTo = parseDateParam(req.query.createdTo);

    // Clicked an executive stat card: only the candidates behind it.
    const statsCard = req.query.statsCard as string | undefined;
    const statsDate = req.query.statsDate as string | undefined;
    const onlyIds =
      (role === Role.GENERAL_HR_MANAGER ||
        role === Role.COO ||
        role === Role.SENIOR_MANAGER_HR) &&
      statsCard &&
      statsDate
        ? await this.dashboardStatsService.getExecutiveCardCandidateIds(role, statsCard, statsDate)
        : undefined;

    const options =
      onlyIds ||
      page != null ||
        limit != null ||
        search ||
        employmentType ||
        divisionCode ||
        subdivisionCode ||
        isExpat ||
        formStatus ||
        pendingAtRole ||
        createdFrom ||
        createdTo
        ? {
          page,
          limit,
          search,
          employmentType,
          divisionCode,
          subdivisionCode,
          isExpat,
          status: formStatus,
          pendingAtRole,
          createdFrom,
          createdTo,
          onlyIds,
        }
        : undefined;

    // All executives see all candidates (full data access)
    if (
      role === Role.SENIOR_MANAGER_HR ||
      role === Role.GM ||
      role === Role.CEO ||
      role === Role.COO ||
      role === Role.GENERAL_HR_MANAGER
    ) {
      const result = await this.executiveService.getAllCandidates(
        userId,
        role,
        status,
        options,
      );

      // From a stat card the list can mix candidates still waiting at this step
      // with ones that have moved on; flag the waiting ones (same rule as the
      // Pending list) so only they can be selected for bulk actions.
      if (onlyIds && !Array.isArray(result) && result.data.length > 0) {
        const pageIds = result.data.map((c) => String(c.id));
        const pending = await this.executiveService.getAllCandidates(
          userId,
          role,
          ApprovalAction.PENDING,
          { page: 1, limit: pageIds.length, onlyIds: pageIds },
        );
        const pendingRows = Array.isArray(pending) ? pending : pending.data;
        const pendingIds = new Set(pendingRows.map((c) => String(c.id)));
        result.data = result.data.map((c) => ({
          ...c,
          pendingAtYourStep: pendingIds.has(String(c.id)),
        }));
      }

      if (Array.isArray(result)) {
        return { success: true, data: result };
      }
      return {
        success: true,
        data: result.data,
        pagination: result.pagination,
        filterOptions: result.filterOptions,
      };
    }
    throw new ErrorHandler(
      "Forbidden: this API is for executive roles only",
      403,
    );
  };

  getAllDivisions = async (req: Request, _res: Response) => {
    const { id: userId, role: _role, email: _email } = (req as UserRequest).user;
    const divisions = await this.seniorManagerHrService.getAllDivisions(userId);
    return {
      success: true,
      data: divisions,
    };
  };

  getSubDivisionsByDivision = async (req: Request, _res: Response) => {
    const productCode = req.query.productCode as string;
    if (!productCode) return { success: false, data: [] };
    const subdivisions = await this.seniorManagerHrService.getSubDivisionsByDivision(productCode);
    return { success: true, data: subdivisions };
  };

  bulkUpdateSubDivisions = async (req: Request, _res: Response) => {
    const { id: userId, role: _role } = (req as UserRequest).user;
    const dto = req.body as SubDivisionBulkUpdateDto;

    const result = await this.seniorManagerHrService.bulkUpdateSubDivisions(
      userId,
      dto,
    );

    return {
      success: result.success,
      message: result.success
        ? `Successfully updated ${result.totalUpdated} subdivision(s)`
        : `Completed with ${result.failed.length} failure(s)`,
      data: result,
    };
  };

  getDivisionById = async (req: Request) => {
    const { id } = req.params;
    const division = await this.seniorManagerHrService.getDivisionById(id);

    return {
      message: "Division fetched successfully",
      data: division,
    };
  };

  /**
   * Executive dashboard summary: counts and recent activity for SENIOR_MANAGER_HR, GM, CEO, and SUPER_ADMIN.
   */
  getDashboardSummary = async (req: Request, _res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    if (
      role !== Role.SENIOR_MANAGER_HR &&
      role !== Role.GM &&
      role !== Role.CEO &&
      role !== Role.SUPER_ADMIN &&
      role !== Role.COO &&
      role !== Role.GENERAL_HR_MANAGER
    ) {
      throw new ErrorHandler(
        "Forbidden: this API is for executive roles only",
        403,
      );
    }

    // Role-scoped counts so stats cards match the candidate list (total, pending, approved, reverted)
    const [counts, adminSummary] = await Promise.all([
      this.executiveService.getDashboardCounts(userId, role),
      adminService.getDashboardSummary(),
    ]);
    return {
      success: true,
      data: {
        counts: {
          total: counts.total,
          pending: counts.pending,
          approved: counts.approved,
          reverted: counts.reverted,
          ...(counts.smHrPending !== undefined && { smHrPending: counts.smHrPending }),
          ...(counts.gmPending !== undefined && { gmPending: counts.gmPending }),
        },
        recentActivity: adminSummary.recentActivity,
        lastUpdated: adminSummary.lastUpdated,
      },
    };
  };

  getUsersByRole = async (req: Request) => {
    const { role } = req.params;
    // console.log(role);
    const users = await this.seniorManagerHrService.getUsersByRole(role);

    return {
      success: true,
      message: "Users fetched successfully",
      data: users,
    };
  };

  getSidebarStats = async (req: Request, _res: Response) => {
    const { role } = (req as UserRequest).user;
    let data = {};

    if (role === Role.SENIOR_MANAGER_HR || role === Role.GENERAL_HR_MANAGER) {
      data = await this.seniorManagerHrService.getSidebarStats();
    } else if (role === Role.GM || role === Role.CEO || role === Role.COO) {
      const { id: userId } = (req as UserRequest).user;
      data = await this.executiveService.getSidebarStats(userId, role);
    }

    // 📊 Broadcast live updates to all executives
    emitSidebarStatsUpdate([Role.GM, Role.CEO, Role.COO, Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER], data);

    return {
      success: true,
      data,
    };
  };
}
