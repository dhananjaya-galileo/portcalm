import express from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate, validateParams, validateQuery } from "../../../middlewares/validate.middleware";
import { Role } from "../../../config/roles";
import { handleMulterError, uploadLocalStorage } from "../../../middlewares/upload.middleware";
import { BalancePeriodController } from "../controller/balancePeriod.controller";
import { VisaImmigrationIdParamsSchema } from "../validators/visaPenalty.schema";
import {
  ListBalancePeriodQuerySchema,
  SetBalancePeriodPassportSubmissionSchema,
  UploadBalancePeriodStampSchema,
} from "../validators/balancePeriod.schema";

const router = express.Router();
const controller = new BalancePeriodController();

// The balance-period DIE submission date is saved through the RV penalty routes
const BALANCE_PERIOD_ROLES = [Role.VISA_TEAM, Role.VISA_TEAM_HEAD];

router.get(
  "/balance-period",
  authenticate,
  requireRole(BALANCE_PERIOD_ROLES),
  validateQuery(ListBalancePeriodQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getPending(req, res);
    res.status(200).json(data);
  }),
);

router.put(
  "/balance-period/:visaImmigrationId/passport-submission",
  authenticate,
  requireRole(BALANCE_PERIOD_ROLES),
  validateParams(VisaImmigrationIdParamsSchema),
  validate(SetBalancePeriodPassportSubmissionSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.setPassportSubmissionDate(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/balance-period/:visaImmigrationId/stamp",
  authenticate,
  requireRole(BALANCE_PERIOD_ROLES),
  validateParams(VisaImmigrationIdParamsSchema),
  uploadLocalStorage.single("stamp"),
  handleMulterError,
  validate(UploadBalancePeriodStampSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.uploadStamp(req, res);
    res.status(200).json(data);
  }),
);

export default router;
