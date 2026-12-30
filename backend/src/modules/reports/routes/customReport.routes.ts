import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate, validateParams, validateQuery } from "../../../middlewares/validate.middleware";
import { Role } from "../../../config/roles";
import { CustomReportController } from "../controllers/customReport.controller";
import {
  customReportExportSchema,
  customReportOptionsQuerySchema,
  customReportRunSchema,
  savedCustomReportBodySchema,
  savedCustomReportIdParamSchema,
} from "../validators/customReport.schema";

/**
 * ===============================
 * CUSTOM REPORT BUILDER — HR Data Analyst
 * Run / export never change data (POST only because the report
 * configuration is a JSON body). Saved reports are private to their owner.
 * ===============================
 */
const router = Router();
const controller = new CustomReportController();

router.use(authenticate);
router.use(requireRole([Role.HR_DATA_ANALYST]));

router.get("/catalog", AsyncErrorHandler.wrap(controller.getCatalog));

router.get(
  "/filter-options",
  validateQuery(customReportOptionsQuerySchema),
  AsyncErrorHandler.wrap(controller.getFilterOptions),
);

router.post("/run", validate(customReportRunSchema), AsyncErrorHandler.wrap(controller.run));

router.post("/export", validate(customReportExportSchema), AsyncErrorHandler.wrap(controller.export));

router.get("/saved", AsyncErrorHandler.wrap(controller.listSaved));

router.post("/saved", validate(savedCustomReportBodySchema), AsyncErrorHandler.wrap(controller.createSaved));

router.get(
  "/saved/:id",
  validateParams(savedCustomReportIdParamSchema),
  AsyncErrorHandler.wrap(controller.getSaved),
);

router.put(
  "/saved/:id",
  validateParams(savedCustomReportIdParamSchema),
  validate(savedCustomReportBodySchema),
  AsyncErrorHandler.wrap(controller.updateSaved),
);

router.delete(
  "/saved/:id",
  validateParams(savedCustomReportIdParamSchema),
  AsyncErrorHandler.wrap(controller.deleteSaved),
);

export default router;
