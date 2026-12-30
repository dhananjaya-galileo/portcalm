import { Router } from "express";
import { memoryUploadSingle } from "../../../middlewares/upload.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import { ContractRenewalController } from "../controller/contract-renewal.controller";

const router = Router();
const controller = new ContractRenewalController();

/** GET /hris/contract-renewal – list approved contract renewals for Onboarding Team */
router.get(
  "/",
  authenticate,
  requireRole([
    Role.ONBOARDING_REVIEWER,
    Role.ONBOARDING_APPROVER,
    Role.GM,
    Role.CEO,
    Role.COO,
    Role.HR_OPS,
    Role.GENERAL_HR_MANAGER,
  ]),
  AsyncErrorHandler.wrap(controller.getPendingList.bind(controller)),
);

/** POST /hris/contract-renewal/:reviewId/generate – Onboarding Reviewer: generate renewal document */
router.post(
  "/:reviewId/generate",
  authenticate,
  requireRole([Role.ONBOARDING_REVIEWER, Role.ONBOARDING_APPROVER]),
  AsyncErrorHandler.wrap(controller.generate.bind(controller)),
);

/** GET /hris/contract-renewal/:reviewId/document – inline PDF view */
router.get(
  "/:reviewId/document",
  authenticate,
  requireRole([
    Role.ONBOARDING_REVIEWER,
    Role.ONBOARDING_APPROVER,
    Role.GM,
    Role.CEO,
    Role.COO,
    Role.GENERAL_HR_MANAGER,
  ]),
  AsyncErrorHandler.wrap(controller.getDocument.bind(controller)),
);

/** POST /hris/contract-renewal/:reviewId/approve – GM approves with optional signature */
router.post(
  "/:reviewId/approve",
  authenticate,
  requireRole([Role.GM, Role.GENERAL_HR_MANAGER]),
  memoryUploadSingle("signature"),
  AsyncErrorHandler.wrap(controller.approve.bind(controller)),
);

export default router;