import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { AuditService } from "../services/audit.service";
import { BrevoEmailLogService } from "../services/brevoEmailLog.service";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

export class AuditController extends BaseController {
  private auditService = new AuditService();
  private brevoEmailLogService = new BrevoEmailLogService();

  getEmailLogs = async (req: Request, _res: Response) => {
    const offset = Math.max(0, parseInt(req.query.offset as string) || 0);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const email = (req.query.email as string)?.trim() || undefined;
    const event = (req.query.event as string)?.trim() || undefined;
    const startDate = (req.query.startDate as string)?.trim() || undefined;
    const endDate = (req.query.endDate as string)?.trim() || undefined;

    const result = await this.brevoEmailLogService.getEmailLogs({
      offset,
      limit,
      email,
      event,
      startDate,
      endDate,
    });

    return {
      success: true,
      message: "Email logs fetched successfully",
      ...result,
    };
  };

  getEmailLogContent = async (req: Request, _res: Response) => {
    const { messageId } = req.params;
    const data = await this.brevoEmailLogService.getEmailContent(messageId);
    return {
      success: true,
      message: "Email content fetched successfully",
      data,
    };
  };

  getLogs = async (req: Request, _res: Response) => {
    const result = await this.auditService.getLogs(req.query as any);
    return {
      success: true,
      message: "Audit logs fetched successfully",
      ...result,
    };
  };

  getLogById = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const log = await this.auditService.getLogById(id);
    return {
      success: true,
      message: "Audit log fetched successfully",
      data: log,
    };
  };

  getEmails = async (req: Request, _res: Response) => {
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const emails = await this.auditService.getDistinctEmails(search);
    return {
      success: true,
      message: "Audit log emails fetched successfully",
      data: emails,
    };
  };

  getUserTimeline = async (req: Request, _res: Response) => {
    const email = typeof req.query.email === "string" ? req.query.email.trim() : "";
    if (!email) {
      throw new ErrorHandler("email query param is required", 400);
    }
    const data = await this.auditService.getUserTimeline(email);
    if (!data) {
      throw new ErrorHandler("User not found", 404);
    }
    return {
      success: true,
      message: "User timeline fetched successfully",
      data,
    };
  };

  getLastLogins = async (req: Request, _res: Response) => {
    const result = await this.auditService.getLastLogins(req.query as any);
    return {
      success: true,
      message: "Last logins fetched successfully",
      ...result,
    };
  };

  getLoginHistory = async (req: Request, _res: Response) => {
    const userId = typeof req.query.userId === "string" ? req.query.userId.trim() : "";
    if (!userId) {
      throw new ErrorHandler("userId query param is required", 400);
    }
    const result = await this.auditService.getLoginHistory({
      userId,
      page: req.query.page as string | undefined,
      limit: req.query.limit as string | undefined,
    });
    return {
      success: true,
      message: "Login history fetched successfully",
      ...result,
    };
  };

  getStats = async (req: Request, _res: Response) => {
    const stats = await this.auditService.getStats(req.query as any);
    return {
      success: true,
      message: "Audit log statistics fetched successfully",
      data: stats,
    };
  };
}
