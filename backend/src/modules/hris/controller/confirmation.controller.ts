import { Request, Response } from "express";
import { UserRequest } from "../../../types/express";
import { ConfirmationService } from "../services/confirmation.service";
import { prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

export class ConfirmationController {
  private service = new ConfirmationService();

  pushToConfirmation = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const { reviewId } = req.params;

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

    const data = await this.service.pushToConfirmation(
      reviewId,
      supervisor.id,
      req.body,
    );

    return {
      success: true,
      message: "Confirmation pushed successfully",
      data,
    };
  };

  divisionApprove = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { divisionComment } = req.body;

    const data = await this.service.divisionApproveConfirmation(
      id,
      divisionComment,
    );

    return {
      success: true,
      message: "Confirmation approved by Division Head",
      data,
    };
  };

  getApproved = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const page = req.query.page ? Number(req.query.page) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const search = (req.query.search as string) || undefined;

    const result = await this.service.getApprovedConfirmations({
      page,
      limit,
      search,
      userId: user?.id,
      role: user?.role,
    });

    return {
      success: true,
      message: "Approved confirmations fetched successfully",
      data: result.data,
      ...(result.pagination && { pagination: result.pagination }),
    };
  };

  getConfirmedEmployees = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const { page, limit, search, division, level, type } = req.query;

    const data = await this.service.getConfirmedEmployees({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      search: search as string,
      division: division as string,
      level: level as string,
      type: type as string,
      userId: user?.id,
      role: user?.role,
    });

    return {
      success: true,
      message: "Confirmed employees fetched successfully",
      data,
    };
  };

  applyConfirmationChanges = async (req: Request, _res: Response) => {
    const { confirmationId } = req.params;

    const data = await this.service.applyConfirmationChanges(
      confirmationId,
      req.body,
    );

    return {
      success: true,
      message: "Employee salary/designation updated successfully",
      data,
    };
  };

  getChangeLog = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const { page, limit, search } = req.query;

    const data = await this.service.getConfirmationChangeLog({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : 50,
      search: search as string,
      userId: user?.id,
      role: user?.role,
    });

    return {
      success: true,
      message: "Change log fetched successfully",
      data,
    };
  };



  /** POST Senior Manager HR approve salary increment letter (Ok To Proceed) – signature from profile or file. */
  approveSalaryIncrementLetter = async (req: Request, _res: Response) => {
    const { changeLogId } = req.params;
    const user = (req as UserRequest).user;
    const result = await this.service.approveSalaryIncrementLetter(
      changeLogId,
      { id: user.id, name: user.name },
      req.file,
      user.role,
    );
    return {
      success: true,
      message: "Salary increment letter approved successfully",
      data: result,
    };
  };

  /* =====================================================
   GET PENDING ACKNOWLEDGEMENTS
===================================================== */

  getPendingAcknowledgements = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;

    const data = await this.service.getPendingAcknowledgements(user);

    return {
      success: true,
      message: "Pending acknowledgements fetched successfully",
      data,
    };
  };

  /* =====================================================
   EMPLOYEE ACCEPT CONFIRMATION
===================================================== */

  employeeAcknowledge = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;

    const data = await this.service.acknowledgeConfirmation(
      req.params.id,
      user,
      req.body,
    );

    return {
      success: true,
      message: "Confirmation acknowledged successfully",
      data,
    };
  };

  requestCorrections = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { divisionComment } = req.body;

    const data = await this.service.requestConfirmationCorrections(
      id,
      divisionComment,
    );

    return {
      success: true,
      message: "Confirmation corrections requested",
      data,
    };
  };

  resubmit = async (req: Request, _res: Response) => {
    const { id } = req.params;

    const data = await this.service.resubmitConfirmation(id);

    return {
      success: true,
      message: "Confirmation resubmitted",
      data,
    };
  };
}