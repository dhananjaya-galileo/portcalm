import { contentDisposition } from "../../../utils/contentDisposition";
import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { EmployeeMasterDataService } from "../services/employeeMasterData.service";
import { EmployeeSelfServiceService } from "../services/employeeSelfService.service";
import { EmployeeChangeRequestService } from "../services/employeeChangeRequest.service";
import { EmployeeChangeRequestType } from "../../../../prisma/generated/prisma/client";
import { UserRequest } from "../../../types/express";
import { Role } from "../../../config/roles";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { DivisionDashboardStatsService } from "../../onboarding/services/divisionDashboardStats.service";

const SUBMITTED_FOR_APPROVAL_MESSAGE = "Submitted for Payroll Head approval";

const EMPLOYMENT_HISTORY_ROLES: Role[] = [
  Role.SUPER_ADMIN,
  Role.GM,
  Role.CEO,
  Role.COO,
  Role.SENIOR_MANAGER_HR,
  Role.PAYROLL_ANALYST,
  Role.PAYROLL_HEAD,
  Role.HR_DATA_ANALYST,
];

export class EmployeeMDController extends BaseController {
  private dashboardStatsService = new DivisionDashboardStatsService();
  private service = new EmployeeMasterDataService();
  private divisionsRepository = new DivisionsRepository();
  private selfService = new EmployeeSelfServiceService();
  private changeRequests = new EmployeeChangeRequestService();

  private canViewEmploymentHistory(role?: Role) {
    return !!role && EMPLOYMENT_HISTORY_ROLES.includes(role);
  }

  /* ---------------------------------- LIST --------------------------------- */

  list = async (req: Request, _res: Response) => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;

    const user = (req as UserRequest).user;

    // Created date range (day / month filter) — validated ISO date strings from the client.
    const parseDateParam = (value: unknown): Date | undefined => {
      if (!value) return undefined;
      const date = new Date(String(value));
      return Number.isNaN(date.getTime()) ? undefined : date;
    };

    const filters = {
      divisionCode: req.query.divisionCode as string | undefined,
      subdivisionCode: req.query.subdivisionCode as string | undefined,
      nationality: req.query.nationality as string | undefined,
      departmentId: req.query.departmentId as string | undefined,
      employmentStatus: req.query.employmentStatus as
        | "PROBATION"
        | "CONFIRMED"
        | "PIP"
        | "NOT_CONFIRMED"
        | "RESIGNED"
        | "TERMINATED"
        | "DISCONTINUED"
        | undefined,
      employmentType: req.query.employmentType as string | undefined,
      isExpat:
        req.query.isExpat !== undefined
          ? req.query.isExpat === "true"
          : undefined,
      activeCarder:
        req.query.activeCarder !== undefined
          ? req.query.activeCarder === "true"
          : undefined,
      search: req.query.search as string | undefined,
      createdFrom: parseDateParam(req.query.createdFrom),
      createdTo: parseDateParam(req.query.createdTo),
      movementHistory: this.canViewEmploymentHistory(user?.role)
        ? (req.query.movementHistory as
            | "rejoin"
            | "internal_transfer"
            | "any"
            | undefined)
        : undefined,
    };
    let allowedDivisionCodes: string[] | undefined;
    let allowedSubdivisionCodes: string[] | undefined;

    // 🔒 Restrict ER, HRBP, and Heads to their own subdivision scope
    if (
      user?.role === Role.DIVISION_ER ||
      user?.role === Role.DIVISION_HEAD ||
      user?.role === Role.HRBP ||
      user?.role === Role.HRBP_HEAD
    ) {
      const { lobCodes, productCodes } =
        await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(
          user.id,
        );
      allowedSubdivisionCodes = (lobCodes ?? []).filter(
        (code): code is string =>
          typeof code === "string" && code.trim().length > 0,
      );
      allowedDivisionCodes = (productCodes ?? []).filter(
        (code): code is string =>
          typeof code === "string" && code.trim().length > 0,
      );

      // Force filter to return nothing if user has no assigned sub-divisions
      if (allowedSubdivisionCodes.length === 0) allowedSubdivisionCodes.push("__NONE__");
      if (allowedDivisionCodes.length === 0) allowedDivisionCodes.push("__NONE__");
    }

    // Clicked the HR Ops "All Employees" stat card: only the employees behind it.
    const statsCard = req.query.statsCard as string | undefined;
    const statsDate = req.query.statsDate as string | undefined;
    const ids =
      user?.role === Role.HR_OPS && statsCard && statsDate
        ? await this.dashboardStatsService.getHrOpsCardIds(
            user.id,
            statsCard,
            statsDate,
          )
        : undefined;

    const result = await this.service.listEmployees(
      page,
      limit,
      { ...filters, ids },
      allowedDivisionCodes,
      allowedSubdivisionCodes,
    );
    return { success: true, data: result };
  };

  /* --------------------------- FILTER OPTIONS ------------------------------- */

  getFilterOptions = async (req: Request, _res: Response) => {
    const user = (req as UserRequest).user;
    let allowedDivisionCodes: string[] | undefined;
    let allowedSubdivisionCodes: string[] | undefined;

    // 🔒 Restrict ER, HRBP, and Heads filter options to their division scope
    if (
      user?.role === Role.DIVISION_ER ||
      user?.role === Role.DIVISION_HEAD ||
      user?.role === Role.HRBP ||
      user?.role === Role.HRBP_HEAD
    ) {
      const { productCodes, lobCodes } =
        await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(
          user.id,
        );
      allowedDivisionCodes = (productCodes ?? []).filter(
        (code): code is string =>
          typeof code === "string" && code.trim().length > 0,
      );
      allowedSubdivisionCodes = (lobCodes ?? []).filter(
        (code): code is string =>
          typeof code === "string" && code.trim().length > 0,
      );

      if (allowedDivisionCodes.length === 0) allowedDivisionCodes.push("__NONE__");
      if (allowedSubdivisionCodes.length === 0) allowedSubdivisionCodes.push("__NONE__");
    }

    const options = await this.service.getFilterOptions(
      allowedDivisionCodes,
      allowedSubdivisionCodes,
    );
    return { success: true, data: options };
  };

  /* ------------------------------- DASHBOARD ------------------------------- */

  getDashboardSummary = async (_req: Request, _res: Response) => {
    const summary = await this.service.getDashboardSummary();
    return { success: true, data: summary };
  };

  /* ------------------------------- GET BY ID ------------------------------- */

  getById = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Employee ID is required", 400);

    const user = (req as UserRequest).user;
    const employee = await this.service.getEmployeeById(id, user?.role, {
      includeMovementHistory: this.canViewEmploymentHistory(user?.role),
    });

    // 🔒 Restrict to employee details within their own divisions
    if (
      user?.role === Role.DIVISION_ER ||
      user?.role === Role.DIVISION_HEAD ||
      user?.role === Role.HRBP ||
      user?.role === Role.HRBP_HEAD
    ) {
      const { productCodes } =
        await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(
          user.id,
        );
      const allowedDivisionCodes = (productCodes ?? []).filter(
        (code): code is string =>
          typeof code === "string" && code.trim().length > 0,
      );

      if (
        !allowedDivisionCodes.length ||
        !employee?.divisionCode ||
        !allowedDivisionCodes.includes(employee.divisionCode)
      ) {
        throw new ErrorHandler("Access denied", 403);
      }
    }

    return { success: true, data: employee };
  };

  /* --------------------------------- DELETE -------------------------------- */

  softDelete = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Employee ID is required", 400);

    await this.service.deleteEmployee(id);
    return { success: true, message: "Employee removed successfully" };
  };

  /* -------------------------------- RESTORE -------------------------------- */

  getDeleted = async (req: Request, _res: Response) => {
    const page = Math.max(1, parseInt((req.query.page as string) || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt((req.query.limit as string) || "20", 10)));
    const search = (req.query.search as string) || undefined;
    const result = await this.service.getDeletedEmployees({ page, limit, search });
    return { success: true, ...result };
  };

  restore = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Employee ID is required", 400);
    await this.service.restoreEmployee(id);
    return { success: true, message: "Employee restored successfully" };
  };

  /* ------------------------------- UPDATE BY ID ---------------------------- */

  updateById = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Employee ID is required", 400);
    const updated = await this.service.updateEmployee(id, req.body);
    return { success: true, message: "Employee updated successfully", data: updated };
  };

  updateBillingData = async (req: Request, res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Employee ID is required", 400);
    const { id: userId, role } = (req as UserRequest).user;
    if (req.body.visas && role !== Role.HR_DATA_ANALYST) {
      throw new ErrorHandler("You can't edit LEP / RVP billing data", 403);
    }
    const { message } = await this.changeRequests.submitBillingChange(id, req.body, userId);
    return { success: true, message };
  };

  // An analyst's change waits for Payroll Head approval instead of applying now.
  private async holdForApproval(
    req: Request,
    employeeId: string,
    changeType: EmployeeChangeRequestType,
    targetRecordId?: string,
  ) {
    const user = (req as UserRequest).user;
    if (user.role !== Role.PAYROLL_ANALYST && user.role !== Role.HR_DATA_ANALYST) return null;
    await this.changeRequests.submitRecordChange({
      employeeId,
      changeType,
      targetRecordId,
      payload: req.body,
      requestedById: user.id,
    });
    return { success: true, message: SUBMITTED_FOR_APPROVAL_MESSAGE };
  }

  /* ------------------------- HEALTH CHECK HISTORY -------------------------- */

  getHealthCheckHistories = async (req: Request, res: Response) => {
    const { employeeId } = req.params;
    if (!employeeId) throw new ErrorHandler("Employee ID is required", 400);
    const records = await this.service.getHealthCheckHistories(employeeId);
    return { success: true, data: records };
  };

  addHealthCheckHistory = async (req: Request, res: Response) => {
    const { employeeId } = req.params;
    if (!employeeId) throw new ErrorHandler("Employee ID is required", 400);
    const held = await this.holdForApproval(req, employeeId, EmployeeChangeRequestType.HEALTH_CHECK_HISTORY_ADD);
    if (held) return held;
    const record = await this.service.addHealthCheckHistory(employeeId, req.body);
    return { success: true, message: "Health check history added successfully", data: record };
  };

  updateHealthCheckHistory = async (req: Request, res: Response) => {
    const { employeeId, historyId } = req.params;
    if (!employeeId || !historyId) {
      throw new ErrorHandler("Employee ID and history ID are required", 400);
    }
    const held = await this.holdForApproval(req, employeeId, EmployeeChangeRequestType.HEALTH_CHECK_HISTORY_UPDATE, historyId);
    if (held) return held;
    const record = await this.service.updateHealthCheckHistory(employeeId, historyId, req.body);
    return { success: true, message: "Health check history updated successfully", data: record };
  };

  /* ------------------- REJOIN / INTERNAL TRANSFER RECORDS ------------------ */

  addRejoin = async (req: Request, res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Employee ID is required", 400);
    const held = await this.holdForApproval(req, id, EmployeeChangeRequestType.REJOIN_ADD);
    if (held) return held;
    const record = await this.service.addRejoinRecord(id, req.body);
    return { success: true, message: "Rejoin record added successfully", data: record };
  };

  addInternalTransfer = async (req: Request, res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Employee ID is required", 400);
    const held = await this.holdForApproval(req, id, EmployeeChangeRequestType.INTERNAL_TRANSFER_ADD);
    if (held) return held;
    const record = await this.service.addInternalTransferRecord(id, req.body);
    return {
      success: true,
      message: "Internal transfer record added successfully",
      data: record,
    };
  };

  updateRejoin = async (req: Request, res: Response) => {
    const { id, rejoinId } = req.params;
    if (!id || !rejoinId) throw new ErrorHandler("Employee ID and rejoin ID are required", 400);
    const held = await this.holdForApproval(req, id, EmployeeChangeRequestType.REJOIN_UPDATE, rejoinId);
    if (held) return held;
    const record = await this.service.updateRejoinRecord(id, rejoinId, req.body);
    return { success: true, message: "Rejoin record updated successfully", data: record };
  };

  updateInternalTransfer = async (req: Request, res: Response) => {
    const { id, transferId } = req.params;
    if (!id || !transferId) {
      throw new ErrorHandler("Employee ID and transfer ID are required", 400);
    }
    const held = await this.holdForApproval(req, id, EmployeeChangeRequestType.INTERNAL_TRANSFER_UPDATE, transferId);
    if (held) return held;
    const record = await this.service.updateInternalTransferRecord(
      id,
      transferId,
      req.body,
    );
    return {
      success: true,
      message: "Internal transfer record updated successfully",
      data: record,
    };
  };

  /* ------------------------------ BY EMAIL --------------------------------- */

  getByEmail = async (req: Request, _res: Response) => {
    // const { email } = req.params;
    const { email } = req.user;
    if (!email) throw new ErrorHandler("Email is required", 400);

    const employee = await this.service.getEmployeeByEmail(email);
    return { success: true, data: employee };
  };

  /* ----------------------------- BY CANDIDATE ------------------------------ */

  getByCandidateId = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);

    const employee = await this.service.getEmployeeByCandidateId(candidateId);
    return { success: true, data: employee };
  };

  /* --------------------------- BY EMPLOYEE ID ------------------------------ */

  getByEmployeeId = async (req: Request, _res: Response) => {
    const { employeeId } = req.params;
    if (!employeeId) throw new ErrorHandler("Employee ID is required", 400);

    const employee = await this.service.getEmployeeByEmployeeId(employeeId);
    return { success: true, data: employee };
  };

  /* ----------------------------- BY DIVISION ------------------------------- */

  getByDivision = async (req: Request, _res: Response) => {
    const { divisionCode } = req.params;
    if (!divisionCode) throw new ErrorHandler("Division code is required", 400);

    const employees = await this.service.getEmployeesByDivision(divisionCode);
    return { success: true, data: employees };
  };

  /* ----------------------- DIVISION STATS ---------------------------------- */

  getDivisionStats = async (req: Request, _res: Response) => {
    const { divisionCode } = req.params;
    if (!divisionCode) throw new ErrorHandler("Division code is required", 400);

    const stats = await this.service.getDivisionStats(divisionCode);
    return { success: true, data: stats };
  };

  /* ------------------------------ DOCUMENTS -------------------------------- */

  getMyDocuments = async (req: Request, _res: Response) => {
    const { email } = req.user;
    if (!email) throw new ErrorHandler("Email is required", 400);
    const documents = await this.service.getMyDocuments(email);
    return { success: true, data: documents };
  };

  getDocuments = async (req: Request, _res: Response) => {
    const { employeeId } = req.params;
    if (!employeeId) throw new ErrorHandler("Employee ID is required", 400);

    const documents = await this.service.getDocuments(employeeId, req.user.role);
    return { success: true, data: documents };
  };

  replaceDocument = async (req: Request, _res: Response) => {
    const { employeeId, documentId } = req.params;
    const { id: userId, role } = (req as UserRequest).user;

    if (!employeeId) throw new ErrorHandler("Employee ID is required", 400);
    if (!documentId) throw new ErrorHandler("Document ID is required", 400);

    const file = req.file;
    if (!file) throw new ErrorHandler("File is required", 400);

    const updated = await this.service.replaceDocument(
      employeeId,
      documentId,
      userId,
      role,
      file,
    );

    return {
      success: true,
      message: "Document replaced successfully",
      data: updated,
    };
  };

  /* -------------------- RV VISA ISSUED PENDING APPROVAL ------------------- */

  getRvVisaIssuedWithPendingApproval = async (req: Request, _res: Response) => {
    const page = req.query.page ? parseInt(String(req.query.page)) : 1;
    const limit = req.query.limit ? parseInt(String(req.query.limit)) : 10;
    const search = req.query.search as string | undefined;
    const designation = req.query.designation as string | undefined;

    const data = await this.service.getRvVisaIssuedWithPendingApproval({
      page,
      limit,
      search,
      designation,
    });

    return { success: true, data };
  };

  /* -------------------- RV VISA ISSUED APPROVED RV REQUEST ---------------- */

  /* -------------------- UPLOAD FILES (Employee self-service) -------------- */

  uploadFiles = async (req: Request, _res: Response) => {
    const { id: userId, role, email } = (req as UserRequest).user;
    const files = req.files as {
      bankDetails?: Express.Multer.File[];
      addressProof?: Express.Multer.File[];
      bankStatement?: Express.Multer.File[];
      bankPassbook?: Express.Multer.File[];
      otherDocuments?: Express.Multer.File[];
      [key: string]: Express.Multer.File[] | undefined;
    };

    if (!files || Object.keys(files).length === 0) {
      throw new ErrorHandler("No files were uploaded", 400);
    }

    await this.selfService.submitDocumentUpload({
      email,
      createdByUserId: userId,
      role,
      files,
    });

    return {
      success: true,
      message: "Documents submitted for approval",
    };
  };

  /* -------------------- UPDATE EMPLOYEE FORM (Self-service) --------------- */

  updateEmployeeForm = async (req: Request, _res: Response) => {
    const { id: userId, email } = (req as UserRequest).user;
    if (!email) throw new ErrorHandler("User not found", 400);

    await this.selfService.submitProfileUpdate({
      email,
      createdByUserId: userId,
      payload: req.body,
    });

    return {
      success: true,
      message: "Profile update submitted for approval",
    };
  };

  /* -------------------- SELF-SERVICE STATUS (Employee) -------------------- */
  getMySelfServiceRequests = async (req: Request, _res: Response) => {
    const { email } = (req as UserRequest).user;
    if (!email) throw new ErrorHandler("Email is required", 400);

    const data = await this.selfService.getMySelfServiceRequests(email);
    return { success: true, data };
  };

  /* -------------------- SELF-SERVICE PENDING (Approvers) ------------------- */
  getSelfServiceEventsForApproval = async (req: Request, _res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    if (!userId || !role) throw new ErrorHandler("User not found", 400);
    const tabRaw = String(req.query.tab ?? "pending").toUpperCase();
    const tab =
      tabRaw === "HISTORY" || tabRaw === "ALL"
        ? (tabRaw as "HISTORY" | "ALL")
        : ("PENDING" as const);

    const data = await this.selfService.getSelfServiceEventsForApproval(
      userId,
      role,
      tab,
    );
    return { success: true, data };
  };

  /* -------------------- SELF-SERVICE ACT (Approvers) ---------------------- */
  actOnSelfServiceApproval = async (req: Request, _res: Response) => {
    const { eventId } = req.params;
    const { action, comment } = req.body as {
      action?: "APPROVE" | "REJECT";
      comment?: string;
    };

    if (!eventId) throw new ErrorHandler("eventId is required", 400);
    if (!action || (action !== "APPROVE" && action !== "REJECT")) {
      throw new ErrorHandler("Invalid action", 400);
    }

    if (action === "REJECT" && !String(comment ?? "").trim()) {
      throw new ErrorHandler("Comment is required for rejection", 400);
    }

    const { id: actedByUserId, role: userRole } = (req as UserRequest).user;
    if (!actedByUserId || !userRole) {
      throw new ErrorHandler("User not found", 400);
    }

    const result = await this.selfService.actOnSelfServiceApproval({
      eventId,
      action,
      actedByUserId,
      userRole,
      comment: comment ? String(comment) : undefined,
    });

    return { success: true, message: result.message };
  };

  viewSelfServiceDocument = async (req: Request, res: Response) => {
    const { eventId } = req.params;
    const fileKey = String(req.query.fileKey ?? "");

    if (!eventId) throw new ErrorHandler("eventId is required", 400);
    if (!fileKey.trim()) throw new ErrorHandler("fileKey is required", 400);

    const { id: requesterUserId, role: requesterRole, email: requesterEmail } =
      (req as UserRequest).user;

    const result = await this.selfService.getSelfServiceDocumentFile({
      eventId,
      fileKey,
      requesterUserId,
      requesterRole: String(requesterRole),
      requesterEmail,
    });

    res.setHeader("Content-Type", result.contentType ?? "application/octet-stream");
    if (result.contentLength) {
      res.setHeader("Content-Length", String(result.contentLength));
    }
    res.setHeader("Content-Disposition", contentDisposition(result.fileName, "inline"));

    result.stream.pipe(res);
  };

  getRvVisaIssuedWithApprovedRvRequest = async (req: Request, _res: Response) => {
    const page = req.query.page ? parseInt(String(req.query.page)) : 1;
    const limit = req.query.limit ? parseInt(String(req.query.limit)) : 10;
    const search = req.query.search as string | undefined;
    const designation = req.query.designation as string | undefined;

    const data = await this.service.getRvVisaIssuedWithApprovedRvRequest({
      page,
      limit,
      search,
      designation,
    });

    return { success: true, data };
  };

  /* ----------------------- CONVEYANCE ALLOWANCE ---------------------------- */

  upsertConveyanceAllowance = async (req: Request, _res: Response) => {
    const { employeeId } = req.params;
    const { amount } = req.body;
    const result = await this.service.upsertConveyanceAllowance(employeeId, Number(amount));
    return { data: result };
  };

  /* ----------------------- GENERIC ALLOWANCE ------------------------------- */

  upsertAllowance = async (req: Request, _res: Response) => {
    const { employeeId, allowanceType } = req.params;
    const { amount } = req.body;
    if (amount === undefined || amount === null || isNaN(Number(amount))) {
      throw new ErrorHandler("Valid amount is required", 400);
    }
    const result = await this.service.upsertAllowance(employeeId, allowanceType.toUpperCase(), Number(amount));
    return { success: true, data: result };
  };

  /* ----------------------- DELETE ALLOWANCE -------------------------------- */

  deleteAllowance = async (req: Request, _res: Response) => {
    const { employeeId, allowanceType } = req.params;
    await this.service.deleteAllowance(employeeId, allowanceType.toUpperCase());
    return { success: true, message: "Allowance removed" };
  };

  /* ----------------------- DELETE VARIABLE PAY ----------------------------- */

  deleteVariablePay = async (req: Request, _res: Response) => {
    const { employeeId, variableType } = req.params;
    await this.service.deleteVariablePay(employeeId, variableType.toUpperCase());
    return { success: true, message: "Variable pay removed" };
  };

  /* ----------------------- VARIABLE PAY ------------------------------------ */

  upsertVariablePay = async (req: Request, _res: Response) => {
    const { employeeId, variableType } = req.params;
    const { amount } = req.body;
    if (amount === undefined || amount === null || isNaN(Number(amount))) {
      throw new ErrorHandler("Valid amount is required", 400);
    }
    const result = await this.service.upsertVariablePay(employeeId, variableType.toUpperCase(), Number(amount));
    return { success: true, data: result };
  };

  /* ----------------------------- C-1 REPORT -------------------------------- */

  generateC1Report = async (req: Request, res: Response) => {
    const status = (req.query.status as string) === "inactive" ? "inactive" : "active";
    const buffer = await this.service.generateC1Report(status);
    const month = new Date().toISOString().slice(0, 7); // e.g. "2026-03"
    const filename = `C1-Report-${status}-${month}.xlsx`;

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(buffer);
  };


  /* ----------------------------- get division and subdivision filter  -------------------------------- */

  getDivisionSubdivisionFilterOptions = async (
  _req: Request,
  _res: Response,
) => {
  return this.service.getDivisionSubdivisionFilterOptions();
};

  /* --------------------- UPSERT EMPLOYEE BY NIC/PASSPORT ------------------- */

  upsertByNicOrPassport = async (req: Request, _res: Response) => {
    const { nicOrPassport } = req.body;
    const employee =
      await this.service.upsertEmployeeFromCandidateByNicOrPassport(
        nicOrPassport,
      );
    return { success: true, data: employee };
  };
}
