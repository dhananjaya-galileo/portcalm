import express from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { VisaCommonController } from "../controller/visaCommon.controller";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { handleMulterError, uploadLocalStorage } from "../../../middlewares/upload.middleware";

const router = express.Router();
const commonController = new VisaCommonController();

router.get(
  "/rv-request-batch-info",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.CEO, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getRvRequestBatchInfo(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/rv-request-batch",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getAllRvRequestBatches(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/rv-request-batch/:batchId/generate",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generateRvRequestBatches(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/rv-request-batch/:batchId/close",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.closeRvRequestBatch(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/rv-request-batch/:batchId/employees",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getRvRequestBatchEmployees(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/rv-request-batch/:batchId/download",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const { zipStream, downloadName } = await commonController.downloadRvRequestBatchDocuments(req, res);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${downloadName}.zip"`);
    zipStream.pipe(res);
  }),
);

router.post(
  "/rv-request/approve",
  authenticate,
  requireRole([Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER]),
  uploadLocalStorage.single("signature"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.approveRvRequests(req, res);
    res.status(200).json(data);
  }),
);

export default router;
