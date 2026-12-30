import { Router } from "express";

import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { Role } from "../../../config/roles";
import { VisaTeamController } from "../controller/visaTeam.controller";
import { validateQuery } from "../../../middlewares/validate.middleware";
import { DivisionDashboardStatsQuerySchema } from "../../onboarding/validators/divisionDashboardStats.schema";
import {
  uploadLocalStorage,
  handleMulterError,
} from "../../../middlewares/upload.middleware";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { VisaTeamStatsCardQuerySchema } from "../../onboarding/validators/divisionDashboardStats.schema";

const router = Router({ mergeParams: true });
const controller = new VisaTeamController();

/* -------------------------------------------------------------------------- */
/*                         DASHBOARD SUMMARY                                  */
/* -------------------------------------------------------------------------- */

router.get(
  "/dashboard-stats",
  authenticate,
  requireRole([Role.VISA_TEAM]),
  validateQuery(DivisionDashboardStatsQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getDashboardStats(req, res);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.status(200).json(data);
  }),
);

router.get(
  "/dashboard-summary",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getDashboardSummary(req, res);
    res.status(200).json(data);
  })
);

/* -------------------------------------------------------------------------- */
/*                               CANDIDATES                                   */
/* -------------------------------------------------------------------------- */

router.get(
  "/review",
  authenticate,
  requireRole([Role.VISA_TEAM]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getCandidate(req, res);
    res.status(200).json(data);
  })
);

router.get(
  "/get-all-candidates/export-excel",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.SUPER_ADMIN]),
  validateQuery(VisaTeamStatsCardQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    await controller.exportCandidatesExcel(req, res);
  })
);

router.get(
  "/get-all-candidates",
  authenticate,
  requireRole([Role.VISA_TEAM]),
  validateQuery(VisaTeamStatsCardQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getAllCandidates(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/approve",
  authenticate,
  requireRole([Role.VISA_TEAM]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.approve(req, res);
    res.status(200).json(data);
  })
);

/* -------------------------------------------------------------------------- */
/*                          APPOINTMENT STATUS                                */
/* -------------------------------------------------------------------------- */

router.post(
  "/update-appointment-status",
  authenticate,
  requireRole([Role.VISA_TEAM]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updateAppointmentStatus(req, res);
    res.status(200).json(data);
  })
);

/* -------------------------------------------------------------------------- */
/*                          RESIDENCE VISA & PAYMENT SLIP                     */
/* -------------------------------------------------------------------------- */

router.post(
  "/update-rv-payment",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD]),
  uploadLocalStorage.fields([
    { name: "paymentSlip", maxCount: 1 },
    { name: "rvStamp", maxCount: 1 },
  ]),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updateRvPayment(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/update-rv-payment/visa-immigration/:visaImmigrationId",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD]),
  uploadLocalStorage.fields([
    { name: "paymentSlip", maxCount: 1 },
    { name: "rvStamp", maxCount: 1 },
  ]),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updateDependantRvPayment(req, res);
    res.status(200).json(data);
  })
);

/* -------------------------------------------------------------------------- */
/*                       ENTRY VISA ISSUE & PAYMENT SLIP                      */
/* -------------------------------------------------------------------------- */

router.post(
  "/update-entry-visa-payment",
  authenticate,
  requireRole([Role.VISA_TEAM]),
  uploadLocalStorage.single("paymentSlip"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updateEntryVisaPayment(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/update-entry-visa-reissue-payment",
  authenticate,
  requireRole([Role.VISA_TEAM]),
  uploadLocalStorage.single("paymentSlip"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updateEntryVisaReissuePayment(req, res);
    res.status(200).json(data);
  })
);

/* -------------------------------------------------------------------------- */
/*                          LE COVER LETTER UPLOAD                            */
/* -------------------------------------------------------------------------- */

router.post(
  "/upload-le-cover-letter",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD]),
  uploadLocalStorage.single("leCoverLetter"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.uploadLeCoverLetter(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/upload-le-cover-letter/visa-immigration/:visaImmigrationId",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD]),
  uploadLocalStorage.single("leCoverLetter"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.uploadDependantLeCoverLetter(req, res);
    res.status(200).json(data);
  })
);

/* -------------------------------------------------------------------------- */
/*                          LE ISSUE DATE & PAYMENT SLIP                      */
/* -------------------------------------------------------------------------- */

router.post(
  "/update-le-payment/visa-immigration/:visaImmigrationId",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD]),
  uploadLocalStorage.single("paymentSlip"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updateDependantLePayment(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/update-le-payment",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD]),
  uploadLocalStorage.fields([
    { name: "paymentSlip", maxCount: 1 },
    { name: "leCoverLetter", maxCount: 1 },
  ]),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updateLePayment(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/update-le-reissue-payment",
  authenticate,
  requireRole([Role.VISA_TEAM]),
  uploadLocalStorage.single("paymentSlip"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updateLeReissuePayment(req, res);
    res.status(200).json(data);
  })
);

/* -------------------------------------------------------------------------- */
/*                          HCU STATUS UPDATE                                 */
/* -------------------------------------------------------------------------- */

router.post(
  "/update-hcu-status/visa-immigration/:visaImmigrationId",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD]),
  uploadLocalStorage.fields([
    { name: "passedReport", maxCount: 1 },
    { name: "healthCheckReceipt", maxCount: 1 },
  ]),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updateDependantHcuStatus(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/update-hcu-status",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD]),
  uploadLocalStorage.fields([
    { name: "passedReport", maxCount: 1 },
    { name: "healthCheckReceipt", maxCount: 1 },
  ]),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updateHcuStatus(req, res);
    res.status(200).json(data);
  })
);

/* -------------------------------------------------------------------------- */
/*                       PASSPORT HANDOVER                                    */
/* -------------------------------------------------------------------------- */

router.post(
  "/update-passport-handover",
  authenticate,
  requireRole([Role.VISA_TEAM]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updatePassportHandover(req, res);
    res.status(200).json(data);
  })
);

/* -------------------------------------------------------------------------- */
/*                       PASSPORT COLLECTED                                  */
/* -------------------------------------------------------------------------- */

router.post(
  "/:employeeId/mark-passport-collected",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.markPassportCollected(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/visa-immigration/:visaImmigrationId/mark-passport-collected",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.markDependantPassportCollected(req, res);
    res.status(200).json(data);
  })
);

/* -------------------------------------------------------------------------- */
/*                    HCU APPOINTMENT CONFIRM RESET                          */
/* -------------------------------------------------------------------------- */

router.put(
  "/not-available-hcu-appointment-confirm/:candidateId",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.resetHcuAppointmentConfirm(req, res);
    res.status(200).json(data);
  })
);

/* -------------------------------------------------------------------------- */
/*                       HCU BOOKING DETAILS & DOCUMENT                       */
/* -------------------------------------------------------------------------- */

router.post(
  "/upload-hcu-booking-details",
  authenticate,
  requireRole([
    Role.VISA_TEAM,
    Role.VISA_TEAM_HEAD,
    Role.DIVISION_ER,
    Role.DIVISION_HEAD,
    Role.SUPER_ADMIN,
  ]),
  uploadLocalStorage.single(DOCUMENT_TYPES.HEALTH_CHECK_BOOKING),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.uploadHcuBookingDetails(req, res);
    res.status(200).json(data);
  })
);

export default router;
