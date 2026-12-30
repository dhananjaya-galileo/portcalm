import express from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { VisaCommonController } from "../controller/visaCommon.controller";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { handleMulterError, uploadLocalStorage } from "../../../middlewares/upload.middleware";

const router = express.Router();
const commonController = new VisaCommonController();

router.post(
  "/invitation-letter/:candidateId/generate",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.generateInvitationLetter(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/invitation-letters/approve",
  authenticate,
  requireRole([Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER]),
  uploadLocalStorage.single("signature"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.approveInvitationLetters(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/dependant-invitation-letters/pending",
  authenticate,
  requireRole([Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getDependantsWithPendingInviteLetter(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/dependant-invitation-letters/approved",
  authenticate,
  requireRole([Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.getDependantsWithApprovedInviteLetter(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/dependant-invitation-letters/approve",
  authenticate,
  requireRole([Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER]),
  uploadLocalStorage.single("signature"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await commonController.approveDependantInvitationLetters(req, res);
    res.status(200).json(data);
  }),
);

export default router;
