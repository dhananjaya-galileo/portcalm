import { Request, Response } from "express";
import { BillingAuditLogQueryService } from "../services/billingAuditLog.query.service";

export class BillingAuditLogController {
  private billingAuditLogQueryService = new BillingAuditLogQueryService();

  /**
   * GET /billing/audit-logs/:id/report-snapshot-rows
   * ?tab=employee|dependents&page=&limit=
   */
  getReportSnapshotRows = async (req: Request, _res: Response) => {
    const { tab, page, limit } = req.query as unknown as {
      tab: "employee" | "dependents";
      page: number;
      limit: number;
    };
    const result = await this.billingAuditLogQueryService.getReportSnapshotRows(req.params.id, tab, page, limit);
    return { success: true, ...result };
  };
}
