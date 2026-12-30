import express from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { VisaCommonController } from "../controller/visaCommon.controller";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { handleMulterError, uploadLocalStorage } from "../../../middlewares/upload.middleware";
import { validateQuery } from "../../../middlewares/validate.middleware";
import { DieBatchCandidatesQuerySchema } from "../validators/dieBatch.schema";

const router = express.Router();
const commonController = new VisaCommonController();

router.get(
  "/die-request-batch",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER, Role.CEO, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getAllDieRequestBatches(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/die-request-batch/open",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getOpenDieBatches(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/die-request-batch",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  uploadLocalStorage.single("coverLetter"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.createDieRequestBatch(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/die-request-batch/:batchId/download",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const { zipStream, downloadName } = await commonController.downloadDieRequestBatch(req, res);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${downloadName}.zip"`);
    zipStream.pipe(res);
  }),
);

router.get(
  "/die-request-batch/:batchId/candidates",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  validateQuery(DieBatchCandidatesQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getDieBatchCandidates(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/die-request-batch/:batchId/employees",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getDieBatchEmployees(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/die-request-batch/:batchId/approve",
  authenticate,
  requireRole([Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.approveDieRequestBatch(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/die-request-batch/:batchId/close",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.closeDieRequestBatch(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/die-request-batch/:batchId/generate-request-letter",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generateRequestLetterToDie(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/die-request-batch/:batchId/candidates",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.addCandidatesToDieBatch(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/die-request-batch/:batchId/employees",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.addEmployeesToDieBatch(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/die-request-batch/:batchId/employee/:employeeId/pcec-cover-letter",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  uploadLocalStorage.single("pcecCoverLetter"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.uploadEmployeePcecCoverLetter(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/die-request-batch/:batchId/visa-immigration/:visaImmigrationId/generate-invitation-letter",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generateInvitationLetterForEmployeeDependant(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/die-request-batch/:batchId/visa-immigration/:visaImmigrationId/le-payment",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  uploadLocalStorage.single("paymentSlip"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.uploadEmployeeDependantLePayment(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/die-request-batch/:batchId/employee/:employeeId/visa-immigration/:visaImmigrationId/le-cover-letter",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  uploadLocalStorage.single("leCoverLetter"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.uploadEmployeeDependantLeCoverLetter(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/die-request-batch/:batchId/pcec-cover-letter/bulk",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  uploadLocalStorage.single("pcecCoverLetter"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.uploadPcecCoverLetterBulk(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/die-request-batch/:batchId/entries/remove",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.removeDieBatchEntry(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/die-request-batch/:batchId/entries/move",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.moveDieBatchEntry(req, res);
    res.status(200).json(data);
  }),
);

export default router;
