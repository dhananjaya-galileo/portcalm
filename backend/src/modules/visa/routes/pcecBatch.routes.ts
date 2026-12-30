import express from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { VisaCommonController } from "../controller/visaCommon.controller";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { handleMulterError, uploadLocalStorage } from "../../../middlewares/upload.middleware";
import { validateParams } from "../../../middlewares/validate.middleware";
import { PcecBatchIdParamsSchema } from "../validators/rvApplication.schema";

const router = express.Router();
const commonController = new VisaCommonController();

router.get(
  "/pcec-batches/open",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getOpenPcecBatches(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/pcec-batches/generate",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generatePcecBatches(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/pcec-batches",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getPcecBatches(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/pcec-batch-info",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.CEO, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getPcecBatchInfo(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/pcec-batch/employee/:employeeId/cover-letter",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  uploadLocalStorage.single("pcecCoverLetter"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.uploadRestampingCoverLetter(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/pcec-batch/:batchId",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.CEO, Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getPcecBatchById(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/pcec-batch/:batchId/candidates",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.CEO, Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getPcecBatchCandidates(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/pcec-batch/:batchId/employees",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.CEO, Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getPcecBatchEmployees(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/pcec-batch/:batchId/generate-documents",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generatePcecBatchDocuments(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/pcec-batch/:batchId/generate-visa-process-contract",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generatePcecVisaProcessContract(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/pcec-batch/:batchId/approve-visa-process-contract",
  authenticate,
  requireRole([Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.approvePcecVisaProcessContracts(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/pcec-batch/:batchId/generate-recommendation-letter",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generatePcecRecommendationLetter(req, res);
    res.status(200).json(data);
  }),
);

// Re-stamping batches: new RV application per employee (new passport details)
router.post(
  "/pcec-batch/:batchId/generate-rv-application",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  validateParams(PcecBatchIdParamsSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generatePcecRestampRvApplications(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/pcec-batch/:batchId/download",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.CEO, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const { zipStream, downloadName } = await commonController.downloadPcecBatchDocuments(req, res);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${downloadName}.zip"`);
    zipStream.pipe(res);
  }),
);

export default router;
