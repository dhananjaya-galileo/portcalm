import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import { validate } from "../../../middlewares/validate.middleware";
import { HrOpsAllowanceController } from "../controllers/hrOpsAllowance.controller";
import { RejectAllowanceReviewSchema } from "../validators/hrOpsAllowance.schema";

const router = Router();
const controller = new HrOpsAllowanceController();

const hrOpsRoles = requireRole([Role.HR_OPS, Role.HR_MANAGER, Role.SUPER_ADMIN]);
const divisionRoles = requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.SUPER_ADMIN]);

router.use(authenticate);

router.get(
  "/pending",
  hrOpsRoles,
  AsyncErrorHandler.wrap(controller.getPendingAllowanceReviews.bind(controller)),
);

router.post(
  "/:candidateId/confirm-allowance-review",
  hrOpsRoles,
  AsyncErrorHandler.wrap(controller.confirmAllowanceReview.bind(controller)),
);

router.post(
  "/:candidateId/reject-allowance-review",
  hrOpsRoles,
  validate(RejectAllowanceReviewSchema),
  AsyncErrorHandler.wrap(controller.rejectAllowanceReview.bind(controller)),
);

// Division ER / Head: see rejected reviews in their scope and resubmit them
router.get(
  "/allowance-rejections",
  divisionRoles,
  AsyncErrorHandler.wrap(controller.getAllowanceRejections.bind(controller)),
);

router.post(
  "/:candidateId/resubmit-allowance-review",
  divisionRoles,
  AsyncErrorHandler.wrap(controller.resubmitAllowanceReview.bind(controller)),
);

export default router;
