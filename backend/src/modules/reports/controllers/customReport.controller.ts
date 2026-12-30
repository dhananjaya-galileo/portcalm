import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { CustomReportService } from "../services/customReport.service";
import { CustomReportDataset } from "../utils/customReportCatalog";
import {
  CustomReportExportBody,
  CustomReportRunBody,
  SavedCustomReportBody,
} from "../validators/customReport.schema";

const CONTENT_TYPES = {
  csv: "text/csv; charset=utf-8",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
} as const;

/** Safe ASCII filename stem from a report title. */
function fileStem(title: string) {
  const stem = title
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "_")
    .slice(0, 60);
  return `${stem || "custom_report"}_${new Date().toISOString().slice(0, 10)}`;
}

export class CustomReportController extends BaseController {
  private service = new CustomReportService();

  getCatalog = async (_req: Request, res: Response) => {
    return this.sendSuccess(res, this.service.getCatalog(), "Report catalog fetched successfully");
  };

  getFilterOptions = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { dataset } = req.query as unknown as { dataset: CustomReportDataset };
    const result = await this.service.getFilterOptions(userId, dataset);
    return this.sendSuccess(res, result, "Filter options fetched successfully");
  };

  run = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.run(userId, req.body as CustomReportRunBody);
    return this.sendSuccess(res, result, "Report generated successfully");
  };

  export = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const body = req.body as CustomReportExportBody;
    const { buffer, title } = await this.service.export(userId, body);
    res.setHeader("Content-Type", CONTENT_TYPES[body.format]);
    res.setHeader("Content-Disposition", `attachment; filename="${fileStem(title)}.${body.format}"`);
    return res.send(buffer);
  };

  listSaved = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.listSaved(userId);
    return this.sendSuccess(res, result, "Saved reports fetched successfully");
  };

  getSaved = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getSaved(userId, req.params.id as string);
    return this.sendSuccess(res, result, "Saved report fetched successfully");
  };

  createSaved = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.createSaved(userId, req.body as SavedCustomReportBody);
    return this.sendSuccess(res, result, "Report saved successfully", 201);
  };

  updateSaved = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.updateSaved(
      userId,
      req.params.id as string,
      req.body as SavedCustomReportBody,
    );
    return this.sendSuccess(res, result, "Report updated successfully");
  };

  deleteSaved = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    await this.service.deleteSaved(userId, req.params.id as string);
    return this.sendSuccess(res, null, "Report deleted successfully");
  };
}
