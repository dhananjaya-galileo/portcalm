import { Request } from "express";
import { UserDocumentService } from "../services/userDocument.service";
import { UserRequest } from "../../../types/express";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

const service = new UserDocumentService();

export class UserDocumentController {
  static async upload(req: Request) {
    const userId = (req as UserRequest).user.id;
    const file = req.file;

    if (!file) throw new ErrorHandler("No file provided", 400);

    const doc = await service.uploadDocument(userId, file);
    return { success: true, data: doc };
  }

  static async list(req: Request) {
    const userId = (req as UserRequest).user.id;
    const docs = await service.getDocuments(userId);
    return { success: true, data: docs };
  }

  static async view(req: Request) {
    const userId = (req as UserRequest).user.id;
    const { id } = req.params;
    const result = await service.viewDocument(id, userId);
    return { success: true, data: result };
  }

  static async edit(req: Request) {
    const userId = (req as UserRequest).user.id;
    const { id } = req.params;
    const { fileName, notes } = req.body;
    const file = req.file;

    const doc = await service.editDocument(id, userId, { fileName, notes }, file);
    return { success: true, data: doc };
  }

  static async remove(req: Request) {
    const userId = (req as UserRequest).user.id;
    const { id } = req.params;
    await service.deleteDocument(id, userId);
    return { success: true, message: "Document deleted" };
  }
}
