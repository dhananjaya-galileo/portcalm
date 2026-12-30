import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { BillingController } from "../controllers/billing.controller";
import { BILLING_READ_ONLY_ROLES, REVENUE_REPORT_VIEW_ROLES } from "../config/billingCategoryScope.config";
import { validate, validateParams, validateQuery } from "../../../middlewares/validate.middleware";
import { ApprovalTrackerQuerySchema, BulkDownloadReportsQuerySchema, RevenueReportQuerySchema, SubmitRevenueReportSchema, PendingForMeQuerySchema, MyApprovalsQuerySchema, RejectReportSchema, ApproveVersionSchema, RejectVersionSchema, ReportVersionParamsSchema, SendVersionForApprovalSchema } from "../validators/billingReport.schema";

const router = Router({ mergeParams: true });
const billingController = new BillingController();

const BILLING_ALLOWED_ROLES = [
  Role.SUPER_ADMIN,
  Role.FINANCE_TEAM,
  Role.FINANCE_HEAD,
  Role.PAYROLL_HEAD,
  Role.PAYROLL_ADMINISTRATOR,
  Role.PAYROLL_ANALYST,
  Role.DIVISION_HEAD,
  Role.DIVISION_ER,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.GM,
  Role.GENERAL_HR_MANAGER,
  Role.VISA_TEAM_HEAD,
  Role.PAYROLL_TEAM,
];

// View-only billing roles; categories are further scoped in the service (billingCategoryScope.config).
const BILLING_VIEW_ROLES = [...BILLING_ALLOWED_ROLES, Role.HR_DATA_ANALYST];

// Routes the revenue report pages need. Roles scoped in billingCategoryScope.config see only those reports.
const HR_REVENUE_VIEW_ROLES = [...BILLING_VIEW_ROLES, ...REVENUE_REPORT_VIEW_ROLES];

const REPORT_VERSION_VIEW_ROLES = [...BILLING_VIEW_ROLES, ...BILLING_READ_ONLY_ROLES];

const BULK_DOWNLOAD_ROLES = [
  Role.SUPER_ADMIN,
  Role.PAYROLL_HEAD,
  Role.PAYROLL_ANALYST,
  Role.VISA_TEAM_HEAD,
  Role.HR_DATA_ANALYST,
  Role.FINANCE_HEAD,
  Role.FINANCE_TEAM,
  ...BILLING_READ_ONLY_ROLES,
];

/**
 * GET /billing/reports
 * Query: ?billingPeriodId=&divisionCode=&status=&billingCategory=&page=&limit=
 */
router.get(
  "/",
  authenticate,
  requireRole(HR_REVENUE_VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.listReports(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /billing/reports/approval-tracker
 * Query: ?billingMonth=YYYY-MM&page=&limit=&billingCategory=&divisionCode=&signOffState=&finalStatus=
 * Returns a page of division sign-off progress for the month.
 */
router.get(
  "/approval-tracker",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.FINANCE_TEAM, Role.FINANCE_HEAD]),
  validateQuery(ApprovalTrackerQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.getApprovalTracker(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /billing/reports/bulk-download
 * Query: ?billingMonth=YYYY-MM&page=&limit=
 * Returns a page of the month's reports (the approval tracker's set, any status) with the rows
 * and approvals needed to export them.
 */
router.get(
  "/bulk-download",
  authenticate,
  requireRole(BULK_DOWNLOAD_ROLES),
  validateQuery(BulkDownloadReportsQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.getBulkDownloadReports(req, res);
    res.status(200).json(data);
  }),
);

/**
 * POST /billing/reports/submit-hr-revenue
 * Body: { billingMonth: "YYYY-MM" }
 * Creates (or returns existing) the HR Revenue (ONB + HRM) aggregate BillingReport for the month.
 */
router.post(
  "/submit-hr-revenue",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.PAYROLL_HEAD, Role.ONBOARDING_HEAD]),
  validate(SubmitRevenueReportSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.submitHRRevenueReport(req, res);
    res.status(200).json(data);
  }),
);

/**
 * POST /billing/reports/submit-visa-revenue
 * Body: { billingMonth: "YYYY-MM" }
 * Creates (or returns existing) the Visa Revenue (LEP + RVP) aggregate BillingReport for the month.
 */
router.post(
  "/submit-visa-revenue",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.VISA_TEAM_HEAD, Role.HR_DATA_ANALYST]),
  validate(SubmitRevenueReportSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.submitVisaRevenueReport(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /billing/reports/hr-revenue-status
 * Query: ?billingMonth=YYYY-MM or ?billingPeriodId=...
 * Returns the existing HR Revenue BillingReport for a month or period (or null).
 */
router.get(
  "/hr-revenue-status",
  authenticate,
  requireRole([...BILLING_ALLOWED_ROLES, Role.ONBOARDING_HEAD]),
  validateQuery(RevenueReportQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.getHRRevenueBillingReport(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /billing/reports/visa-revenue-status
 * Query: ?billingMonth=YYYY-MM or ?billingPeriodId=...
 * Returns the existing Visa Revenue BillingReport for a month or period (or null).
 */
router.get(
  "/visa-revenue-status",
  authenticate,
  requireRole(BILLING_VIEW_ROLES),
  validateQuery(RevenueReportQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.getVisaRevenueBillingReport(req, res);
    res.status(200).json(data);
  }),
);

/**
 * POST /billing/reports/generate
 * Body: { billingPeriodId: string }
 * Generates BillingReport snapshots from existing BillingTransactions.
 */
router.post(
  "/generate",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.PAYROLL_ADMINISTRATOR, Role.VISA_TEAM_HEAD, Role.PAYROLL_HEAD, Role.PAYROLL_TEAM, Role.PAYROLL_ANALYST, Role.DIVISION_ER, Role.DIVISION_HEAD,
  Role.FINANCE_HEAD, Role.FINANCE_TEAM, Role.HR_DATA_ANALYST]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.generateReports(req, res);
    res.status(200).json(data);
  }),
);

const APPROVAL_ROLES = [
  Role.SUPER_ADMIN,
  Role.HR_DATA_ANALYST,
  Role.VISA_TEAM_HEAD,
  Role.DIVISION_HEAD,
  Role.DIVISION_ER,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.GM,
  Role.GENERAL_HR_MANAGER,
  Role.PAYROLL_HEAD,
  Role.PAYROLL_ANALYST,
  Role.FINANCE_HEAD,
  Role.FINANCE_TEAM,
];

/**
 * POST /billing/reports/:id/approve
 * Body: { signatureData?: string, notes?: string }
 */
router.post(
  "/:id/approve",
  authenticate,
  requireRole([...APPROVAL_ROLES, Role.ONBOARDING_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.approveReport(req, res);
    res.status(200).json(data);
  }),
);

/**
 * POST /billing/reports/:id/reject
 * Body: { reason: string, signatureData?: string }
 */
router.post(
  "/:id/reject",
  authenticate,
  requireRole(APPROVAL_ROLES),
  validate(RejectReportSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.rejectReport(req, res);
    res.status(200).json(data);
  }),
);

/**
 * POST /billing/reports/:id/regenerate
 * Rebuilds this one report. First-step role only — enforced in the service against the flow.
 */
router.post(
  "/:id/regenerate",
  authenticate,
  requireRole(APPROVAL_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.regenerateReport(req, res);
    res.status(200).json(data);
  }),
);

/**
 * POST /billing/reports/:id/version-approval/send
 * Body: { reason: string }
 * Sends a version missing an employee to the higher authority, or sends it again after a rejection.
 */
router.post(
  "/:id/version-approval/send",
  authenticate,
  requireRole(APPROVAL_ROLES),
  validate(SendVersionForApprovalSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.sendVersionForApproval(req, res);
    res.status(200).json(data);
  }),
);

const VERSION_APPROVAL_ROLES = [Role.SUPER_ADMIN, Role.GENERAL_HR_MANAGER, Role.GM];

/**
 * POST /billing/reports/:id/version-approval/approve
 * Body: { notes?: string }
 */
router.post(
  "/:id/version-approval/approve",
  authenticate,
  requireRole(VERSION_APPROVAL_ROLES),
  validate(ApproveVersionSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.approveVersion(req, res);
    res.status(200).json(data);
  }),
);

/**
 * POST /billing/reports/:id/version-approval/reject
 * Body: { reason: string }
 */
router.post(
  "/:id/version-approval/reject",
  authenticate,
  requireRole(VERSION_APPROVAL_ROLES),
  validate(RejectVersionSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.rejectVersion(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /billing/reports/:id/versions
 */
router.get(
  "/:id/versions",
  authenticate,
  requireRole(REPORT_VERSION_VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.listReportVersions(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /billing/reports/:id/versions/:version
 * Returns that version's saved rows.
 */
router.get(
  "/:id/versions/:version",
  authenticate,
  requireRole(REPORT_VERSION_VIEW_ROLES),
  validateParams(ReportVersionParamsSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.getReportVersion(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /billing/reports/pending-for-me
 * Query (optional): ?page=&limit=&categories=HRM,ONB — paginated when page is given.
 * Returns reports pending the current user's approval (scoped to their division for DIVISION_HEAD).
 */
router.get(
  "/pending-for-me",
  authenticate,
  requireRole(HR_REVENUE_VIEW_ROLES),
  validateQuery(PendingForMeQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.listReportsPendingForMe(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /billing/reports/my-approvals
 * Query (optional): ?page=&limit= — paginated when page is given.
 * Returns all approval actions taken by the current user across all reports.
 */
router.get(
  "/my-approvals",
  authenticate,
  requireRole(BILLING_VIEW_ROLES),
  validateQuery(MyApprovalsQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.getMyApprovals(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /billing/reports/:id/approvals
 */
router.get(
  "/:id/approvals",
  authenticate,
  requireRole(HR_REVENUE_VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.getReportApprovals(req, res);
    res.status(200).json(data);
  }),
);

export default router;
