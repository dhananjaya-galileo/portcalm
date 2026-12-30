import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { TransferService } from "../services/transfer.service";
import { moveInFormSchema } from "../validators/transfer.schema";

export class MoveInController extends BaseController {
  private service = new TransferService();

  /** New-side ER/HRBP: transfers awaiting the Move-In form */
  getPending = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getPendingMoveIn(userId);
    return this.sendSuccess(res, result, "Pending Move-In transfers fetched successfully");
  };

  /** New-side ER/HRBP: Move-In forms already submitted (history) */
  getHistory = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getMoveInHistory(userId);
    return this.sendSuccess(res, result, "Move-In history fetched successfully");
  };

  getById = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { id } = req.params;
    const result = await this.service.getMoveInFormData(id, userId);
    return this.sendSuccess(res, result, "Transfer request fetched successfully");
  };

  submitForm = async (req: Request, res: Response) => {
    const { id: userId, name } = (req as UserRequest).user;
    const { id } = req.params;
    const body = moveInFormSchema.parse(req.body);

    const result = await this.service.submitMoveInForm(id, { id: userId, name }, body);
    return this.sendSuccess(res, result, "Move-In submitted successfully");
  };
}
