import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { NotificationService } from "../services/notification.service";

export class NotificationController extends BaseController {
  private notificationService = new NotificationService();

  getUserNotifications = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;

    const data = await this.notificationService.getUserNotifications(
      user.id,
      req.query,
    );

    return {
      success: true,
      ...data,
    };
  };

  markAsRead = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const { notificationId } = req.params;

    const notification = await this.notificationService.markAsRead(
      notificationId,
      user.id,
    );

    return {
      success: true,
      notification,
    };
  };

  markAllAsRead = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;

    const markedCount = await this.notificationService.markAllAsRead(user.id);

    return {
      success: true,
      markedCount,
    };
  };

  getStats = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;

    const stats = await this.notificationService.getStats(user.id);

    return {
      success: true,
      ...stats,
    };
  };
}