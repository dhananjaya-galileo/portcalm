import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { validate, validateQuery } from "../../../middlewares/validate.middleware";
import { adminAnalyticsController } from "../controllers/adminAnalytics.controller";
import { reportScheduleController } from "../controllers/reportSchedule.controller";
import {
  analyticsQuerySchema,
  createReportScheduleSchema,
  exportQuerySchema,
  toggleScheduleSchema,
  updateReportScheduleSchema,
} from "../validators/adminReports.schema";

const router = Router();

const superAdminOnly = [authenticate, requireRole([Role.SUPER_ADMIN])];

router.get(
  "/catalog",
  ...superAdminOnly,
  AsyncErrorHandler.wrap(async (req, res) => {
    await adminAnalyticsController.getReportCatalog(req, res);
  }),
);

router.get(
  "/filter-options",
  ...superAdminOnly,
  AsyncErrorHandler.wrap(async (req, res) => {
    await adminAnalyticsController.getFilterOptions(req, res);
  }),
);

router.get(
  "/summary",
  ...superAdminOnly,
  validateQuery(analyticsQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    await adminAnalyticsController.getSummary(req, res);
  }),
);

router.get(
  "/monthly-summary",
  ...superAdminOnly,
  validateQuery(exportQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    await adminAnalyticsController.getMonthlySummary(req, res);
  }),
);

router.get(
  "/reports/:reportKey",
  ...superAdminOnly,
  validateQuery(analyticsQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    await adminAnalyticsController.getReport(req, res);
  }),
);

router.get(
  "/reports/:reportKey/export",
  ...superAdminOnly,
  validateQuery(exportQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    await adminAnalyticsController.exportReport(req, res);
  }),
);

router.get(
  "/email-health",
  ...superAdminOnly,
  AsyncErrorHandler.wrap(async (req, res) => {
    await reportScheduleController.getEmailHealth(req, res);
  }),
);

router.get(
  "/schedules",
  ...superAdminOnly,
  AsyncErrorHandler.wrap(async (req, res) => {
    await reportScheduleController.list(req, res);
  }),
);

router.get(
  "/schedules/:id",
  ...superAdminOnly,
  AsyncErrorHandler.wrap(async (req, res) => {
    await reportScheduleController.getById(req, res);
  }),
);

router.post(
  "/schedules",
  ...superAdminOnly,
  validate(createReportScheduleSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    await reportScheduleController.create(req, res);
  }),
);

router.put(
  "/schedules/:id",
  ...superAdminOnly,
  validate(updateReportScheduleSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    await reportScheduleController.update(req, res);
  }),
);

router.patch(
  "/schedules/:id/toggle",
  ...superAdminOnly,
  validate(toggleScheduleSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    await reportScheduleController.toggleActive(req, res);
  }),
);

router.delete(
  "/schedules/:id",
  ...superAdminOnly,
  AsyncErrorHandler.wrap(async (req, res) => {
    await reportScheduleController.delete(req, res);
  }),
);

router.post(
  "/schedules/:id/send-now",
  ...superAdminOnly,
  AsyncErrorHandler.wrap(async (req, res) => {
    await reportScheduleController.sendNow(req, res);
  }),
);

export default router;
