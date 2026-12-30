import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { TransferService } from "../services/transfer.service";

export class TransferSettingsController extends BaseController {
  private service = new TransferService();

  get = async (req: Request, res: Response) => {
    const result = await this.service.getLetterSettings();
    return this.sendSuccess(res, result, "Internal Transfer Letter settings fetched successfully");
  };

  update = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { approverRole } = req.body;

    const result = await this.service.updateLetterSettings(approverRole, userId);
    return this.sendSuccess(res, result, "Internal Transfer Letter settings updated successfully");
  };
}
