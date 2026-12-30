import { Request, Response } from "express";
import { BaseController } from "../../core/BaseController";
import ErrorHandler from "../../middlewares/errorHandler.middleware";
import { EmbassyService } from "./embassy.service";

export class EmbassyController extends BaseController {
  private service = new EmbassyService();

  /** Dropdown: active embassies, filtered by ?country= */
  listActive = async (req: Request) => {
    const { country } = req.query as { country?: string };
    const data = await this.service.listActive(country);
    return { success: true, data };
  };

  /** Maintenance list (includes inactive on request) */
  list = async (req: Request) => {
    const { country, includeInactive } = req.query as {
      country?: string;
      includeInactive?: boolean;
    };
    const data = await this.service.list({ country, includeInactive });
    return { success: true, data };
  };

  create = async (req: Request) => {
    const actor = req.user;
    if (!actor) throw new ErrorHandler("User not found", 400);
    const data = await this.service.create(req.body, actor);
    return { success: true, message: "Embassy added", data };
  };

  update = async (req: Request) => {
    const actor = req.user;
    if (!actor) throw new ErrorHandler("User not found", 400);
    const data = await this.service.update(req.params.id as string, req.body, actor);
    return { success: true, message: "Embassy updated", data };
  };
}
