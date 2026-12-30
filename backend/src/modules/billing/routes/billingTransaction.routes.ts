import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { BillingController } from "../controllers/billing.controller";
import { BILLING_READ_ONLY_ROLES } from "../config/billingCategoryScope.config";

const router = Router({ mergeParams: true });
const billingController = new BillingController();

const BILLING_ALLOWED_ROLES = [
  Role.SUPER_ADMIN,
  Role.FINANCE_TEAM,
  Role.FINANCE_HEAD,
  Role.PAYROLL_HEAD,
  Role.PAYROLL_ADMINISTRATOR,
  Role.PAYROLL_ANALYST,
  Role.VISA_TEAM_HEAD,
  Role.PAYROLL_TEAM,
  Role.DIVISION_HEAD,
  Role.DIVISION_ER,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.GM,
];

// View-only billing roles; categories are further scoped in the service (billingCategoryScope.config).
const BILLING_VIEW_ROLES = [...BILLING_ALLOWED_ROLES, Role.HR_DATA_ANALYST, ...BILLING_READ_ONLY_ROLES];

/**
 * GET /billing/transactions/subdivisions?billingPeriodId=&divisionCode=
 * Returns the code and name of each active subdivision in the given division.
 */
router.get(
  "/subdivisions",
  authenticate,
  requireRole([...BILLING_VIEW_ROLES, Role.VISA_TEAM]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.getSubdivisions(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /billing/transactions
 * Returns all billing transactions with optional filters:
 *   ?employeeId=&billingPeriodId=&billingCategory=&page=&limit=
 */
router.get(
  "/",
  authenticate,
  requireRole(BILLING_VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.listTransactions(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /billing/transactions/:id
 */
router.get(
  "/:id",
  authenticate,
  requireRole(BILLING_ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.getTransactionById(req, res);
    res.status(200).json(data);
  }),
);

/**
 * DELETE /billing/transactions/:id
 */
router.delete(
  "/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.deleteTransaction(req, res);
    res.status(200).json(data);
  }),
);

export default router;