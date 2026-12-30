import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { TransferService } from "../services/transfer.service";
import {
  moveOutChecklistSchema,
  rejectTransferSchema,
  approveTransferSchema,
} from "../validators/transfer.schema";

export class MoveOutController extends BaseController {
  private service = new TransferService();

  /** Old-side ER/HRBP: transfers awaiting the Move-Out checklist */
  getPendingChecklist = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getPendingMoveOutChecklist(userId);
    return this.sendSuccess(res, result, "Pending Move-Out checklists fetched successfully");
  };

  /** Old-side Division Head: checklists submitted and awaiting approval */
  getPendingApproval = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getPendingMoveOutApproval(userId);
    return this.sendSuccess(res, result, "Pending Move-Out approvals fetched successfully");
  };

  /** Old-side ER/HRBP: Move-Out checklists already submitted (history) */
  getHistory = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const result = await this.service.getMoveOutHistory(userId);
    return this.sendSuccess(res, result, "Move-Out history fetched successfully");
  };

  getById = async (req: Request, res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { id } = req.params;
    const result = await this.service.getMoveOutFormData(id, userId);
    return this.sendSuccess(res, result, "Transfer request fetched successfully");
  };

  submitChecklist = async (req: Request, res: Response) => {
    const { id: userId, name } = (req as UserRequest).user;
    const { id } = req.params;
    const body = moveOutChecklistSchema.parse(req.body);

    const result = await this.service.submitMoveOutChecklist(id, { id: userId, name }, body);
    return this.sendSuccess(res, result, "Move-Out checklist submitted successfully");
  };

  approve = async (req: Request, res: Response) => {
    const { id: userId, name } = (req as UserRequest).user;
    const { id } = req.params;
    const { comment } = approveTransferSchema.parse(req.body);

    const result = await this.service.moveOutDivisionHeadApprove(id, { id: userId, name }, comment);
    return this.sendSuccess(res, result, "Move-Out approved successfully");
  };

  reject = async (req: Request, res: Response) => {
    const { id: userId, name } = (req as UserRequest).user;
    const { id } = req.params;
    const { comment } = rejectTransferSchema.parse(req.body);

    const result = await this.service.moveOutDivisionHeadReject(id, { id: userId, name }, comment);
    return this.sendSuccess(res, result, "Move-Out checklist rejected");
  };
}
