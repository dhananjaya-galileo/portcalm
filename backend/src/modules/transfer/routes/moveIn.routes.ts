import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import { MoveInController } from "../controllers/moveIn.controller";

const router = Router();
const controller = new MoveInController();

router.use(authenticate);
router.use(requireRole([Role.DIVISION_ER, Role.HRBP, Role.SUPER_ADMIN]));

// New-side ER/HRBP: transfers awaiting the Move-In form
router.get("/pending", AsyncErrorHandler.wrap(controller.getPending));
router.get("/history", AsyncErrorHandler.wrap(controller.getHistory));

// Fetch / submit the Move-In form for a specific transfer
router.get("/:id", AsyncErrorHandler.wrap(controller.getById));
router.post("/:id/submit", AsyncErrorHandler.wrap(controller.submitForm));

export default router;
