import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { TransferService } from "../services/transfer.service";
import { approveTransferSchema, rejectTransferSchema } from "../validators/transfer.schema";

export class HrbpHeadTransferController extends BaseController {
  private service = new TransferService();

  getPendingTransfers = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getPendingForHrbpHead(userId);
    return this.sendSuccess(res, result, "Pending transfers fetched successfully");
  };

  getHistory = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getHrbpHeadHistory(userId);
    return this.sendSuccess(res, result, "Transfer history fetched successfully");
  };

  getTransferById = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { id } = req.params;
    const result = await this.service.getById(id, userId);
    return this.sendSuccess(res, result, "Transfer request fetched successfully");
  };

  approve = async (req: Request, res: Response) => {
    const { id: userId, name } = (req as UserRequest).user;
    const { id } = req.params;
    const { comment } = approveTransferSchema.parse(req.body);

    const result = await this.service.hrbpHeadApprove(id, { id: userId, name }, comment);
    return this.sendSuccess(res, result, "Transfer request forwarded to new HRBP");
  };

  reject = async (req: Request, res: Response) => {
    const { id: userId, name } = (req as UserRequest).user;
    const { id } = req.params;
    const { comment } = rejectTransferSchema.parse(req.body);

    const result = await this.service.hrbpHeadReject(id, { id: userId, name }, comment);
    return this.sendSuccess(res, result, "Transfer request rejected");
  };
}
