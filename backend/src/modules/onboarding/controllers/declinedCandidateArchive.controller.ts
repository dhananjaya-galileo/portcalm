import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { DeclinedCandidateArchiveService } from "../services/declinedCandidateArchive.service";

export class DeclinedCandidateArchiveController extends BaseController {
  private service = new DeclinedCandidateArchiveService();

  list = async (req: Request, _res: Response) => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(
      100,
      Math.max(1, parseInt(req.query.limit as string) || 10),
    );
    const search = (req.query.search as string)?.trim() || undefined;

    const result = await this.service.list({ page, limit, search });
    return { success: true, ...result };
  };

  getById = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const data = await this.service.getById(id);
    return { success: true, data };
  };
}
