import { Request } from "express";
import { FinanceService } from "../services/finance.service";
import { FinanceHeadDashboardService } from "../services/financeHeadDashboard.service";

export class FinanceController {
  private static financeService = new FinanceService();
  private static dashboardService = new FinanceHeadDashboardService();

  /**
   * Create Division
   */
  public static async createDivision(req: Request) {
    const { company, subDivisions, feeConfiguration } = req.body;

    const division = await this.financeService.createDivision(
      company,
      subDivisions,
      feeConfiguration,
      req
    );

    return {
      message: "Division created successfully",
      data: division,
    };
  }

  public static async getDivisions(req: Request) {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize as string) || 10));

    const { data, total } = await this.financeService.getDivisions(req);

    return {
      message: "Divisions fetched successfully",
      data,
      pagination: {
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  public static async getDivisionById(req: Request) {
    const { id } = req.params;
    const division = await this.financeService.getDivisionById(id);

    return {
      message: "Division fetched successfully",
      data: division,
    };
  }

  public static async getUsersByRole(req: Request) {
    const { role } = req.params;
    console.log(role);
    const users = await this.financeService.getUsersByRole(role);

    return {
      success: true,
      message: "Users fetched successfully",
      data: users,
    };
  }

  public static async addSubDivision(req: Request) {
    const subDivision = await this.financeService.addSubDivision(
      req.params.id,
      req.body
    );
    return {
      success: true,
      message: "Sub-division created successfully",
      data: subDivision,
    };
  }

  public static async updateDivision(req: Request) {
    const { id } = req.params;
    const data = req.body;
    // console.log(req.body);
    const division = await this.financeService.updateDivision(id, data);
    return {
      success: true,
      message: "Division updated successfully",
      data: division,
    };
  }

  /**
   * Finance Head dashboard summary: petty cash counts, ledger balance, divisions, FX rate, recent activity.
   */
  public static async getDashboardSummary(_req: Request) {
    const summary = await this.dashboardService.getDashboardSummary();
    return {
      success: true,
      data: summary,
    };
  }

  public static async getSidebarStats(_req: Request) {
    const data = await this.dashboardService.getSidebarStats();
    return {
      success: true,
      data,
    };
  }
}
