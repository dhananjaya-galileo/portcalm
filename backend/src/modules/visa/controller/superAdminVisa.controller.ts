import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { SuperAdminVisaService } from "../services/superAdminVisa.service";

export class SuperAdminVisaController extends BaseController {
  private service = new SuperAdminVisaService();

  getDashboardSummary = async (_req: Request, _res: Response) => {
    const summary = await this.service.getDashboardSummary();
    return {
      success: true,
      data: summary,
    };
  };

  getAllCandidates = async (req: Request, _res: Response) => {
    const status = req.query.status as "PENDING" | "APPROVED" | undefined;
    const stageFilter = (req.query.stageFilter as string)?.trim() || undefined;
    const data = await this.service.getAllCandidates(
      status === "PENDING" || status === "APPROVED" ? status : undefined,
      stageFilter,
    );
    return {
      success: true,
      data,
    };
  };

  getAutoRejectedCandidates = async (req: Request, _res: Response) => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 10));
    const search = (req.query.search as string)?.trim() || undefined;
    const statusParam = req.query.status as string | undefined;
    const status =
      statusParam === "CANCELLED" || statusParam === "ALL" ? statusParam : "REJECTED";
    const result = await this.service.getAutoRejectedCandidates({ page, limit, search, status });
    return { success: true, ...result };
  };

  reopenAutoRejectedCandidate = async (req: Request, _res: Response) => {
    const { formId } = req.params;
    const actedBy = req.user.id;
    await this.service.reopenAutoRejectedCandidate(formId, actedBy);
    return { success: true, message: "Form reopened successfully." };
  };
}
