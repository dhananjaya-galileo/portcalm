import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { TransferService } from "../services/transfer.service";
import { approveTransferSchema, rejectTransferSchema } from "../validators/transfer.schema";

export class FinalApprovalController extends BaseController {
  private service = new TransferService();

  getPending = async (req: Request, res: Response) => {
    const { role } = (req as UserRequest).user;
    const result = await this.service.getPendingFinalApproval(role ?? "");
    return this.sendSuccess(res, result, "Transfers awaiting final approval fetched successfully");
  };

  getHistory = async (req: Request, res: Response) => {
    const { role } = (req as UserRequest).user;
    const result = await this.service.getFinalApprovalHistory(role ?? "");
    return this.sendSuccess(res, result, "Internal Transfer Letter approval history fetched successfully");
  };

  approve = async (req: Request, res: Response) => {
    const { id: approverId, role } = (req as UserRequest).user;
    const { id } = req.params;
    approveTransferSchema.parse(req.body);
    const signatureFile = (req as Request & { file?: Express.Multer.File }).file;

    const result = await this.service.approveInternalTransferLetter(id, approverId, role ?? "", signatureFile);
    return this.sendSuccess(res, result, "Internal Transfer Letter approved successfully");
  };

  reject = async (req: Request, res: Response) => {
    const { id: approverId, role } = (req as UserRequest).user;
    const { id } = req.params;
    const { comment } = rejectTransferSchema.parse(req.body);

    const result = await this.service.rejectInternalTransferLetter(id, approverId, role ?? "", comment);
    return this.sendSuccess(res, result, "Internal Transfer Letter rejected");
  };

  viewDraft = async (req: Request, res: Response) => {
    const { id } = req.params;
    const { stream, contentType, contentLength } = await this.service.getLetterFileStream(id);

    if (!stream) throw new ErrorHandler("Letter not found", 404);

    res.setHeader("Content-Type", contentType ?? "application/octet-stream");
    if (contentLength) res.setHeader("Content-Length", contentLength.toString());
    res.setHeader("Content-Disposition", "inline");
    stream.pipe(res);
  };
}
