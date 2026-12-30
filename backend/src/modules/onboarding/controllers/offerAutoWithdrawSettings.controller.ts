import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { offerAutoWithdrawSettingsService } from "../services/offerAutoWithdrawSettings.service";
import { UpdateOfferAutoWithdrawSettingsInput } from "../validators/offerAutoWithdrawSettings.schema";

export class OfferAutoWithdrawSettingsController extends BaseController {
  getSettings = async (_req: Request, res: Response) => {
    const result = await offerAutoWithdrawSettingsService.getSettings();
    return this.sendSuccess(
      res,
      result,
      "Offer auto-withdrawal settings fetched successfully",
    );
  };

  updateSettings = async (req: Request, res: Response) => {
    const { id, name, email } = (req as UserRequest).user;
    const result = await offerAutoWithdrawSettingsService.updateSettings(
      req.body as UpdateOfferAutoWithdrawSettingsInput,
      { id, name, email },
    );
    return this.sendSuccess(
      res,
      result,
      "Offer auto-withdrawal settings saved successfully",
    );
  };
}
