import { Router } from "express";
import { PayrollController } from "../controllers/payroll.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validateQuery } from "../../../middlewares/validate.middleware";
import { Role } from "../../../config/roles";
import { MonthlyInternalTransferReportQuerySchema } from "../dtos/payroll.dto";

const router = Router({ mergeParams: true });
const controller = new PayrollController();

const CALC_ROLES = [
  Role.SUPER_ADMIN,
  Role.PAYROLL_HEAD,
  Role.PAYROLL_ADMINISTRATOR,
];

const VIEW_ROLES = [
  Role.SUPER_ADMIN,
  Role.PAYROLL_HEAD,
  Role.PAYROLL_ADMINISTRATOR,
  Role.PAYROLL_TEAM,
  Role.PAYROLL_ANALYST,
  Role.PAYROLL_COMPLIANCE_OFFICER,
  Role.DIVISION_HEAD,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.FINANCE_CONTROLLER,
  Role.CEO,
  Role.DIVISION_ER
];

const REPORT_ROLES = [
  Role.SUPER_ADMIN,
  Role.PAYROLL_COMPLIANCE_OFFICER,
  Role.PAYROLL_HEAD,
  Role.PAYROLL_ANALYST,
  Role.DIVISION_HEAD,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.FINANCE_CONTROLLER,
  Role.CEO,
  Role.DIVISION_ER
];

/**
 * The internal transfer report lists names and NIC/passport numbers for every
 * division. Division Head / Division ER only see their own division elsewhere,
 * and this report is not scoped by division, so they are left out until the
 * report defines scope (PP-1362).
 */
const TRANSFER_REPORT_ROLES = [
  Role.SUPER_ADMIN,
  Role.PAYROLL_COMPLIANCE_OFFICER,
  Role.PAYROLL_HEAD,
  Role.PAYROLL_ANALYST,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.FINANCE_CONTROLLER,
  Role.CEO,
];

router.get(
  "/sidebar-stats",
  authenticate,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getSidebarStats(req, res);
    res.status(200).json(data);
  }),
);

/* ---------------------------- CALCULATE PAYROLL -------------------------- */

router.post(
  "/calculate/:cycleId",
  authenticate,
  requireRole(CALC_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.calculate(req, res);
    res.status(200).json(data);
  }),
);

/* ------------ RECALCULATE PAYROLL FOR A SINGLE EMPLOYEE ------------------- */

router.post(
  "/recalculate-for-employee/:employeeId",
  authenticate,
  requireRole([...CALC_ROLES, Role.PAYROLL_ANALYST]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.recalculateForEmployee(req, res);
    res.status(200).json(data);
  }),
);

/* ----------------------- PAYROLL SHEET (PDF) ----------------------------- */

router.get(
  "/sheet/:cycleId",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    await controller.getPayrollSheet(req, res);
  }),
);

/* -------------------- PAYROLL SHEET (EXCEL) ------------------------------ */

router.get(
  "/sheet-excel/:cycleId",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    await controller.getPayrollSheetExcel(req, res);
  }),
);

/* ------------------------------- REPORTS --------------------------------- */

router.get(
  "/reports/company",
  authenticate,
  requireRole(REPORT_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getCompanyReport(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/reports/health-check-completion/export",
  authenticate,
  requireRole(REPORT_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    await controller.exportHealthCheckCompletionExcel(req, res);
  }),
);

router.get(
  "/reports/health-check-completion/preview",
  authenticate,
  requireRole(REPORT_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const result = await controller.previewHealthCheckCompletion(req, res);
    res.status(200).json(result);
  }),
);

router.get(
  "/reports/internal-transfers/preview",
  authenticate,
  requireRole(TRANSFER_REPORT_ROLES),
  validateQuery(MonthlyInternalTransferReportQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const result = await controller.previewMonthlyInternalTransfers(req, res);
    res.status(200).json(result);
  }),
);

router.get(
  "/reports/internal-transfers/export",
  authenticate,
  requireRole(TRANSFER_REPORT_ROLES),
  validateQuery(MonthlyInternalTransferReportQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    await controller.exportMonthlyInternalTransfersExcel(req, res);
  }),
);

router.get(
  "/reports/:cycleId",
  authenticate,
  requireRole(REPORT_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getReport(req, res);
    res.status(200).json(data);
  }),
);

/* ----------------------------- GET BY CYCLE ------------------------------ */

router.get(
  "/by-cycle/:cycleId",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getByCycle(req, res);
    res.status(200).json(data);
  }),
);

/* ----------------------------- PAYSLIP ----------------------------------- */

router.get(
  "/payslip/:employeeId",
  authenticate,
  requireRole([...VIEW_ROLES, Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getPayslip(req, res);
    res.status(200).json(data);
  }),
);

/* ------------------------- PAYSLIP PDF ----------------------------------- */

router.get(
  "/payslip-pdf/:payrollId",
  authenticate,
  requireRole([...VIEW_ROLES, Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    await controller.getPayslipPdf(req, res);
  }),
);

/* ----------------------------- GET BY ID --------------------------------- */

router.get(
  "/:id",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getById(req, res);
    res.status(200).json(data);
  }),
);

/* ----------------------------- DELETE ------------------------------------ */

router.delete(
  "/:id",
  authenticate,
  requireRole(CALC_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.delete(req, res);
    res.status(200).json(data);
  }),
);

/* ------------------------------- SIDEBAR STATS --------------------------- */

router.get(
  "/sidebar-stats",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getSidebarStats(req, res);
    res.status(200).json(data);
  }),
);

export default router;
