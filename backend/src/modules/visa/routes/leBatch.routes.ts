import express from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { VisaCommonController } from "../controller/visaCommon.controller";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { handleMulterError, uploadLocalStorage } from "../../../middlewares/upload.middleware";
import { VisaTeamStatsCardQuerySchema } from "../../onboarding/validators/divisionDashboardStats.schema";
import { validateQuery } from "../../../middlewares/validate.middleware";

const router = express.Router();
const commonController = new VisaCommonController();

router.get(
  "/le-work-order-batches",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.POEA_VISA_PROCESSOR, Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  validateQuery(VisaTeamStatsCardQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getLeWorkOrderBatches(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/le-work-order-batches/candidates",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.CEO, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getLeOpenBatchesCandidates(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/le-batch-info",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.CEO, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getLeBatchInfo(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/le-batch/:batchId/sign-visa-guarantee",
  authenticate,
  requireRole([Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  uploadLocalStorage.single("signature"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.signVisaGuaranteeLetter(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/le-batch/:batchId/sign-job-order",
  authenticate,
  requireRole([Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  uploadLocalStorage.single("signature"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.signJobOrderLetter(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/le-batch/:batchId/document-urls",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.POEA_VISA_PROCESSOR, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getLeBatchDocumentUrls(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/le-batch/:batchId/sign-visa-process-contract",
  authenticate,
  requireRole([Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  uploadLocalStorage.single("signature"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.signLeReapplyVisaProcessContracts(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/le-batch/:batchId/generate-visa-process-contract",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generateLeReapplyVisaProcessContracts(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/le-batch/:batchId/generate-recommendation-letter",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generateLeReapplyRecommendationLetters(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/le-batch/:batchId/generate-visa-guarantee",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generateVisaGuaranteeLetter(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/le-batch/:batchId/generate-job-order",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generateJobOrderLetter(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/le-batch/:batchId/download",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const { zipStream, downloadName } = await commonController.downloadLeBatchDocuments(req, res);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${downloadName}.zip"`);
    zipStream.pipe(res);
  }),
);

router.get(
  "/le-batch/:batchId/dependants",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.CEO, Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getLeBatchDependants(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/le-batch/:batchId/candidates",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.CEO, Role.SUPER_ADMIN, Role.POEA_VISA_PROCESSOR]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getLeBatchCandidates(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/le-batch/:batchId/generate-petty-cash",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generateLePettyCash(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/le-batch/:batchId/candidates/:candidateId/poea-approved-doc",
  authenticate,
  requireRole([Role.POEA_VISA_PROCESSOR, Role.SUPER_ADMIN]),
  uploadLocalStorage.single("poeaDocument"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.uploadPoeaApprovedDoc(req, res);
    res.status(200).json(data);
  }),
);

export default router;
