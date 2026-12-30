import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { OnboardingDraftService } from "../services/onboardingDraft.service";

export class OnboardingDraftController extends BaseController {
  private draftService = new OnboardingDraftService();

  getCurrent = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const draft = await this.draftService.getCurrentDraft(user.id);
    return {
      success: true,
      data: draft,
    };
  };

  upsert = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const draft = await this.draftService.upsertDraft(user.id, req.body);
    return {
      success: true,
      data: draft,
      message: "Draft saved",
    };
  };

  discard = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    await this.draftService.discardDraft(user.id);
    return {
      success: true,
      message: "Draft discarded",
    };
  };

  uploadDocument = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const file = req.file;
    if (!file) {
      return {
        success: false,
        message: "No file uploaded",
      };
    }

    const result = await this.draftService.uploadDocument(user.id, file, {
      fieldName: req.body.fieldName,
      documentType: req.body.documentType,
      relationWithCandidate: req.body.relationWithCandidate,
      memberName: req.body.memberName,
    });

    return {
      success: true,
      data: result,
      message: "Document saved to draft",
    };
  };

  deleteDocument = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    await this.draftService.deleteDocument(user.id, req.params.documentId);
    return {
      success: true,
      message: "Draft document removed",
    };
  };

  previewDocument = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const result = await this.draftService.getDocumentPreviewUrl(
      user.id,
      req.params.documentId,
    );
    return {
      success: true,
      data: result,
    };
  };

  downloadDocument = async (req: Request, res: Response) => {
    const user = (req as UserRequest).user;
    const { stream, contentType, contentLength, fileName } =
      await this.draftService.streamDocument(user.id, req.params.documentId);

    res.setHeader("Content-Type", contentType);
    if (contentLength) {
      res.setHeader("Content-Length", contentLength.toString());
    }
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${fileName.replace(/"/g, "")}"`,
    );
    stream.pipe(res);
  };
}
