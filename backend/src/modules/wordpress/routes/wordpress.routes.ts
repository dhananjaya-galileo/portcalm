import { Router } from "express";
import { WordpressController } from "../controller/wordpress.controller";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import { WordpressApproveSchema } from "../validators/wordpress.schema";

const router = Router();
const controller = new WordpressController();

// Creates or updates a CALM account and emails its login details, so only a Super Admin may call it.
router.post(
  "/approve",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(WordpressApproveSchema),
  AsyncErrorHandler.wrap(controller.approveCandidate)
);

export default router;
