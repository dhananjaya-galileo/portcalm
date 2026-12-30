import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate, validateParams } from "../../../middlewares/validate.middleware";
import { Role } from "../../../config/roles";
import { EpfTrackingController } from "../controllers/epfTracking.controller";
import {
  epfTrackingItemBodySchema,
  epfTrackingItemParamSchema,
  epfTrackingSettingsBodySchema,
} from "../validators/epfTracking.schema";

/**
 * HRBP EPF / ETF tracking — write endpoints. The service only allows changes
 * for employees in the caller's assigned sub-divisions. The read-only pending
 * report lives on the HRBP report routes (/hrbp-reports/epf-tracking).
 */
const router = Router();
const controller = new EpfTrackingController();

router.use(authenticate);

// Mark (done: true) or un-mark (done: false) one EPF item for an employee.
router.patch(
  "/employees/:employeeId/items/:item",
  requireRole([Role.HRBP, Role.HRBP_HEAD]),
  validateParams(epfTrackingItemParamSchema),
  validate(epfTrackingItemBodySchema),
  AsyncErrorHandler.wrap(controller.setItem),
);

// Due-day settings (days after joining each item is due): HRBP Head only.
router.put(
  "/settings",
  requireRole([Role.HRBP_HEAD]),
  validate(epfTrackingSettingsBodySchema),
  AsyncErrorHandler.wrap(controller.updateSettings),
);

export default router;
