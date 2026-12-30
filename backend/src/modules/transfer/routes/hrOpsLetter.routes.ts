import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import { HrOpsLetterController } from "../controllers/hrOpsLetter.controller";

const router = Router();
const controller = new HrOpsLetterController();

router.use(authenticate);
router.use(requireRole([Role.HR_OPS, Role.HR_MANAGER, Role.SUPER_ADMIN]));

router.get("/pending", AsyncErrorHandler.wrap(controller.getPendingGeneration));
router.get("/all", AsyncErrorHandler.wrap(controller.getAll));
router.get("/:id/view", AsyncErrorHandler.wrap(controller.viewDraft));
router.post("/:id/generate", AsyncErrorHandler.wrap(controller.generate));

export default router;
