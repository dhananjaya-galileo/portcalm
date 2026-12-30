import { Request, Response } from "express";
import { revenueReportEmailService } from "../services/revenueReportEmail.service";

export class RevenueReportEmailController {
  getSettings = async (_req: Request, res: Response) => {
    const data = await revenueReportEmailService.getSettings();
    res.status(200).json({ success: true, data });
  };

  updateSettings = async (req: Request, res: Response) => {
    const data = await revenueReportEmailService.updateSettings(req.body, (req as any).user.id);
    res.status(200).json({ success: true, data, message: "Revenue report email settings saved" });
  };

  searchUsers = async (req: Request, res: Response) => {
    const data = await revenueReportEmailService.searchUsers(req.query.search as string | undefined);
    res.status(200).json({ success: true, data });
  };

  sendNow = async (req: Request, res: Response) => {
    const data = await revenueReportEmailService.sendNow((req as any).user.id);
    res.status(200).json({ success: data.status !== "FAILED", data });
  };
}

export const revenueReportEmailController = new RevenueReportEmailController();
