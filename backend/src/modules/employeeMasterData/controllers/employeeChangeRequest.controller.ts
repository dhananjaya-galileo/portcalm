import { Request, Response } from "express";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { UserRequest } from "../../../types/express";
import { EmployeeChangeRequestService } from "../services/employeeChangeRequest.service";

export class EmployeeChangeRequestController {
  private service = new EmployeeChangeRequestService();

  list = async (req: Request, res: Response) => {
    const { id, role } = (req as UserRequest).user;
    const result = await this.service.list(req.query as any, { id, role });
    return { success: true, ...result };
  };

  approve = async (req: Request, res: Response) => {
    const { requestId } = req.params;
    if (!requestId) throw new ErrorHandler("Request ID is required", 400);
    const { id, role } = (req as UserRequest).user;
    const { message } = await this.service.approve(requestId, { id, role }, req.body?.comment);
    return { success: true, message };
  };

  reject = async (req: Request, res: Response) => {
    const { requestId } = req.params;
    if (!requestId) throw new ErrorHandler("Request ID is required", 400);
    const { id, role } = (req as UserRequest).user;
    const { message } = await this.service.reject(requestId, { id, role }, req.body.comment);
    return { success: true, message };
  };

  submitCandidateLeHistory = async (req: Request, res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);
    const { id: userId } = (req as UserRequest).user;
    const { message } = await this.service.submitCandidateLeHistory(candidateId, req.body, userId);
    return { success: true, message };
  };
}
