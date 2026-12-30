import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { TransferService } from "../services/transfer.service";
import { initiateTransferSchema } from "../validators/transfer.schema";

export class HrbpTransferController extends BaseController {
  private service = new TransferService();

  getFormData = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getTransferInitiatorFormData(userId);
    return this.sendSuccess(res, result, "Form data fetched successfully");
  };

  initiateTransfer = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const body = initiateTransferSchema.parse(req.body);

    const result = await this.service.initiateTransfer(userId, body);
    return this.sendSuccess(res, result, "Transfer request initiated successfully", 201);
  };

  getMyInitiatedTransfers = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getAllForFrom(userId);
    return this.sendSuccess(res, result, "Transfer requests fetched successfully");
  };

  getTransferById = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { id } = req.params;
    const result = await this.service.getById(id, userId);
    return this.sendSuccess(res, result, "Transfer request fetched successfully");
  };
}
