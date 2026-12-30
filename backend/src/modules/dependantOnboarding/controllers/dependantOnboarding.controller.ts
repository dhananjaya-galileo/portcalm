import { Request, Response } from "express";
import { UserRequest } from "../../../types/express";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { DependantOnboardingService } from "../services/dependantOnboarding.service";

export class DependantOnboardingController {
  private service = new DependantOnboardingService();

  addDependant = async (req: Request, _res: Response) => {
    const { employeeId } = req.params;
    const dependant = await this.service.addDependant(employeeId, req.body);
    return { success: true, message: "Dependant added", data: dependant };
  };

  getDependants = async (req: Request, _res: Response) => {
    const { employeeId } = req.params;
    const data = await this.service.getDependants(employeeId);
    return { success: true, data };
  };

  updateDependant = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const user = (req as UserRequest).user;
    const data = await this.service.updateDependant(id, req.body, user);
    return { success: true, message: "Dependant updated", data };
  };

  uploadDocuments = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const user = (req as UserRequest).user;
    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) throw new ErrorHandler("No files uploaded", 400);
    const documents = await this.service.uploadDocuments(id, files, user);
    return { success: true, message: "Documents uploaded", data: documents };
  };

  initiateOnboarding = async (req: Request, _res: Response) => {
    const { employeeId } = req.params;
    const user = (req as UserRequest).user;
    const form = await this.service.initiateOnboarding(employeeId, user);
    return { success: true, message: "Dependant onboarding initiated", data: form };
  };

  list = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const status = (req.query.status as any) || "pending";
    const search = req.query.search as string | undefined;
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 20;
    const data = await this.service.listForRole(user, status, search, page, limit);
    return { success: true, data };
  };

  getDetail = async (req: Request, _res: Response) => {
    const { formId } = req.params;
    const data = await this.service.getDetail(formId);
    return { success: true, data };
  };

  approve = async (req: Request, _res: Response) => {
    const { formId } = req.params;
    const user = (req as UserRequest).user;
    const { comment } = req.body;
    const data = await this.service.approve(formId, user, comment);
    return { success: true, message: "Dependant onboarding approved", data };
  };

  reject = async (req: Request, _res: Response) => {
    const { formId } = req.params;
    const user = (req as UserRequest).user;
    const { comment } = req.body;
    const data = await this.service.reject(formId, user, comment);
    return { success: true, message: "Dependant onboarding rejected", data };
  };

  requestCorrection = async (req: Request, _res: Response) => {
    const { formId } = req.params;
    const user = (req as UserRequest).user;
    const { comment } = req.body;
    const data = await this.service.requestCorrection(formId, user, comment);
    return { success: true, message: "Correction requested", data };
  };

  resolveCorrection = async (req: Request, _res: Response) => {
    const { formId } = req.params;
    const user = (req as UserRequest).user;
    const data = await this.service.resolveCorrection(formId, user);
    return { success: true, message: "Correction resolved", data };
  };
}
