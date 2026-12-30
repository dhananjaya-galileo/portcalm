import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import { MoveOutController } from "../controllers/moveOut.controller";

const router = Router();
const controller = new MoveOutController();

router.use(authenticate);

// Old-side ER/HRBP: fill and submit the Move-Out checklist
router.get(
  "/pending",
  requireRole([Role.DIVISION_ER, Role.HRBP, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(controller.getPendingChecklist),
);
router.post(
  "/:id/submit",
  requireRole([Role.DIVISION_ER, Role.HRBP, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(controller.submitChecklist),
);
router.get(
  "/history",
  requireRole([Role.DIVISION_ER, Role.HRBP, Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(controller.getHistory),
);

// Old-side Division Head: approve/reject the submitted checklist
router.get(
  "/pending-approval",
  requireRole([Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(controller.getPendingApproval),
);
router.post(
  "/:id/approve",
  requireRole([Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(controller.approve),
);
router.post(
  "/:id/reject",
  requireRole([Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(controller.reject),
);

router.get(
  "/:id",
  requireRole([Role.DIVISION_ER, Role.HRBP, Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(controller.getById),
);

export default router;
