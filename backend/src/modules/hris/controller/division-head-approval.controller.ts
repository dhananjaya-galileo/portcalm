import { Request, Response } from "express";
import { DivisionHeadApprovalService } from "../services/division-head-approval.service";
import { emitSidebarStatsUpdate } from "../../../socket/socket";
import { Role } from "../../../config/roles";
import { DivisionDashboardStatsService } from "../../onboarding/services/divisionDashboardStats.service";
import type { DivisionDashboardStatsQueryInput } from "../../onboarding/validators/divisionDashboardStats.schema";

export class DivisionHeadApprovalController {
  private service = new DivisionHeadApprovalService();
  private dashboardStatsService = new DivisionDashboardStatsService();

  /** Clicked an HR Manager / HR Ops stat card: the requests behind that card + day.
   *  These lists also serve other roles, which have no such cards. */
  private getStatsCardIds = async (req: Request) => {
    const user = (req as any).user;
    const statsCard = req.query.statsCard as string | undefined;
    const statsDate = req.query.statsDate as string | undefined;
    if (!statsCard || !statsDate) return undefined;
    if (user?.role === Role.HRBP) {
      return this.dashboardStatsService.getHrbpCardIds(
        user.id,
        statsCard,
        statsDate,
        {
          divisionCode: req.query.statsDivisionCode as string | undefined,
          subdivisionCode: req.query.statsSubdivisionCode as string | undefined,
        },
      );
    }
    if (user?.role === Role.HR_OPS) {
      return this.dashboardStatsService.getHrOpsCardIds(
        user.id,
        statsCard,
        statsDate,
      );
    }
    if (user?.role !== Role.HR_MANAGER) return undefined;
    return this.dashboardStatsService.getHrManagerCardIds(
      user.id,
      statsCard,
      statsDate,
    );
  };

  /** GET HR Ops dashboard stats: day / month / year counts */
  getHrOpsDashboardStats = async (req: Request, _res: Response) => {
    const user = (req as any).user;
    const data = await this.dashboardStatsService.getHrOpsDashboardStats(
      user?.id,
      req.query as DivisionDashboardStatsQueryInput,
    );
    return { success: true, data };
  };

  /** GET HR Manager dashboard stats: day / month / year counts */
  getHrManagerDashboardStats = async (req: Request, _res: Response) => {
    const user = (req as any).user;
    const data = await this.dashboardStatsService.getHrManagerDashboardStats(
      user?.id,
      req.query as DivisionDashboardStatsQueryInput,
    );
    return { success: true, data };
  };

  getDashboard = async (req: Request, _res: Response) => {
    const user = (req as any).user;
    const data = await this.service.getDashboard(user?.id, user?.role);

    return {
      success: true,
      message: "Dashboard fetched successfully",
      data,
    };
  };

  getPendingReviews = async (req: Request, _res: Response) => {
    const user = (req as any).user;
    const page = req.query.page ? Number(req.query.page) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const search = (req.query.search as string) || undefined;
    const rating = req.query.rating ? Number(req.query.rating) : undefined;
    const reviewPeriod = (req.query.reviewPeriod as string) || undefined;

    const result = await this.service.getPendingReviews({
      ids: await this.getStatsCardIds(req),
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
      message: "Pending reviews fetched successfully",
      data: result.data,
      ...(result.pagination && { pagination: result.pagination }),
    };
  };

  getPendingPIPs = async (req: Request, _res: Response) => {
    const user = (req as any).user;
    const page = req.query.page ? Number(req.query.page) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const search = (req.query.search as string) || undefined;

    const result = await this.service.getPendingPIPs({
      ids: await this.getStatsCardIds(req),
      page,
      limit,
      search,
      userId: user?.id,
      role: user?.role,
    });

    return {
      success: true,
      message: "Pending PIPs fetched successfully",
      data: result.data,
      ...(result.pagination && { pagination: result.pagination }),
    };
  };

  getPendingConfirmations = async (req: Request, _res: Response) => {
    const user = (req as any).user;
    const page = req.query.page ? Number(req.query.page) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const search = (req.query.search as string) || undefined;

    const result = await this.service.getPendingConfirmations({
      ids: await this.getStatsCardIds(req),
      page,
      limit,
      search,
      userId: user?.id,
      role: user?.role,
    });

    return {
      success: true,
      message: "Pending confirmations fetched successfully",
      data: result.data,
      ...(result.pagination && { pagination: result.pagination }),
    };
  };

  /** GET /sidebar-stats — count-only query, safe to call on every page load */
  getSidebarStats = async (req: Request, _res: Response) => {
    const user = (req as any).user;
    try {
      const data = await this.service.getSidebarStats(user?.id, user?.role);

      // 📊 Broadcast stats to all roles with HRIS badge visibility
      emitSidebarStatsUpdate([Role.HR_MANAGER, Role.HR_OPS, Role.DIVISION_HEAD, Role.ONBOARDING_REVIEWER, Role.DIVISION_ER], data);

      return {
        success: true,
        data,
      };
    } catch (err) {
      console.error("getSidebarStats error:", err);
      return {
        success: true,
        data: {
          pendingReviews: 0,
          pendingPips: 0,
          pendingConfirmations: 0,
          pendingOffers: 0,
        },
      };
    }
  };
}