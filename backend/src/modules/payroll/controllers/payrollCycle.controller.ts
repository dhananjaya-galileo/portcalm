import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { PayrollService } from "../services/payroll.service";
import {
  CreateCycleSchema,
  AdvanceCycleSchema,
  SetCycleScheduleSchema,
  AssignReviewerSchema,
  UpdateChecklistItemSchema,
  UpdateCyclePayPeriodSchema,
} from "../dtos/payroll.dto";
import { PayrollStatus, ApprovalAction } from "../../../../prisma/generated/prisma/client";
import { Role } from "../../../config/roles";

export class PayrollCycleController extends BaseController {
  private service = new PayrollService();

  /* ----------------------------- CREATE CYCLE ------------------------------ */

  create = async (req: Request, _res: Response) => {
    const parsed = CreateCycleSchema.safeParse(req.body);
    if (!parsed.success) throw new ErrorHandler(parsed.error.issues[0].message, 400);

    const user = (req as any).user;
    if (!user?.id) throw new ErrorHandler("Unauthorized", 401);

    const isDivisionRole = user.role === Role.DIVISION_HEAD || user.role === Role.DIVISION_ER;

    const { month, year, subdivisionCode: bodySubdivisionCode, cycleStartDay, cycleEndDay } = parsed.data;

    let resolvedSubdivisionCode: string;

    if (isDivisionRole) {
      // Auto-resolve subdivision from the user's linked record — they cannot choose another
      const sub = await this.service.getUserSubdivision(user.id);
      if (!sub) throw new ErrorHandler("No active subdivision is linked to your account", 403);
      resolvedSubdivisionCode = sub.lobCode;
    } else {
      if (!bodySubdivisionCode) throw new ErrorHandler("subdivisionCode is required", 400);
      resolvedSubdivisionCode = bodySubdivisionCode;
    }

    const cycle = await this.service.createCycle(month, year, resolvedSubdivisionCode, cycleStartDay, cycleEndDay);
    return { success: true, data: cycle };
  };

  /* ----------------------------- LIST CYCLES ------------------------------- */

  list = async (req: Request, _res: Response) => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const status = req.query.status as PayrollStatus | undefined;
    const month = req.query.month ? parseInt(req.query.month as string) : undefined;
    const year = req.query.year ? parseInt(req.query.year as string) : undefined;
    const subdivisionCode = req.query.subdivisionCode as string | undefined;

    const user = (req as any).user;
    const isDivisionRole = user?.role === Role.DIVISION_HEAD || user?.role === Role.DIVISION_ER;

    let subdivisionCodes: string[] | undefined;
    if (isDivisionRole && user?.id) {
      const subs = await this.service.getUserSubdivisions(user.id);
      subdivisionCodes = subs.map((s) => s.lobCode);
    }

    const result = await this.service.listCycles({ page, limit, status, month, year, subdivisionCode, subdivisionCodes });
    return { success: true, data: result };
  };

  /* ----------------------------- GET BY ID --------------------------------- */

  getById = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Cycle ID is required", 400);
    const cycle = await this.service.getCycleById(id);
    return { success: true, data: cycle };
  };

  /* ----------------------------- ADVANCE CYCLE ----------------------------- */
  // Handles all 6 approval stages including rejection

  advance = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Cycle ID is required", 400);

    const parsed = AdvanceCycleSchema.safeParse(req.body);
    if (!parsed.success) throw new ErrorHandler(parsed.error.issues[0].message, 400);

    const user = (req as any).user;
    if (!user?.id) throw new ErrorHandler("Unauthorized", 401);

    const cycle = await this.service.advanceCycle(
      id,
      user.id,
      user.role as Role,
      parsed.data.action as ApprovalAction,
      parsed.data.comment,
    );
    return { success: true, data: cycle };
  };

  /* -------------------------- LIST SUBDIVISIONS ---------------------------- */

  listSubdivisions = async (_req: Request, _res: Response) => {
    const subdivisions = await this.service.listActiveSubdivisions();
    return { success: true, data: subdivisions };
  };

  /* -------------------------- GET APPROVALS -------------------------------- */

  getApprovals = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Cycle ID is required", 400);
    const approvals = await this.service.getCycleApprovals(id);
    return { success: true, data: approvals };
  };

  /* ----------------------- SET CYCLE SCHEDULE ----------------------------- */

  setSchedule = async (req: Request, _res: Response) => {
    const parsed = SetCycleScheduleSchema.safeParse(req.body);
    if (!parsed.success) throw new ErrorHandler(parsed.error.issues[0].message, 400);

    const user = (req as any).user;
    if (!user?.id) throw new ErrorHandler("Unauthorized", 401);

    const isDivisionRole = user.role === Role.DIVISION_HEAD || user.role === Role.DIVISION_ER;

    let resolvedSubdivisionCode: string;
    if (isDivisionRole) {
      const sub = await this.service.getUserSubdivision(user.id);
      if (!sub) throw new ErrorHandler("No active subdivision is linked to your account", 403);
      resolvedSubdivisionCode = sub.lobCode;
    } else {
      if (!parsed.data.subdivisionCode) throw new ErrorHandler("subdivisionCode is required", 400);
      resolvedSubdivisionCode = parsed.data.subdivisionCode;
    }

    const result = await this.service.setCycleSchedule(
      resolvedSubdivisionCode,
      parsed.data.cycleStartDay,
      parsed.data.cycleEndDay,
    );
    return { success: true, data: result };
  };

  /* ----------------------- GET CYCLE SCHEDULE ----------------------------- */

  getSchedule = async (req: Request, _res: Response) => {
    const user = (req as any).user;
    if (!user?.id) throw new ErrorHandler("Unauthorized", 401);

    const isDivisionRole = user.role === Role.DIVISION_HEAD || user.role === Role.DIVISION_ER;

    let resolvedSubdivisionCode: string;
    if (isDivisionRole) {
      const sub = await this.service.getUserSubdivision(user.id);
      if (!sub) throw new ErrorHandler("No active subdivision is linked to your account", 403);
      resolvedSubdivisionCode = sub.lobCode;
    } else {
      const code = req.query.subdivisionCode as string | undefined;
      if (!code) throw new ErrorHandler("subdivisionCode query param is required", 400);
      resolvedSubdivisionCode = code;
    }

    const schedule = await this.service.getCycleSchedule(resolvedSubdivisionCode);
    return { success: true, data: schedule };
  };

  /* ----------------------- REMOVE SCHEDULE -------------------------------- */

  removeSchedule = async (req: Request, _res: Response) => {
    const user = (req as any).user;
    if (!user?.id) throw new ErrorHandler("Unauthorized", 401);

    const isDivisionRole = user.role === Role.DIVISION_HEAD || user.role === Role.DIVISION_ER;

    let resolvedSubdivisionCode: string;
    if (isDivisionRole) {
      const sub = await this.service.getUserSubdivision(user.id);
      if (!sub) throw new ErrorHandler("No active subdivision is linked to your account", 403);
      resolvedSubdivisionCode = sub.lobCode;
    } else {
      const code = req.body.subdivisionCode as string | undefined;
      if (!code) throw new ErrorHandler("subdivisionCode is required", 400);
      resolvedSubdivisionCode = code;
    }

    const result = await this.service.removeCycleSchedule(resolvedSubdivisionCode);
    return { success: true, data: result };
  };

  /* ----------------------- ASSIGN Analyst -------------------------- */

  assignReviewer = async (req: Request, _res: Response) => {
    const parsed = AssignReviewerSchema.safeParse(req.body);
    if (!parsed.success) throw new ErrorHandler(parsed.error.issues[0].message, 400);

    const user = (req as any).user;
    if (!user?.id) throw new ErrorHandler("Unauthorized", 401);

    const result = await this.service.assignReviewer(
      parsed.data.subdivisionCode,
      parsed.data.reviewerId,
      user.id,
    );
    return { success: true, data: result };
  };

  /* ----------------------- GET REVIEWER ASSIGNMENT -------------------------- */

  getReviewerAssignment = async (req: Request, _res: Response) => {
    const { subdivisionCode } = req.params;
    if (!subdivisionCode) throw new ErrorHandler("subdivisionCode is required", 400);
    const result = await this.service.getReviewerAssignment(subdivisionCode);
    return { success: true, data: result };
  };

  /* ----------------------- UPDATE CHECKLIST ITEM ---------------------------- */

  updateChecklist = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Cycle ID is required", 400);

    const parsed = UpdateChecklistItemSchema.safeParse(req.body);
    if (!parsed.success) throw new ErrorHandler(parsed.error.issues[0].message, 400);

    const user = (req as any).user;
    if (!user?.id) throw new ErrorHandler("Unauthorized", 401);

    const result = await this.service.updateChecklistItem(
      id,
      user.id,
      parsed.data.item as any,
      parsed.data.status,
      parsed.data.note,
    );
    return { success: true, data: result };
  };

  /* ----------------------- GET CHECKLIST ------------------------------------ */

  getChecklist = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Cycle ID is required", 400);
    const result = await this.service.getChecklist(id);
    return { success: true, data: result };
  };

  updatePayPeriod = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Cycle ID is required", 400);

    const parsed = UpdateCyclePayPeriodSchema.safeParse(req.body);
    if (!parsed.success) throw new ErrorHandler(parsed.error.issues[0].message, 400);

    const cycle = await this.service.updateCyclePayPeriod(id, parsed.data.startDate, parsed.data.endDate);
    return { success: true, data: cycle };
  };

  markAsPaid = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Cycle ID is required", 400);
    const cycle = await this.service.markAsPaid(id);
    return { success: true, data: cycle };
  };

  listPayrollReviewers = async (_req: Request, _res: Response) => {
    const users = await this.service.listUsersByRole(Role.PAYROLL_ANALYST);
    return { success: true, data: users };
  };

  getCurrentCycleStartDate = async (req: Request, _res: Response) => {
    const now = new Date();
    const month = req.query.month ? parseInt(req.query.month as string) : now.getMonth() + 1;
    const year = req.query.year ? parseInt(req.query.year as string) : now.getFullYear();
    const subdivisionCode = req.query.subdivisionCode as string | undefined;
    const startDate = await this.service.getCycleStartDate(month, year, subdivisionCode);
    return { success: true, data: { startDate: startDate ?? null } };
  };
}
