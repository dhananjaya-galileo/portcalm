import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import { HrbpHeadTransferController } from "../controllers/hrbpHead.controller";

const router = Router();
const controller = new HrbpHeadTransferController();

router.use(authenticate);
router.use(requireRole([Role.HRBP_HEAD, Role.SUPER_ADMIN]));

// Get all pending transfers for review (old subdivision)
router.get("/pending", AsyncErrorHandler.wrap(controller.getPendingTransfers));

// Get history (approved/rejected) for old subdivision
router.get("/history", AsyncErrorHandler.wrap(controller.getHistory));

// Get single transfer details
router.get("/:id", AsyncErrorHandler.wrap(controller.getTransferById));

// Forward to new HRBP
router.post("/:id/approve", AsyncErrorHandler.wrap(controller.approve));

// Reject transfer
router.post("/:id/reject", AsyncErrorHandler.wrap(controller.reject));

export default router;
