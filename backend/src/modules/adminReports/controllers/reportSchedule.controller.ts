import { Request, Response } from "express";
import { reportScheduleService } from "../services/reportSchedule.service";
import { reportDeliveryService } from "../services/reportDelivery.service";
import { getEmailPipelineHealth } from "../services/emailHealth.service";

export class ReportScheduleController {
  list = async (_req: Request, res: Response) => {
    const data = await reportScheduleService.list();
    return res.status(200).json({ success: true, data });
  };

  getById = async (req: Request, res: Response) => {
    const schedule = await reportScheduleService.getById(req.params.id);
    if (!schedule) {
      return res.status(404).json({ success: false, message: "Schedule not found" });
    }
    return res.status(200).json({ success: true, data: schedule });
  };

  create = async (req: Request, res: Response) => {
    const schedule = await reportScheduleService.create(req, req.body);
    return res.status(201).json({ success: true, data: schedule });
  };

  update = async (req: Request, res: Response) => {
    const schedule = await reportScheduleService.update(req, req.params.id, req.body);
    if (!schedule) {
      return res.status(404).json({ success: false, message: "Schedule not found" });
    }
    return res.status(200).json({ success: true, data: schedule });
  };

  toggleActive = async (req: Request, res: Response) => {
    const { isActive } = req.body as { isActive: boolean };
    const schedule = await reportScheduleService.toggleActive(
      req,
      req.params.id,
      isActive,
    );
    if (!schedule) {
      return res.status(404).json({ success: false, message: "Schedule not found" });
    }
    return res.status(200).json({ success: true, data: schedule });
  };

  delete = async (req: Request, res: Response) => {
    const deleted = await reportScheduleService.delete(req, req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: "Schedule not found" });
    }
    return res.status(200).json({ success: true, message: "Schedule deleted" });
  };

  sendNow = async (req: Request, res: Response) => {
    const user = (req as Request & { user: { id: string; email: string; role: string } }).user;
    try {
      const result = await reportDeliveryService.deliverSchedule(
        req.params.id,
        {
          userId: user.id,
          userEmail: user.email,
          role: user.role,
          ip: req.ip,
        },
        { waitForDelivery: true },
      );

      if (!result.success) {
        return res.status(207).json({
          success: false,
          message: result.message,
          data: result,
        });
      }

      return res.status(200).json({
        success: true,
        message: result.message,
        data: result,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Delivery failed";
      const status = message.includes("not found") ? 404 : 500;
      return res.status(status).json({ success: false, message });
    }
  };

  getEmailHealth = async (_req: Request, res: Response) => {
    const health = await getEmailPipelineHealth();
    return res.status(200).json({ success: true, data: health });
  };
}

export const reportScheduleController = new ReportScheduleController();
