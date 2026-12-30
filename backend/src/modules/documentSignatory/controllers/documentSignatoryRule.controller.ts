import { Request, Response } from "express";
import { DocumentSignatoryRuleService } from "../services/documentSignatoryRule.service";

export class DocumentSignatoryRuleController {
  private service = new DocumentSignatoryRuleService();

  list = async (req: Request, _res: Response) => {
    const documentName = req.query.documentName as string | undefined;
    const data = await this.service.list(documentName);
    return { success: true, data };
  };

  create = async (req: Request, _res: Response) => {
    const data = await this.service.create(req.body);
    return { success: true, data };
  };

  update = async (req: Request, _res: Response) => {
    const data = await this.service.update(req.params.id, req.body);
    return { success: true, data };
  };

  delete = async (req: Request, _res: Response) => {
    await this.service.delete(req.params.id);
    return { success: true, message: "Document signatory rule deleted" };
  };
}
