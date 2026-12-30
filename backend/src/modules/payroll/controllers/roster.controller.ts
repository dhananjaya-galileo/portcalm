import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { RosterService } from "../services/roster.service";
import { UpsertRosterSchema } from "../dtos/payroll.dto";

export class RosterController extends BaseController {
  private service = new RosterService();

  /* ------------------------------ UPSERT ROSTER ---------------------------- */

  upsert = async (req: Request, _res: Response) => {
    const { subdivisionCode } = req.params;
    if (!subdivisionCode) throw new ErrorHandler("Subdivision code is required", 400);

    const parsed = UpsertRosterSchema.safeParse(req.body);
    if (!parsed.success) throw new ErrorHandler(parsed.error.issues[0].message, 400);

    const user = (req as any).user;
    if (!user?.id) throw new ErrorHandler("Unauthorized", 401);

    const roster = await this.service.upsertRoster(subdivisionCode, parsed.data, user.id);
    return { success: true, data: roster };
  };

  /* ------------------------------ GET ROSTER ------------------------------- */

  getBySubdivision = async (req: Request, _res: Response) => {
    const { subdivisionCode } = req.params;
    if (!subdivisionCode) throw new ErrorHandler("Subdivision code is required", 400);

    const roster = await this.service.getRosterBySubdivision(subdivisionCode);
    return { success: true, data: roster };
  };
}
