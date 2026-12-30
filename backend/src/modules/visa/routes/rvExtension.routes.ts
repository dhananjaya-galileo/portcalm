import express from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { VisaCommonController } from "../controller/visaCommon.controller";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { validate } from "../../../middlewares/validate.middleware";
import { BulkSubmitExtendRvSchema, SubmitExtendRvSchema } from "../validators/rvRenewal.schema";

const router = express.Router();
const commonController = new VisaCommonController();

router.get(
  "/rv-extension/:employeeId/check-eligibility",
  authenticate,
  requireRole([Role.DIVISION_ER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.checkExtendRvEligibility(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/rv-extension/submit",
  authenticate,
  requireRole([Role.DIVISION_ER]),
  validate(SubmitExtendRvSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.submitExtendRvRequest(req, res);
    res.status(200).json(data);
  }),
);

// Several employees at once; each runs the same eligibility check as a single request
router.post(
  "/rv-extension/bulk-submit",
  authenticate,
  requireRole([Role.DIVISION_ER]),
  validate(BulkSubmitExtendRvSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.bulkSubmitExtendRvRequests(req, res);
    res.status(200).json(data);
  }),
);

export default router;
