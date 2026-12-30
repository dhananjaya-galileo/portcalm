import { Request, Response } from "express";
import { UserRequest } from "../../../types/express";
import { PIPService } from "../services/pip.service";
import { prisma } from "../../../lib/prisma";

import ErrorHandler from "../../../middlewares/errorHandler.middleware";

export class PIPController {
  private service = new PIPService();

  createPIP = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const { reviewId } = req.params;
    const { behavioralIssueId, reviewId: bodyReviewId, ...body } = req.body;

    // Use reviewId from params if available, otherwise from body
    const finalReviewId = reviewId !== ":reviewId" && reviewId ? reviewId : bodyReviewId;

    // Resolve user to Employee ID
    const supervisor = await prisma.employee.findFirst({
      where: {
        email: user.email,
        isDeleted: false,
      },
    });

    if (!supervisor) {
      throw new ErrorHandler("User is not associated with any employee record", 400);
    }

    const data = await this.service.createPIP(supervisor.id, {
      ...body,
      reviewId: finalReviewId,
      behavioralIssueId
    });

    return {
      success: true,
      message: "PIP created successfully",
      data,
    };
  };

  getPipById = async (req: Request, _res: Response) => {
    const { pipId } = req.params;
    const data = await this.service.getPipById(pipId);

    if (!data) {
      throw new ErrorHandler("PIP not found", 404);
    }

    return {
      success: true,
      data,
    };
  };

  reviewPIP = async (req: Request, _res: Response) => {
    const { pipId } = req.params;

    const data = await this.service.reviewPIP(pipId, req.body);

    return {
      success: true,
      message: "PIP reviewed successfully",
      data,
    };
  };

  extendPIP = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { extendDays } = req.body;

    if (!extendDays || extendDays <= 0) {
      throw new ErrorHandler("extendDays must be greater than 0", 400);
    }

    const data = await this.service.extendPIP(id, { extendDays });

    return {
      success: true,
      message: "PIP extended successfully",
      data,
    };
  };


  getPendingEmployeePIPs = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;

    const data = await this.service.getPendingEmployeePIPs(user);

    return {
      success: true,
      message: "Pending employee PIPs fetched successfully",
      data,
    };
  };


  /* ============================================
     EMPLOYEE ACKNOWLEDGE PIP
  ============================================ */

  employeeAcknowledgePIP = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const { pipId } = req.params;

    const data = await this.service.employeeAcknowledgePIP(
      pipId,
      user,
      req.body,
    );

    return {
      success: true,
      message: "PIP acknowledged successfully",
      data,
    };
  };


  updateProgress = async (req: Request, _res: Response) => {
    const { pipId } = req.params;
    const { note } = req.body;

    if (!note) throw new ErrorHandler("Progress note is required", 400);

    const data = await this.service.updateProgress(pipId, note);

    return {
      success: true,
      message: "PIP progress updated successfully",
      data,
    };
  };

  addMidPointReview = async (req: Request, _res: Response) => {
    const { pipId } = req.params;
    const { notes } = req.body;

    if (!notes) throw new ErrorHandler("Mid-point review notes are required", 400);

    const data = await this.service.addMidPointReview(pipId, notes);

    return {
      success: true,
      message: "Mid-point review feedback added successfully",
      data,
    };
  };

  divisionApprovePip = async (req: Request, _res: Response) => {
    const { pipId } = req.params;
    const { comment } = req.body;

    const data = await this.service.divisionApprovePip(pipId, comment);

    return {
      success: true,
      message: "PIP approved by Division Head",
      data,
    };
  };

  getApprovedPIPs = async (req: Request, _res: Response) => {
    const page = req.query.page ? parseInt(req.query.page as string) : undefined;
    const limit = req.query.limit ? parseInt(req.query.limit as string) : undefined;
    const search = req.query.search as string | undefined;

    const result = await this.service.getApprovedPIPs({ page, limit, search });

    return {
      success: true,
      message: "Approved PIPs fetched successfully",
      data: result.data,
      ...(result.pagination && { pagination: result.pagination }),
    };
  };
}