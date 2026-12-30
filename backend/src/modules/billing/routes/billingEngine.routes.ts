import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { validateQuery } from "../../../middlewares/validate.middleware";
import { BillingController } from "../controllers/billing.controller";
import { REVENUE_REPORT_VIEW_ROLES } from "../config/billingCategoryScope.config";
import { RevenueReportQuerySchema } from "../validators/billingReport.schema";

const router = Router({ mergeParams: true });
const billingController = new BillingController();

/**
 * POST /billing/generate
 * Creates (or reuses) a billing period for the given date range and runs billing.
 * Body: { startDate: string, endDate: string }
 */
router.post(
  "/generate",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.PAYROLL_ADMINISTRATOR, Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER, Role.GM,
  Role.GENERAL_HR_MANAGER, Role.GENERAL_HR_MANAGER, Role.VISA_TEAM_HEAD, Role.PAYROLL_HEAD, Role.PAYROLL_TEAM, Role.PAYROLL_ANALYST, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.HR_DATA_ANALYST]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.generateBilling(req, res);
    res.status(200).json(data);
  }),
);

/**
 * POST /billing/run
 * Runs the billing engine for a given billing period.
 * Body: { billingPeriodId: string }
 */
router.post(
  "/run",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.PAYROLL_ADMINISTRATOR, Role.VISA_TEAM_HEAD, Role.PAYROLL_HEAD, Role.PAYROLL_TEAM, Role.PAYROLL_ANALYST, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.HR_DATA_ANALYST]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.runBilling(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /billing/hr-revenue-summary?billingPeriodId=...
 * Returns 6-row HR revenue summary split by category and Local/Expat type.
 */
router.get(
  "/hr-revenue-summary",
  authenticate,
  requireRole([
    Role.SUPER_ADMIN,
    Role.FINANCE_TEAM,
    Role.FINANCE_HEAD,
    Role.PAYROLL_HEAD,
    Role.PAYROLL_ADMINISTRATOR,
    Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
    Role.GM,
    Role.GENERAL_HR_MANAGER,
  ]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.getHRRevenueSummary(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /billing/hr-revenue-report?billingMonth=YYYY-MM or ?billingPeriodId=...
 * Returns per-division HR revenue report rows (ONB and HRM headcounts).
 */
router.get(
  "/hr-revenue-report",
  authenticate,
  requireRole([
    Role.SUPER_ADMIN,
    Role.FINANCE_TEAM,
    Role.FINANCE_HEAD,
    Role.PAYROLL_HEAD,
    Role.PAYROLL_ADMINISTRATOR,
    ...REVENUE_REPORT_VIEW_ROLES,
  ]),
  validateQuery(RevenueReportQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.getHRRevenueReport(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /billing/visa-revenue-report?billingMonth=YYYY-MM or ?billingPeriodId=...
 * Returns per-division Visa revenue report rows (LE and RV headcounts).
 */
router.get(
  "/visa-revenue-report",
  authenticate,
  requireRole([
    Role.SUPER_ADMIN,
    Role.FINANCE_TEAM,
    Role.FINANCE_HEAD,
    ...REVENUE_REPORT_VIEW_ROLES,
  ]),
  validateQuery(RevenueReportQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.getVisaRevenueReport(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /billing/summary?billingPeriodId=...
 * Returns revenue summary grouped by billing category.
 */
router.get(
  "/summary",
  authenticate,
  requireRole([
    Role.SUPER_ADMIN,
    Role.FINANCE_TEAM,
    Role.FINANCE_HEAD,
    Role.PAYROLL_HEAD,
    Role.PAYROLL_ADMINISTRATOR,
  ]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.getSummary(req, res);
    res.status(200).json(data);
  }),
);

export default router;
