import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { sendHrMasterExcel } from "../utils/hrMasterExportQuery.utils";
import { HrbpReportsService } from "../services/hrbpReports.service";
import { HrbpExtraReportsService } from "../services/hrbpExtraReports.service";
import { HrbpExtraReportTab } from "../utils/hrbpExtraReport";
import { HrbpExtraReportQuery } from "../validators/hrbpReports.schema";
import { HrbpAgingService, HRBP_AGING_LABELS, HRBP_AGING_RULE_CATALOG } from "../services/hrbpAging.service";
import { ClientServiceAgingRulesService } from "../services/clientServiceAgingRules.service";
import {
  ClientServiceAgingQuery,
  ClientServiceAgingRulesBody,
} from "../validators/clientService.schema";

/** HRBP-specific dashboard endpoints; shared reports use ClientServiceController. */
export class HrbpReportsController extends BaseController {
  private service = new HrbpReportsService();
  private extraReports = new HrbpExtraReportsService();
  private aging = new HrbpAgingService();
  private agingRules = new ClientServiceAgingRulesService(
    HRBP_AGING_RULE_CATALOG,
    HRBP_AGING_LABELS,
  );

  getAgingReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.aging.getReport(
      userId,
      req.query as unknown as ClientServiceAgingQuery,
    );
    return this.sendSuccess(res, result, "Aging report fetched successfully");
  };

  exportAgingReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const query = req.query as unknown as ClientServiceAgingQuery;
    const buffer = await this.aging.exportReport(userId, query);
    return sendFile(res, buffer, "pending_aging", query.format);
  };

  getAgingRules = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.agingRules.getRules(userId);
    return this.sendSuccess(res, result, "Aging rules fetched successfully");
  };

  saveAgingRules = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.agingRules.saveRules(
      userId,
      req.body as ClientServiceAgingRulesBody,
    );
    return this.sendSuccess(res, result, "Aging rules saved successfully");
  };

  getScope = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getScope(userId);
    return this.sendSuccess(res, result, "HRBP scope fetched successfully");
  };

  getExtraReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.extraReports.getReport(
      userId,
      req.params.tab as HrbpExtraReportTab,
      req.query as unknown as HrbpExtraReportQuery,
    );
    return this.sendSuccess(res, result, "Report fetched successfully");
  };

  exportExtraReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const tab = req.params.tab as HrbpExtraReportTab;
    const query = req.query as unknown as HrbpExtraReportQuery;
    const buffer = await this.extraReports.exportReport(userId, tab, query);
    return sendFile(res, buffer, tab.replace(/-/g, "_"), query.format);
  };
}

/** Sends a report download as PDF or Excel with a dated filename. */
function sendFile(res: Response, buffer: Buffer, prefix: string, format: "xlsx" | "pdf") {
  const filename = `${prefix}_${new Date().toISOString().slice(0, 10)}`;
  if (format === "pdf") {
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}.pdf"`);
    return res.send(buffer);
  }
  return sendHrMasterExcel(res, buffer, `${filename}.xlsx`);
}
