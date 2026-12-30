import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { BillingController } from "../controllers/billing.controller";
import { BILLING_READ_ONLY_ROLES } from "../config/billingCategoryScope.config";
import { validate } from "../../../middlewares/validate.middleware";
import {
  CreateBillingPeriodSchema,
  UpdateBillingPeriodSchema,
} from "../validators/billingPeriod.schema";

const router = Router({ mergeParams: true });
const billingController = new BillingController();

const BILLING_ALLOWED_ROLES = [
  Role.SUPER_ADMIN,
  Role.FINANCE_TEAM,
  Role.FINANCE_HEAD,
  Role.PAYROLL_HEAD,
  Role.PAYROLL_ADMINISTRATOR,
  Role.PAYROLL_ANALYST,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.GM,
  Role.GENERAL_HR_MANAGER,
  Role.DIVISION_HEAD,
  Role.DIVISION_ER,
  Role.VISA_TEAM_HEAD,
  Role.VISA_TEAM,
  Role.PAYROLL_TEAM,
];

// Read-only access for the RV Billing Config page (needs the billing period list
// to pick an "effective from" period). Kept separate from BILLING_ALLOWED_ROLES so
// these roles don't gain the create/update/delete billing period abilities.
const BILLING_PERIOD_LIST_ROLES = [
  ...BILLING_ALLOWED_ROLES,
  Role.VISA_REVIEWER,
  Role.VISA_APPROVER,
  Role.POEA_VISA_PROCESSOR,
  Role.HR_DATA_ANALYST,
  ...BILLING_READ_ONLY_ROLES,
];

// View-only billing roles: may read a single period but not delete it.
const BILLING_PERIOD_VIEW_ROLES = [...BILLING_ALLOWED_ROLES, Role.HR_DATA_ANALYST, ...BILLING_READ_ONLY_ROLES];

router.post(
  "/",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.VISA_TEAM_HEAD, Role.PAYROLL_HEAD, Role.PAYROLL_TEAM, Role.PAYROLL_ANALYST, Role.FINANCE_TEAM, Role.FINANCE_HEAD]),
  validate(CreateBillingPeriodSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.createPeriod(req, res);
    res.status(201).json(data);
  }),
);

router.get(
  "/",
  authenticate,
  requireRole(BILLING_PERIOD_LIST_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.listPeriods(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/pending-for-me",
  authenticate,
  requireRole(BILLING_ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.listPeriodsWithPendingApprovals(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/:id",
  authenticate,
  requireRole(BILLING_PERIOD_VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.getPeriodById(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(UpdateBillingPeriodSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.updatePeriod(req, res);
    res.status(200).json(data);
  }),
);

router.delete(
  "/:id",
  authenticate,
  requireRole(BILLING_ALLOWED_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.deletePeriod(req, res);
    res.status(200).json(data);
  }),
);

export default router;
