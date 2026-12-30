import express from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { VisaCommonController } from "../controller/visaCommon.controller";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate, validateQuery } from "../../../middlewares/validate.middleware";
import { Role } from "../../../config/roles";
import { BulkApproveRenewalSchema, RenewalTrackerQuerySchema } from "../validators/rvRenewal.schema";

const router = express.Router();
const commonController = new VisaCommonController();

router.get(
  "/rv-renewal/approvals",
  authenticate,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getRenewalEventsForApproval(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/rv-renewal/events",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getRenewalEventsByDivision(req, res);
    res.status(200).json(data);
  }),
);

// All upcoming / in-flight renewals: division roles see their own division, visa roles all
router.get(
  "/rv-renewal/tracker",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.VISA_TEAM_HEAD, Role.VISA_TEAM]),
  validateQuery(RenewalTrackerQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getRenewalTracker(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/rv-renewal/events/:eventId/action",
  authenticate,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.actOnRenewalApproval(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/rv-renewal/events/bulk-approve",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  validate(BulkApproveRenewalSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.bulkApproveRenewals(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/rv-renewal/events/:eventId/resubmit",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.reapplyRenewalEvent(req, res);
    res.status(200).json(data);
  }),
);

export default router;
