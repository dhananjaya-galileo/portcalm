import express from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { VisaCommonController } from "../controller/visaCommon.controller";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { validateParams, validateQuery } from "../../../middlewares/validate.middleware";
import {
  GenerateRvApplicationParamsSchema,
  GenerateRvApplicationQuerySchema,
} from "../validators/rvApplication.schema";

const router = express.Router();
const commonController = new VisaCommonController();

router.get(
  "/rv-batch-info",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.CEO, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getRvBatchInfo(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/rv-batch",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getRvBatches(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/rv-batch/:batchId/employees",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getRvBatchEmployees(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/rv-batch/:batchId/download-rv-applications",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const { zipStream, downloadName } = await commonController.downloadRvApplicationForms(req, res);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${downloadName}.zip"`);
    zipStream.pipe(res);
  }),
);

// One person per call: the employee, or ?dependantId= in a DEPENDANT batch.
router.post(
  "/rv-batch/:batchId/employees/:employeeId/generate-rv-application",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  validateParams(GenerateRvApplicationParamsSchema),
  validateQuery(GenerateRvApplicationQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generateRvApplicationForms(req, res);
    res.status(200).json(data);
  }),
);

export default router;
