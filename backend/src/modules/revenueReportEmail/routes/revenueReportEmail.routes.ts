import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { validate, validateQuery } from "../../../middlewares/validate.middleware";
import { revenueReportEmailController } from "../controllers/revenueReportEmail.controller";
import {
  searchStakeholderUsersQuerySchema,
  updateRevenueReportEmailSettingSchema,
} from "../validators/revenueReportEmail.schema";

const router = Router();

const superAdminOnly = [authenticate, requireRole([Role.SUPER_ADMIN])];

/** GET /revenue-report-email/settings — cut-off, stakeholders, next send and send history */
router.get("/settings", ...superAdminOnly, AsyncErrorHandler.wrap(revenueReportEmailController.getSettings));

/** PUT /revenue-report-email/settings */
router.put(
  "/settings",
  ...superAdminOnly,
  validate(updateRevenueReportEmailSettingSchema),
  AsyncErrorHandler.wrap(revenueReportEmailController.updateSettings),
);

/** GET /revenue-report-email/users?search= — active users to pick stakeholders from */
router.get(
  "/users",
  ...superAdminOnly,
  validateQuery(searchStakeholderUsersQuerySchema),
  AsyncErrorHandler.wrap(revenueReportEmailController.searchUsers),
);

/** POST /revenue-report-email/send-now — emails the previous month's report to the stakeholders now */
router.post("/send-now", ...superAdminOnly, AsyncErrorHandler.wrap(revenueReportEmailController.sendNow));

export default router;
