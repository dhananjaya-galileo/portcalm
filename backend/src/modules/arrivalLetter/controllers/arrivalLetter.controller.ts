import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { arrivalLetterService } from "../services/arrivalLetter.service";
import { UserRequest } from "../../../types/express";

export class ArrivalLetterController extends BaseController {
  list = async (req: Request, res: Response) => {
    const { page, limit, startDate, endDate, status, search } = req.query;
    const result = await arrivalLetterService.listLetters({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      startDate: startDate as string,
      endDate: endDate as string,
      status: status as string,
      search: search as string,
    });
    return this.sendSuccess(res, result);
  };

  getById = async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await arrivalLetterService.getLetterById(id);
    return this.sendSuccess(res, result);
  };

  generate = async (req: UserRequest, res: Response) => {
    const { arrivalDate, isUrgent } = req.body;
    const actor = {
      id: req.user?.id || "",
      name: req.user?.name || "User",
      role: req.user?.role || "USER",
    };
    const result = await arrivalLetterService.generateOrUpdateDailyLetter(
      arrivalDate,
      isUrgent,
      actor,
    );
    if (!result) {
      return this.sendError(
        res,
        "No arriving persons found for this date. No letter was generated.",
        400,
      );
    }
    return this.sendSuccess(res, result, "Arrival letter generated successfully", 201);
  };

  approve = async (req: UserRequest, res: Response) => {
    const { id } = req.params;
    const { comment } = req.body;
    const actor = {
      id: req.user?.id || "",
      name: req.user?.name || "Approver",
      role: req.user?.role || "USER",
    };
    const result = await arrivalLetterService.approveArrivalLetter(id, actor, comment);
    return this.sendSuccess(res, result, "Arrival letter approved successfully");
  };

  sendToDie = async (req: UserRequest, res: Response) => {
    const { id } = req.params;
    const { recipientEmails, ccEmails } = req.body;
    const actor = {
      id: req.user?.id || "",
      name: req.user?.name || "Sender",
      role: req.user?.role || "USER",
    };
    const result = await arrivalLetterService.sendArrivalLetterToDie(id, actor, {
      overrideTo: recipientEmails,
      overrideCc: ccEmails,
    });
    return this.sendSuccess(res, result, "Arrival letter sent to DIE successfully");
  };

  markArrived = async (req: UserRequest, res: Response) => {
    const { id } = req.params;
    const { scope, actualArrivalDate, arrivalDateTime } = req.body;
    const actor = {
      id: req.user?.id || "",
      name: req.user?.name || "Division ER",
      role: req.user?.role || "DIVISION_ER",
    };
    const result = await arrivalLetterService.markPersonArrived(
      id,
      scope as "CANDIDATE" | "EMPLOYEE" | "DEPENDANT",
      actor,
      arrivalDateTime || actualArrivalDate,
    );
    return this.sendSuccess(res, result, "Marked as arrived successfully");
  };

  getHrbpArrivals = async (req: Request, res: Response) => {
    const { search, status } = req.query;
    const result = await arrivalLetterService.getHrbpArrivals(
      search as string | undefined,
      status as string | undefined,
    );
    return this.sendSuccess(res, result);
  };

  confirmHrbpArrival = async (req: UserRequest, res: Response) => {
    const { id } = req.params;
    const { scope } = req.body;
    const actor = {
      id: req.user?.id || "",
      name: req.user?.name || "HRBP",
      role: req.user?.role || "HRBP",
      email: req.user?.email || null,
    };
    const result = await arrivalLetterService.confirmHrbpArrival(
      id,
      scope as "CANDIDATE" | "EMPLOYEE" | "DEPENDANT",
      actor,
    );
    return this.sendSuccess(res, result, "Arrival confirmed successfully");
  };

  rejectHrbpArrival = async (req: UserRequest, res: Response) => {
    const { id } = req.params;
    const { reason, scope } = req.body;
    const actor = {
      id: req.user?.id || "",
      name: req.user?.name || "HRBP",
      role: req.user?.role || "HRBP",
      email: req.user?.email || null,
    };
    const result = await arrivalLetterService.rejectHrbpArrival(
      id,
      reason,
      scope as "CANDIDATE" | "EMPLOYEE" | "DEPENDANT",
      actor,
    );
    return this.sendSuccess(res, result, "Arrival rejected and reopened for Division ER");
  };

  getSettings = async (_req: Request, res: Response) => {
    const settings = await arrivalLetterService.getSettings();
    return this.sendSuccess(res, settings);
  };

  updateSettings = async (req: UserRequest, res: Response) => {
    const actor = {
      id: req.user?.id || "",
      name: req.user?.name || "Admin",
    };
    const updated = await arrivalLetterService.updateSettings(req.body, actor);
    return this.sendSuccess(res, updated, "Settings updated successfully");
  };
}

export const arrivalLetterController = new ArrivalLetterController();

