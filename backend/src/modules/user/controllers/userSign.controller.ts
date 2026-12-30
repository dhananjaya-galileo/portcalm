import { Request, Response } from "express";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { UserSignService } from "../services/userSign.service";

export class UserSignController {
  private service = new UserSignService();

  list = async (req: Request, _res: Response) => {
    const userId = (req as any).user?.id;
    if (!userId) throw new ErrorHandler("Unauthorized", 401);

    const documents = await this.service.listByUserId(userId);
    return { success: true, data: documents };
  };

  upload = async (req: Request, _res: Response) => {
    const userId = (req as any).user?.id;
    if (!userId) throw new ErrorHandler("Unauthorized", 401);

    const file = req.file;
    if (!file) throw new ErrorHandler("No file uploaded", 400);

    const doc = await this.service.uploadSign(userId, file);
    return { success: true, data: doc };
  };

  view = async (req: Request, _res: Response) => {
    const userId = (req as any).user?.id;
    if (!userId) throw new ErrorHandler("Unauthorized", 401);

    const result = await this.service.getViewUrl(userId);
    return { success: true, ...result };
  };

  edit = async (req: Request, _res: Response) => {
    const userId = (req as any).user?.id;
    if (!userId) throw new ErrorHandler("Unauthorized", 401);

    const file = req.file;
    if (!file) throw new ErrorHandler("No file uploaded", 400);

    const doc = await this.service.replaceSign(userId, file);
    return { success: true, data: doc };
  };
}
