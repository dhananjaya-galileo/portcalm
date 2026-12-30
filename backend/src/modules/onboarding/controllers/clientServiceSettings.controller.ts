import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { ClientServiceAgingRulesService } from "../services/clientServiceAgingRules.service";
import { ClientServiceAgingRulesBody } from "../validators/clientService.schema";

/** A Client Service user's own settings (currently: aging alert thresholds). */
export class ClientServiceSettingsController extends BaseController {
  private agingRules = new ClientServiceAgingRulesService();

  getAgingRules = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.agingRules.getRules(userId);
    return this.sendSuccess(res, result, "Aging rules fetched successfully");
  };

  saveAgingRules = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.agingRules.saveRules(
      userId,
      req.body as ClientServiceAgingRulesBody,
    );
    return this.sendSuccess(res, result, "Aging rules saved successfully");
  };
}
