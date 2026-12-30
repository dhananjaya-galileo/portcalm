import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { Role } from "../../../config/roles";
import { BillingController } from "../controllers/billing.controller";
import { SetRvBillingDateFieldSchema } from "../validators/subDivisionRvBillingConfig.schema";

const router = Router();
const billingController = new BillingController();

const RV_CONFIG_ROLES = [
  Role.SUPER_ADMIN,
  Role.VISA_TEAM_HEAD,
  Role.VISA_TEAM,
  Role.VISA_REVIEWER,
  Role.VISA_APPROVER,
  Role.POEA_VISA_PROCESSOR,
];

/**
 * PATCH /billing/subdivisions/:subdivisionCode/rv-billing-config
 * Switches a subdivision between RV_ISSUE_DATE / RV_PAYMENT_DATE, effective from
 * a real BillingPeriod's start date. Never mutates history — closes the prior
 * row and opens a new one.
 * Body: { rvBillingDateField, effectiveFromBillingPeriodId }
 */
router.patch(
  "/:subdivisionCode/rv-billing-config",
  authenticate,
  requireRole(RV_CONFIG_ROLES),
  validate(SetRvBillingDateFieldSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.setRvBillingDateField(req, res);
    res.status(200).json(data);
  }),
);

/**
 * GET /billing/subdivisions/:subdivisionCode/rv-billing-config/history
 * Full change history for this subdivision's RV billing date source.
 */
router.get(
  "/:subdivisionCode/rv-billing-config/history",
  authenticate,
  requireRole(RV_CONFIG_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await billingController.getRvBillingDateFieldHistory(req, res);
    res.status(200).json(data);
  }),
);

export default router;
