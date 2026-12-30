import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { PayrollService } from "../services/payroll.service";
import { Role } from "../../../config/roles";
import { MonthlyInternalTransferReportQuery } from "../dtos/payroll.dto";

export class PayrollController extends BaseController {
  private service = new PayrollService();

  /* ---------------------------- CALCULATE PAYROLL -------------------------- */

  calculate = async (req: Request, _res: Response) => {
    const { cycleId } = req.params;
    if (!cycleId) throw new ErrorHandler("cycleId is required", 400);
    const result = await this.service.calculatePayroll(cycleId);
    return { success: true, data: result };
  };

  recalculateForEmployee = async (req: Request, _res: Response) => {
    const { employeeId } = req.params;
    if (!employeeId) throw new ErrorHandler("employeeId is required", 400);
    const result = await this.service.recalculateForEmployee(employeeId);
    return { success: true, data: result };
  };

  /* ----------------------------- GET BY CYCLE ------------------------------ */

  getByCycle = async (req: Request, _res: Response) => {
    const { cycleId } = req.params;
    if (!cycleId) throw new ErrorHandler("cycleId is required", 400);
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const result = await this.service.getPayrollsByCycle(cycleId, { page, limit });
    return { success: true, data: result };
  };

  /* ----------------------------- GET BY ID --------------------------------- */

  getById = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Payroll ID is required", 400);
    const payroll = await this.service.getPayrollById(id);
    return { success: true, data: payroll };
  };

  /* -------------------------- PAYSLIP (employee) --------------------------- */
  // ESS guard: if the caller has the EMPLOYEE role they can only access their own records (spec §5.9.2).

  getPayslip = async (req: Request, _res: Response) => {
    const user = (req as any).user;
    let { employeeId } = req.params;
    if (!employeeId) throw new ErrorHandler("Employee ID is required", 400);

    if (user?.role === Role.EMPLOYEE) {
      // Always resolve from session — employee can only see their own payslips
      employeeId = await this.service.resolveEmployeeIdByUserEmail(user.email);
    }

    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const result = await this.service.getPayslipByEmployee(employeeId, { page, limit });
    return { success: true, data: result };
  };

  /* ----------------------------- DELETE PAYROLL ---------------------------- */

  delete = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("Payroll ID is required", 400);
    await this.service.deletePayroll(id);
    return { success: true, message: "Payroll deleted" };
  };

  /* --------------------------- PAYSLIP PDF --------------------------------- */
  // ESS guard: employees can only download their own payslip PDFs (spec §5.9.2).

  getPayslipPdf = async (req: Request, res: Response) => {
    const { payrollId } = req.params;
    if (!payrollId) throw new ErrorHandler("payrollId is required", 400);

    const user = (req as any).user;
    if (user?.role === Role.EMPLOYEE) {
      // Verify this payroll record belongs to the requesting employee
      const ownEmployeeId = await this.service.resolveEmployeeIdByUserEmail(user.email);
      const payroll = await this.service.getPayrollById(payrollId);
      if ((payroll as any).employeeId !== ownEmployeeId)
        throw new ErrorHandler("Access denied — you can only download your own payslip", 403);
    }

    const pdfBuffer = await this.service.generatePayslipPdf(payrollId);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="payslip_${payrollId}.pdf"`);
    res.send(pdfBuffer);
  };

  /* ---------------------- PAYROLL SHEET PDF -------------------------------- */

  getPayrollSheet = async (req: Request, res: Response) => {
    const { cycleId } = req.params;
    if (!cycleId) throw new ErrorHandler("cycleId is required", 400);

    const pdfBuffer = await this.service.generatePayrollSheet(cycleId);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="payroll_sheet_${cycleId}.pdf"`);
    res.send(pdfBuffer);
  };

  /* -------------------- PAYROLL SHEET EXCEL -------------------------------- */

  getPayrollSheetExcel = async (req: Request, res: Response) => {
    const { cycleId } = req.params;
    if (!cycleId) throw new ErrorHandler("cycleId is required", 400);

    const buffer = await this.service.generatePayrollSheetExcel(cycleId);

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="payroll_sheet_${cycleId}.xlsx"`);
    res.send(buffer);
  };

  /* ---------------------- HRIS CHANGE DETECTION ---------------------------- */

  getHrisChanges = async (req: Request, _res: Response) => {
    const { id } = req.params;
    if (!id) throw new ErrorHandler("cycleId is required", 400);
    const result = await this.service.detectHrisChanges(id);
    return { success: true, data: result };
  };

  /* -------------------------------- REPORTS -------------------------------- */

  getReport = async (req: Request, _res: Response) => {
    const { cycleId } = req.params;
    if (!cycleId) throw new ErrorHandler("cycleId is required", 400);

    const type = (req.query.type as string) ?? "Summary";
    const validTypes = ["EPF", "ETF", "NoPay", "Summary", "HeadCount", "BankFile", "BankPaymentSummary", "VarFixedPayInputs", "ExpatLocal", "NewRecruitment", "Resignation"];
    if (!validTypes.includes(type)) {
      throw new ErrorHandler(
        `Invalid report type. Must be one of: ${validTypes.join(", ")}`,
        400,
      );
    }

    const result = await this.service.getReport(
      cycleId,
      type as "EPF" | "ETF" | "NoPay" | "Summary" | "HeadCount" | "BankFile" | "BankPaymentSummary" | "VarFixedPayInputs" | "ExpatLocal" | "NewRecruitment" | "Resignation",
    );
    return { success: true, data: result };
  };

  getCompanyReport = async (req: Request, _res: Response) => {
    const { divisionId, month, year, type } = req.query as Record<string, string>;
    if (!divisionId) throw new ErrorHandler("divisionId is required", 400);
    if (!month || !year) throw new ErrorHandler("month and year are required", 400);

    const validTypes = ["EPF", "ETF", "NoPay", "Summary", "HeadCount", "BankPaymentSummary", "VarFixedPayInputs", "ExpatLocal", "NewRecruitment", "IncrementReport"];
    const reportType = type ?? "HeadCount";
    if (!validTypes.includes(reportType)) {
      throw new ErrorHandler(`Invalid report type. Must be one of: ${validTypes.join(", ")}`, 400);
    }

    const result = await this.service.getCompanyReport(
      divisionId,
      parseInt(month, 10),
      parseInt(year, 10),
      reportType as any,
    );
    return { success: true, data: result };
  };

  exportHealthCheckCompletionExcel = async (req: Request, res: Response) => {
    const { subdivisionCode, fromDate, toDate } = req.query as Record<string, string>;
    if (!subdivisionCode) throw new ErrorHandler("subdivisionCode is required", 400);

    const { buffer, filename } = await this.service.exportHealthCheckCompletionReport(
      subdivisionCode,
      fromDate,
      toDate,
    );

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(buffer);
  };

  previewHealthCheckCompletion = async (req: Request, _res: Response) => {
    const { subdivisionCode, fromDate, toDate } = req.query as Record<string, string>;
    if (!subdivisionCode) throw new ErrorHandler("subdivisionCode is required", 400);

    const rows = await this.service.getHealthCheckCompletionPreview(
      subdivisionCode,
      fromDate,
      toDate,
    );

    return { success: true, data: rows };
  };

  previewMonthlyInternalTransfers = async (req: Request, _res: Response) => {
    const query = req.query as unknown as MonthlyInternalTransferReportQuery;
    const rows = await this.service.getMonthlyInternalTransfersPreview(query);
    return { success: true, data: rows };
  };

  exportMonthlyInternalTransfersExcel = async (req: Request, res: Response) => {
    const query = req.query as unknown as MonthlyInternalTransferReportQuery;
    const { buffer, filename } = await this.service.exportMonthlyInternalTransfersReport(query);

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(buffer);
  };

  getSidebarStats = async (req: Request, res: Response) => {
    const stats = await this.service.getSidebarStats();
    return { success: true, data: stats };
  };
}
