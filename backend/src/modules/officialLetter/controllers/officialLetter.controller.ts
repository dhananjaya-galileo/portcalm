import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { UserRequest } from "../../../types/express";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { OfficialLetterService } from "../services/officialLetter.service";

export class OfficialLetterController extends BaseController {
  private service = new OfficialLetterService();
  private divisionsRepository = new DivisionsRepository();
  private employeeRepository = new EmployeeMasterDataRepository();

  /* -------------------------------------------------------------------------- */
  /*                           LETTER TYPES (Super Admin)                       */
  /* -------------------------------------------------------------------------- */

  createLetterType = async (req: Request, _res: Response) => {
    const { name, code, allowedRoles, approverRole } = req.body;
    const data = await this.service.createLetterType({ name, code, allowedRoles, approverRole });
    return { success: true, data };
  };

  getLetterTypes = async (req: Request, _res: Response) => {
    const { role } = (req as UserRequest).user;
    const onlyActive = req.query.onlyActive === "true";
    const data = await this.service.getLetterTypes(role ?? "", onlyActive);
    return { success: true, data };
  };

  toggleLetterType = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { isActive } = req.body;
    if (typeof isActive !== "boolean") throw new ErrorHandler("isActive must be a boolean", 400);
    const data = await this.service.toggleLetterType(id, isActive);
    return { success: true, data };
  };

  updateLetterTypeRoles = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { allowedRoles } = req.body;
    const data = await this.service.updateLetterTypeRoles(id, allowedRoles);
    return { success: true, data };
  };

  updateLetterTypeApprover = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { approverRole } = req.body;
    const data = await this.service.updateLetterTypeApprover(id, approverRole ?? null);
    return { success: true, data };
  };

  /* -------------------------------------------------------------------------- */
  /*                           EMPLOYEE (self-service)                          */
  /* -------------------------------------------------------------------------- */

  raiseRequest = async (req: Request, _res: Response) => {
    const { email } = (req as UserRequest).user;
    const { letterTypeId, reason } = req.body;

    const employee = await this.employeeRepository.findByEmail(email);
    if (!employee) throw new ErrorHandler("Employee record not found", 404);
    if (!employee.subdivisionCode) throw new ErrorHandler("Employee has no subdivision assigned", 400);

    const data = await this.service.raiseRequest({
      employeeId: employee.id,
      divisionCode: employee.divisionCode,
      subdivisionCode: employee.subdivisionCode,
      letterTypeId,
      reason,
    });

    return { success: true, message: "Request raised successfully", data };
  };

  getMyRequests = async (req: Request, _res: Response) => {
    const { email } = (req as UserRequest).user;

    const employee = await this.employeeRepository.findByEmail(email);
    if (!employee) throw new ErrorHandler("Employee record not found", 404);

    const data = await this.service.getMyRequests(employee.id);
    return { success: true, data };
  };

  acknowledgeRequest = async (req: Request, _res: Response) => {
    const { id: requestId } = req.params;
    const { email } = (req as UserRequest).user;

    const employee = await this.employeeRepository.findByEmail(email);
    if (!employee) throw new ErrorHandler("Employee record not found", 404);

    const data = await this.service.acknowledgeRequest(requestId, employee.id);
    return { success: true, message: "Letter acknowledged successfully", data };
  };

  /* -------------------------------------------------------------------------- */
  /*         ER / HRBP / HRBP Head — Raise request on behalf of employee       */
  /* -------------------------------------------------------------------------- */

  raiseRequestForEmployee = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const { employeeId, letterTypeId, reason } = req.body;

    const data = await this.service.raiseRequestByRole({
      employeeId,
      letterTypeId,
      reason,
      initiatedBy: user.id,
      initiatedByRole: user.role ?? "UNKNOWN",
    });

    return { success: true, message: "Request raised on behalf of employee", data };
  };

  /* -------------------------------------------------------------------------- */
  /*                  DIVISION ER — View requests (read-only)                   */
  /* -------------------------------------------------------------------------- */

  getAllRequestsForEr = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const { productCodes, lobCodes } =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(user.id);
    if (!productCodes?.length) throw new ErrorHandler("No division scope found", 403);
    const data = await this.service.getAllByDivision(productCodes[0], lobCodes ?? []);
    return { success: true, data };
  };

  /* -------------------------------------------------------------------------- */
  /*                  HRBP — View requests (read-only)                          */
  /* -------------------------------------------------------------------------- */

  getAllRequestsForHrbp = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    const { productCodes, lobCodes } =
      await this.divisionsRepository.getDivisionScopeByHrbpId(user.id);
    if (!productCodes?.length) throw new ErrorHandler("No division scope found", 403);
    const data = await this.service.getAllByHrbpScope(productCodes ?? [], lobCodes ?? []);
    return { success: true, data };
  };

  /* -------------------------------------------------------------------------- */
  /*                  HR OPS — Generate Letter (manual or template)             */
  /* -------------------------------------------------------------------------- */

  getPendingGenerationRequests = async (_req: Request, _res: Response) => {
    const data = await this.service.getPendingGeneration();
    return { success: true, data };
  };

  getAllRequestsForHrOps = async (_req: Request, _res: Response) => {
    const data = await this.service.getAllForHrOps();
    return { success: true, data };
  };

  uploadLetter = async (req: Request, _res: Response) => {
    const { id: requestId } = req.params;
    const { id: uploadedBy } = (req as UserRequest).user;
    if (!requestId) throw new ErrorHandler("Request ID is required", 400);
    const file = req.file;
    if (!file) throw new ErrorHandler("No file uploaded", 400);
    const data = await this.service.uploadLetter(requestId, uploadedBy, file);
    return { success: true, message: "Letter generated and sent to employee", data };
  };

  generateFromTemplate = async (req: Request, _res: Response) => {
    const { id: requestId } = req.params;
    const { id: generatedBy } = (req as UserRequest).user;
    if (!requestId) throw new ErrorHandler("Request ID is required", 400);
    const data = await this.service.generateFromTemplate(requestId, generatedBy);
    return { success: true, message: "Letter generated from template and sent to employee", data };
  };

  /* -------------------------------------------------------------------------- */
  /*              Approver Role — View & Approve pending letters                 */
  /* -------------------------------------------------------------------------- */

  getPendingApprovalRequests = async (req: Request, _res: Response) => {
    const { role } = (req as UserRequest).user;
    const data = await this.service.getPendingApprovalForRole(role ?? "");
    return { success: true, data };
  };

  getAllForApproverRole = async (req: Request, _res: Response) => {
    const { role } = (req as UserRequest).user;
    const data = await this.service.getAllForApproverRole(role ?? "");
    return { success: true, data };
  };

  approveRequest = async (req: Request, _res: Response) => {
    const { id: requestId } = req.params;
    const { id: approvedBy, role } = (req as UserRequest).user;
    if (!requestId) throw new ErrorHandler("Request ID is required", 400);
    const data = await this.service.approveRequest(requestId, approvedBy, role ?? "");
    return { success: true, message: "Letter approved and sent to employee", data };
  };

  cancelOrWithdraw = async (req: Request, _res: Response) => {
    const { id: requestId } = req.params;
    const user = (req as UserRequest).user;
    if (!requestId) throw new ErrorHandler("Request ID is required", 400);
    let employeeId: string | undefined;
    if (user.role === "EMPLOYEE") {
      const employee = await this.employeeRepository.findByEmail(user.email);
      if (!employee) throw new ErrorHandler("Employee record not found", 404);
      employeeId = employee.id;
    }
    const data = await this.service.cancelOrWithdraw(
      requestId,
      { id: user.id, role: user.role ?? "", employeeId },
      req.body.type,
      req.body.reason,
    );
    return { success: true, message: "Request updated", data };
  };

  getCancelWithdrawals = async (req: Request, _res: Response) => {
    const { id } = (req as UserRequest).user;
    const data = await this.service.getCancelWithdrawals(id);
    return { success: true, data };
  };

  approveCancelWithdraw = async (req: Request, _res: Response) => {
    const { id: requestId } = req.params;
    const user = (req as UserRequest).user;
    if (!requestId) throw new ErrorHandler("Request ID is required", 400);
    const data = await this.service.decideCancelWithdraw(requestId, { id: user.id, role: user.role ?? "" }, true, req.body.comment);
    return { success: true, message: "Cancellation approved", data };
  };

  rejectCancelWithdraw = async (req: Request, _res: Response) => {
    const { id: requestId } = req.params;
    const user = (req as UserRequest).user;
    if (!requestId) throw new ErrorHandler("Request ID is required", 400);
    const data = await this.service.decideCancelWithdraw(requestId, { id: user.id, role: user.role ?? "" }, false, req.body.comment);
    return { success: true, message: "Cancellation rejected", data };
  };

  rejectRequest = async (req: Request, _res: Response) => {
    const { id: requestId } = req.params;
    const { id: actorId, role } = (req as UserRequest).user;
    if (!requestId) throw new ErrorHandler("Request ID is required", 400);
    const data = await this.service.rejectRequest(requestId, actorId, role ?? "", req.body.reason);
    return { success: true, message: "Request rejected and the initiator has been notified", data };
  };
}
