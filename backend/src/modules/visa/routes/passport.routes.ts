import express from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { VisaCommonController } from "../controller/visaCommon.controller";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";

const router = express.Router();
const commonController = new VisaCommonController();

router.post(
  "/passport-acknowledgement/visa-immigration/:visaImmigrationId/generate",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generateDependantPassportAcknowledgement(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/passport-acknowledgement/:employeeId/generate",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generatePassportAcknowledgement(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/passport-handover/visa-immigration/:visaImmigrationId",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.markDependantPassportHandedOver(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/passport-handover/:employeeId",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.markEmployeePassportHandedOver(req, res);
    res.status(200).json(data);
  }),
);

export default router;
