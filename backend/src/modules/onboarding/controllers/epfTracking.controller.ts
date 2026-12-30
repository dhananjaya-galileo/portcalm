import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { sendHrMasterExcel } from "../utils/hrMasterExportQuery.utils";
import { EpfTrackingService } from "../services/epfTracking.service";
import { EpfItem } from "../utils/epfTracking";
import {
  EpfTrackingReportQuery,
  EpfTrackingSettingsInput,
} from "../validators/epfTracking.schema";

/** HRBP dashboard EPF / ETF tracking. */
export class EpfTrackingController extends BaseController {
  private service = new EpfTrackingService();

  getReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getReport(
      userId,
      req.query as unknown as EpfTrackingReportQuery,
    );
    return this.sendSuccess(res, result, "EPF tracking fetched successfully");
  };

  exportReport = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const query = req.query as unknown as EpfTrackingReportQuery;
    const buffer = await this.service.exportReport(userId, query);
    const filename = `epf_tracking_${new Date().toISOString().slice(0, 10)}`;
    if (query.format === "pdf") {
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}.pdf"`);
      return res.send(buffer);
    }
    return sendHrMasterExcel(res, buffer, `${filename}.xlsx`);
  };

  setItem = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.setItem(
      userId,
      req.params.employeeId,
      req.params.item as EpfItem,
      (req.body as { done: boolean }).done,
    );
    return this.sendSuccess(res, result, result.done ? "Marked as completed" : "Marked as pending");
  };

  getSettings = async (_req: Request, res: Response) => {
    const result = await this.service.getSettings();
    return this.sendSuccess(res, result, "EPF tracking settings fetched successfully");
  };

  updateSettings = async (req: Request, res: Response) => {
    const result = await this.service.updateSettings(req.body as EpfTrackingSettingsInput);
    return this.sendSuccess(res, result, "EPF tracking settings updated successfully");
  };
}
