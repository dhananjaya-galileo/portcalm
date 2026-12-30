import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { CentralEmployeeService } from "../services/centralEmployee.service";

export class CentralEmployeeController extends BaseController {
  private centralEmployeeService = new CentralEmployeeService();

  /* -------------------------------- REGISTER ------------------------------- */

  register = async (req: Request, _res: Response) => {
    const payload = req.body;

    const uploadedFiles = req.files as
      | { [fieldname: string]: Express.Multer.File[] }
      | undefined;

    const files: Express.Multer.File[] = uploadedFiles
      ? Object.values(uploadedFiles).flat()
      : [];

    const user = (req as UserRequest).user;

    const employee = await this.centralEmployeeService.createCentralEmployee(
      payload,
      user,
      files.length > 0 ? files : undefined
    );
    return {
      success: true,
      message: "Central employee registered successfully",
      data: employee,
    };
  };

  /* --------------------------------- UPDATE -------------------------------- */

  update = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Employee ID is required", 400);

    const employee = await this.centralEmployeeService.updateCentralEmployee(
      id,
      req.body
    );
    return {
      success: true,
      message: "Central employee updated successfully",
      data: employee,
    };
  };

  /* ------------------------------- GET BY ID ------------------------------- */

  getById = async (req: Request, _res: Response) => {
    const employee = await this.centralEmployeeService.getCentralEmployeeById(
      req.params.id
    );
    return {
      success: true,
      data: employee,
    };
  };

  /* ---------------------------------- LIST --------------------------------- */

  list = async (req: Request, _res: Response) => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;

    const filters = {
      departmentId: req.query.departmentId as string | undefined,
      employeeStatus: req.query.employeeStatus as
        | "ACTIVE"
        | "INACTIVE"
        | "TERMINATED"
        | "ONBOARDING"
        | undefined,
      employmentType: req.query.employmentType as string | undefined,
      isExpat:
        req.query.isExpat !== undefined
          ? req.query.isExpat === "true"
          : undefined,
      visaStatus: req.query.visaStatus as string | undefined,
      search: req.query.search as string | undefined,
    };

    const result = await this.centralEmployeeService.listCentralEmployees(
      page,
      limit,
      filters
    );

    return {
      success: true,
      data: result,
    };
  };

  /* -------------------------------- DELETE --------------------------------- */

  delete = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Employee ID is required", 400);

    await this.centralEmployeeService.deleteCentralEmployee(id);
    return {
      success: true,
      message: "Central employee deleted successfully",
    };
  };

  /* ----------------------------- UPDATE STATUS ----------------------------- */

  updateStatus = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Employee ID is required", 400);

    const employee = await this.centralEmployeeService.updateEmployeeStatus(
      id,
      req.body
    );
    return {
      success: true,
      message: "Employee status updated successfully",
      data: employee,
    };
  };

  /* ------------------------------ DOCUMENTS -------------------------------- */

  getAllDocuments = async (req: Request, _res: Response) => {
    const { employeeId } = req.params;
    if (!employeeId) throw new ErrorHandler("Employee ID is required", 400);

    const documents =
      await this.centralEmployeeService.getAllDocuments(employeeId);

    return {
      success: true,
      data: documents,
    };
  };

  addDocument = async (req: Request, _res: Response) => {
    const { employeeId } = req.params;
    const { id: userId, role } = (req as UserRequest).user;

    if (!employeeId) throw new ErrorHandler("Employee ID is required", 400);

    const file = req.file;
    if (!file) throw new ErrorHandler("File is required", 400);

    const { documentType } = req.body;
    if (!documentType) throw new ErrorHandler("Document type is required", 400);

    const document = await this.centralEmployeeService.addDocument(
      employeeId,
      userId,
      role,
      file,
      documentType
    );

    return {
      success: true,
      message: "Document added successfully",
      data: document,
    };
  };

  updateDocument = async (req: Request, _res: Response) => {
    const { employeeId, documentId } = req.params;
    const { id: userId, role } = (req as UserRequest).user;

    if (!employeeId) throw new ErrorHandler("Employee ID is required", 400);
    if (!documentId) throw new ErrorHandler("Document ID is required", 400);

    const file = req.file;
    if (!file) throw new ErrorHandler("File is required", 400);

    const { documentType } = req.body;

    const updated = await this.centralEmployeeService.updateDocument(
      employeeId,
      documentId,
      userId,
      role,
      file,
      documentType
    );

    return {
      success: true,
      message: "Document updated successfully",
      data: updated,
    };
  };

  /* ------------------------------- DASHBOARD ------------------------------- */

  getDashboardSummary = async (_req: Request, _res: Response) => {
    const summary = await this.centralEmployeeService.getDashboardSummary();
    return {
      success: true,
      data: summary,
    };
  };
}
