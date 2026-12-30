import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { Role } from "../../../config/roles";
import { BillingController } from "../controllers/billing.controller";
import {
  CreateFlowStepSchema,
  UpdateFlowStepSchema,
  ReplaceApprovalFlowSchema,
} from "../validators/billingApprovalFlow.schema";

const router = Router();
const billingController = new BillingController();

const FLOW_READ_ROLES = [
  Role.SUPER_ADMIN,
  Role.FINANCE_TEAM,
  Role.FINANCE_HEAD,
  Role.FINANCE_CONTROLLER,
  Role.PAYROLL_HEAD,
  Role.PAYROLL_ADMINISTRATOR,
  Role.PAYROLL_ANALYST,
  Role.PAYROLL_TEAM,
  Role.VISA_TEAM_HEAD,
  Role.DIVISION_HEAD,
  Role.DIVISION_ER,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.GM,
  Role.GENERAL_HR_MANAGER,
  Role.HR_DATA_ANALYST,
  Role.ONBOARDING_HEAD,
  Role.HRBP_HEAD,
];

/**
 * GET /billing/approval-flow
 * Returns the current approval flow configuration.
 * Readable by any role that can interact with billing reports.
 */
router.get(
  "/",
  authenticate,
  requireRole(FLOW_READ_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.getApprovalFlow(req, res);
    res.status(200).json(data);
  }),
);

/**
 * PUT /billing/approval-flow
 * Replaces the entire approval flow with a new ordered list of steps.
 * Body: { steps: [{ order, label, allowedRoles }] }
 */
router.put(
  "/",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(ReplaceApprovalFlowSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.replaceApprovalFlow(req, res);
    res.status(200).json(data);
  }),
);

/**
 * POST /billing/approval-flow/steps
 * Adds a single new step to the flow.
 * Body: { order, label, allowedRoles }
 */
router.post(
  "/steps",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(CreateFlowStepSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.createFlowStep(req, res);
    res.status(201).json(data);
  }),
);

/**
 * PATCH /billing/approval-flow/steps/:id
 * Updates a specific flow step.
 */
router.patch(
  "/steps/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(UpdateFlowStepSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.updateFlowStep(req, res);
    res.status(200).json(data);
  }),
);

/**
 * DELETE /billing/approval-flow/steps/:id
 * Removes a step from the flow.
 */
router.delete(
  "/steps/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.deleteFlowStep(req, res);
    res.status(200).json(data);
  }),
);

export default router;
