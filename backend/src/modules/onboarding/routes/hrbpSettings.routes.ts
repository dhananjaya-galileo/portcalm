import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { Role } from "../../../config/roles";
import { HrbpReportsController } from "../controllers/hrbpReports.controller";
import { clientServiceAgingRulesBodySchema } from "../validators/clientService.schema";

/**
 * HRBP / HRBP Head personal settings: each user's own aging alert
 * thresholds. The daily HRBP aging alert job notifies the user when items in
 * their assigned sub-divisions have waited that long.
 */
const router = Router();
const controller = new HrbpReportsController();

router.use(authenticate);
router.use(requireRole([Role.HRBP, Role.HRBP_HEAD]));

router.get("/aging-rules", AsyncErrorHandler.wrap(controller.getAgingRules));

router.put(
  "/aging-rules",
  validate(clientServiceAgingRulesBodySchema),
  AsyncErrorHandler.wrap(controller.saveAgingRules),
);

export default router;
