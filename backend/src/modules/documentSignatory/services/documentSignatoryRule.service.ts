import { BaseService } from "../../../core/BaseService";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { DocumentSignatoryRuleRepository } from "../repository/documentSignatoryRule.repository";
import {
  CreateDocumentSignatoryRuleInput,
  UpdateDocumentSignatoryRuleInput,
} from "../validators/documentSignatoryRule.schema";

export class DocumentSignatoryRuleService extends BaseService {
  private repo = new DocumentSignatoryRuleRepository();

  async list(documentName?: string) {
    return this.repo.findAll(documentName);
  }

  async create(data: CreateDocumentSignatoryRuleInput) {
    return this.repo.create({ ...data, toSalary: data.toSalary ?? null });
  }

  async update(id: string, data: UpdateDocumentSignatoryRuleInput) {
    const existing = await this.repo.findById(id);
    this.ensureExists(existing, "Document signatory rule not found");

    if (data.fromSalary !== undefined || data.toSalary !== undefined) {
      const fromSalary = data.fromSalary ?? Number(existing!.fromSalary);
      const toSalary = data.toSalary === undefined ? (existing!.toSalary ? Number(existing!.toSalary) : null) : data.toSalary;
      if (toSalary !== null && toSalary <= fromSalary) {
        throw new ErrorHandler("To salary must be greater than from salary", 400);
      }
    }

    return this.repo.update(id, data);
  }

  async delete(id: string) {
    const existing = await this.repo.findById(id);
    this.ensureExists(existing, "Document signatory rule not found");
    await this.repo.delete(id);
  }
}
