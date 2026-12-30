import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { arrivalLetterController } from "../controllers/arrivalLetter.controller";
import {
  GenerateArrivalLetterSchema,
  ApproveArrivalLetterSchema,
  SendArrivalLetterToDieSchema,
  MarkArrivedSchema,
  UpdateArrivalLetterSettingSchema,
} from "../validators/arrivalLetter.schema";

const router = Router();

const internalRoles = [
  Role.SUPER_ADMIN,
  Role.VISA_TEAM,
  Role.VISA_TEAM_HEAD,
  Role.GM,
  Role.HR_MANAGER,
  Role.SENIOR_MANAGER_HR,
];

const approverRoles = [Role.SUPER_ADMIN, Role.GM, Role.VISA_TEAM_HEAD];

const adminRoles = [Role.SUPER_ADMIN, Role.VISA_TEAM_HEAD];

const erRoles = [
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
  Role.SUPER_ADMIN,
  Role.VISA_TEAM,
  Role.VISA_TEAM_HEAD,
];

// Settings
router.get(
  "/settings",
  authenticate,
  requireRole(internalRoles),
  AsyncErrorHandler.wrap(arrivalLetterController.getSettings),
);

router.put(
  "/settings",
  authenticate,
  requireRole(adminRoles),
  validate(UpdateArrivalLetterSettingSchema),
  AsyncErrorHandler.wrap(arrivalLetterController.updateSettings),
);

// List Letters
router.get(
  "/",
  authenticate,
  requireRole(internalRoles),
  AsyncErrorHandler.wrap(arrivalLetterController.list),
);

// Get Letter by ID
router.get(
  "/:id",
  authenticate,
  requireRole(internalRoles),
  AsyncErrorHandler.wrap(arrivalLetterController.getById),
);

// Generate Letter Manually / Immediately
router.post(
  "/generate",
  authenticate,
  requireRole(internalRoles),
  validate(GenerateArrivalLetterSchema),
  AsyncErrorHandler.wrap(arrivalLetterController.generate),
);

// Approve Letter
router.post(
  "/:id/approve",
  authenticate,
  requireRole(approverRoles),
  validate(ApproveArrivalLetterSchema),
  AsyncErrorHandler.wrap(arrivalLetterController.approve),
);

// Send / Resend Letter to DIE
router.post(
  "/:id/send",
  authenticate,
  requireRole(internalRoles),
  validate(SendArrivalLetterToDieSchema),
  AsyncErrorHandler.wrap(arrivalLetterController.sendToDie),
);

// Mark Person as Arrived
router.post(
  "/arrived/:id",
  authenticate,
  requireRole(erRoles),
  validate(MarkArrivedSchema),
  AsyncErrorHandler.wrap(arrivalLetterController.markArrived),
);

// HRBP Arrivals Queue
router.get(
  "/hrbp/arrivals",
  authenticate,
  requireRole([Role.HRBP, Role.HRBP_HEAD, Role.SUPER_ADMIN, Role.VISA_TEAM_HEAD]),
  AsyncErrorHandler.wrap(arrivalLetterController.getHrbpArrivals),
);

router.post(
  "/hrbp/arrivals/:id/confirm",
  authenticate,
  requireRole([Role.HRBP, Role.HRBP_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(arrivalLetterController.confirmHrbpArrival),
);

router.post(
  "/hrbp/arrivals/:id/reject",
  authenticate,
  requireRole([Role.HRBP, Role.HRBP_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(arrivalLetterController.rejectHrbpArrival),
);

export default router;

