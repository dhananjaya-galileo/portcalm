import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { Role } from "../../../config/roles";
import { ClientServiceSettingsController } from "../controllers/clientServiceSettings.controller";
import { clientServiceAgingRulesBodySchema } from "../validators/clientService.schema";

const router = Router();
const controller = new ClientServiceSettingsController();

router.use(authenticate);
// HR Data Analyst configures their own aging alert thresholds here too.
router.use(
  requireRole([Role.CLIENT_SERVICE_HEAD, Role.CLIENT_SERVICE_TEAM, Role.HR_DATA_ANALYST]),
);

/**
 * ===============================
 * CLIENT SERVICE — PERSONAL SETTINGS
 * The only write routes for Client Service: each user edits their own
 * preferences here. Business data stays read-only (clientService.routes.ts).
 * ===============================
 */

router.get("/aging-rules", AsyncErrorHandler.wrap(controller.getAgingRules));

router.put(
  "/aging-rules",
  validate(clientServiceAgingRulesBodySchema),
  AsyncErrorHandler.wrap(controller.saveAgingRules),
);

export default router;
