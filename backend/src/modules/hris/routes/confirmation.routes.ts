import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { uploadLocalStorage } from "../../../middlewares/upload.middleware";
import { ConfirmationController } from "../controller/confirmation.controller";

const router = Router();
const controller = new ConfirmationController();

const executiveRoles = [Role.GM, Role.CEO, Role.SENIOR_MANAGER_HR, Role.COO, Role.GENERAL_HR_MANAGER];
const changeLogRoles = [Role.HR_OPS, Role.DIVISION_HEAD, ...executiveRoles];
router.post(
  "/:reviewId",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.pushToConfirmation(req, res);
    res.status(201).json(data);
  }),
);

router.patch(
  "/:id/division-approve",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.divisionApprove(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/:id/request-corrections",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.requestCorrections(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/:id/resubmit",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.resubmit(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/approved",
  authenticate,
  requireRole([Role.HR_OPS, Role.DIVISION_HEAD, Role.HRBP, Role.HRBP_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getApproved(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/confirmed",
  authenticate,
  requireRole([Role.HR_OPS, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getConfirmedEmployees(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/change-log",
  authenticate,
  requireRole(changeLogRoles),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getChangeLog(req, res);
    res.status(200).json(data);
  }),
);


/**
 * Single approve API for salary increment letter (Ok To Proceed).
 * Senior Manager HR or General Manager. Signature: optional file upload "signature", or from user profile.
 * Same pattern as other document-signing flows: onboarding (sr_manager_sign), visa (sign/sm_sign),
 * petty cash: profile or file → temp path → DocumentService.generatePdfWithSignature → S3 → DB.
 */
router.post(
  "/change-log/:changeLogId/approve",
  authenticate,
  requireRole([Role.GM, Role.GENERAL_HR_MANAGER]),
  uploadLocalStorage.single("signature"),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.approveSalaryIncrementLetter(req, res);
    res.status(200).json(data);
  }),
);


router.post(
  "/:confirmationId/apply-changes",
  authenticate,
  requireRole([Role.HR_OPS, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.applyConfirmationChanges(req, res);
    res.status(200).json(data);
  }),
);

/* =====================================================
   GET PENDING ACKNOWLEDGEMENTS
===================================================== */

router.get(
  "/employee/pending-acknowledgements",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getPendingAcknowledgements(req, res);
    res.status(200).json(data);
  }),
);

/* =====================================================
   EMPLOYEE ACKNOWLEDGE CONFIRMATION
===================================================== */

router.post(
  "/:id/acknowledge",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.employeeAcknowledge(req, res);
    res.status(200).json(data);
  }),
);

export default router;