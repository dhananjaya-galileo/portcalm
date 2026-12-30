import { Router } from "express";
import { memoryUploadSingle } from "../../../middlewares/upload.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import { FinalApprovalController } from "../controllers/finalApproval.controller";

const router = Router();
const controller = new FinalApprovalController();

// Broad management-role gate — the service layer enforces that only the
// role currently configured in InternalTransferLetterSettings may act.
router.use(authenticate);
router.use(
  requireRole([
    Role.GM,
    Role.CEO,
    Role.COO,
    Role.SENIOR_MANAGER_HR,
    Role.GENERAL_HR_MANAGER,
    Role.SUPER_ADMIN,
  ]),
);

router.get("/pending", AsyncErrorHandler.wrap(controller.getPending));
router.get("/history", AsyncErrorHandler.wrap(controller.getHistory));
router.get("/:id/view", AsyncErrorHandler.wrap(controller.viewDraft));
router.post("/:id/approve", memoryUploadSingle("signature"), AsyncErrorHandler.wrap(controller.approve));
router.post("/:id/reject", AsyncErrorHandler.wrap(controller.reject));

export default router;
