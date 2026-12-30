import { Router } from "express";
import { memoryUploadSingle } from "../../../middlewares/upload.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import { ContractAllowanceController } from "../controller/contract-allowance.controller";

const router = Router();
const controller = new ContractAllowanceController();

router.get(
  "/",
  authenticate,
  requireRole([
    Role.HR_OPS,
    Role.HR_MANAGER,
    Role.GM,
    Role.CEO,
    Role.COO,
    Role.SENIOR_MANAGER_HR,
    Role.GENERAL_HR_MANAGER,
  ]),
  AsyncErrorHandler.wrap(controller.getPendingList.bind(controller)),
);

/** POST /hris/contract-allowances/:reviewId/generate – HR Ops: generate allowance letter */
router.post(
  "/:reviewId/generate",
  authenticate,
  requireRole([Role.HR_OPS]),
  AsyncErrorHandler.wrap(controller.generate.bind(controller)),
);

/** GET /hris/contract-allowances/:reviewId/document – inline PDF view */
router.get(
  "/:reviewId/document",
  authenticate,
  requireRole([Role.HR_OPS, Role.HR_MANAGER, Role.GM, Role.CEO, Role.COO, Role.EMPLOYEE, Role.GENERAL_HR_MANAGER]),
  AsyncErrorHandler.wrap(controller.getDocument.bind(controller)),
);

/** GET /hris/contract-allowances/:reviewId/document-url – signed URL */
router.get(
  "/:reviewId/document-url",
  authenticate,
  requireRole([Role.HR_OPS, Role.GM, Role.CEO, Role.COO, Role.GENERAL_HR_MANAGER]),
  AsyncErrorHandler.wrap(controller.getDocumentUrl.bind(controller)),
);

/** POST /hris/contract-allowances/:reviewId/approve – GM approves with optional signature */
router.post(
  "/:reviewId/approve",
  authenticate,
  requireRole([Role.GM, Role.GENERAL_HR_MANAGER]),
  memoryUploadSingle("signature"),
  AsyncErrorHandler.wrap(controller.approve.bind(controller)),
);

export default router;