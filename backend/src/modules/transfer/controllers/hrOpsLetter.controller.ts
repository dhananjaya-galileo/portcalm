import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { TransferService } from "../services/transfer.service";

export class HrOpsLetterController extends BaseController {
  private service = new TransferService();

  getPendingGeneration = async (req: Request, res: Response) => {
    const result = await this.service.getPendingLetterGeneration();
    return this.sendSuccess(res, result, "Transfers awaiting letter generation fetched successfully");
  };

  getAll = async (req: Request, res: Response) => {
    const result = await this.service.getAllLetters();
    return this.sendSuccess(res, result, "Internal Transfer Letters fetched successfully");
  };

  generate = async (req: Request, res: Response) => {
    const { id: generatedBy } = (req as UserRequest).user;
    const { id } = req.params;

    const result = await this.service.generateInternalTransferLetter(id, generatedBy);
    return this.sendSuccess(res, result, "Internal Transfer Letter generated successfully");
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
