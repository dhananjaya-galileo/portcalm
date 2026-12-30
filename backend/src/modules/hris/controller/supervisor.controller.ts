import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { SupervisorService } from "../services/supervisor.service";

export class SupervisorController extends BaseController {
  private supervisorService = new SupervisorService();

  /**
   * Get My Subordinates (with optional search & pagination)
   */
  getMySubordinates = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const search = (req.query.search as string) || undefined;
    const page = parseInt(String(req.query.page || 1), 10);
    const limit = parseInt(String(req.query.limit || 10), 10);

    const result = await this.supervisorService.getMySubordinatesPaginated(
      user.id,
      { search, page, limit }
    );

    return {
      success: true,
      message: "Subordinates fetched successfully",
      data: result.data,
      pagination: result.pagination,
    };
  };

  /**
   * Get Specific Subordinate Details
   */
  getSubordinateDetails = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const { employeeId } = req.params;

    const result = await this.supervisorService.getSubordinateById(user.id, employeeId);

    if (!result) {
      return {
        success: false,
        message: "Subordinate not found",
        data: null,
      };
    }

    return {
      success: true,
      message: "Subordinate details fetched successfully",
      data: result,
    };
  };

  /**
   * Get My Reviews
   */
  getMyReviews = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;

    const data = await this.supervisorService.getMyReviews(user);

    return {
      success: true,
      message: "Reviews fetched successfully",
      data,
    };
  };

  /**
   * Get My PIPs
   */
  getMyPIPs = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;

    const data = await this.supervisorService.getMyPIPs(user);

    return {
      success: true,
      message: "PIPs fetched successfully",
      data,
    };
  };

  /**
   * Get My Confirmations
   */
  getMyConfirmations = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;

    const data = await this.supervisorService.getMyConfirmations(user);

    return {
      success: true,
      message: "Confirmations fetched successfully",
      data,
    };
  };

  /**
   * Dashboard
   */
  getDashboard = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;

    const data = await this.supervisorService.getDashboard(user);

    return {
      success: true,
      message: "Dashboard fetched successfully",
      data,
    };
  };
}