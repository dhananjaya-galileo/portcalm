import { Router } from "express";
import { Role } from "../../../config/roles";
import { authenticate } from "../../../middlewares/auth.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import {
  INDUCTION_ACK_ROLES,
  INDUCTION_ADMIN_ROLES,
  INDUCTION_BOOKING_ROLES,
  INDUCTION_DASHBOARD_ROLES,
  INDUCTION_REFRESHER_VIEW_ROLES,
  INDUCTION_REVIEWER_ROLES,
} from "../constants/induction.constants";
import { inductionController } from "../controllers/induction.controller";
import {
  BlockDatesSchema,
  CancelOrRescheduleSchema,
  CompleteSessionSchema,
  CreateHolidaySchema,
  CreateSlotsSchema,
  CustomReportRunSchema,
  DecideCancellationSchema,
  ManualCreateInductionRequestSchema,
  ManualReminderSchema,
  RequestToBookSchema,
  RespondReassignmentSchema,
  ReviewInductionBookingSchema,
  SaveCustomReportSchema,
  SubmitInductionBookingSchema,
  UpdateInductionSettingsSchema,
  UpdateSlotSchema,
  UpdateTemplateSchema,
  UpsertVenueSchema,
} from "../validators/induction.schema";

const router = Router();

// ─── Public Self-Service Acknowledgment (Token-Verified) ──────────────────────
router.get(
  "/acknowledge/token/:token",
  AsyncErrorHandler.wrap(inductionController.getAcknowledgmentByToken),
);
router.post(
  "/acknowledge/token/:token",
  AsyncErrorHandler.wrap(inductionController.recordAcknowledgmentByToken),
);

// All remaining routes require authentication
router.use(authenticate);

// ─── Setup & Configuration (Onboarding Head / Super Admin) ────────────────────
router.get(
  "/settings",
  requireRole(INDUCTION_REFRESHER_VIEW_ROLES),
  AsyncErrorHandler.wrap(inductionController.getSettings),
);
router.patch(
  "/settings",
  requireRole(INDUCTION_ADMIN_ROLES),
  validate(UpdateInductionSettingsSchema),
  AsyncErrorHandler.wrap(inductionController.updateSettings),
);

router.get(
  "/venues",
  requireRole(INDUCTION_REFRESHER_VIEW_ROLES),
  AsyncErrorHandler.wrap(inductionController.listVenues),
);
router.post(
  "/venues",
  requireRole(INDUCTION_ADMIN_ROLES),
  validate(UpsertVenueSchema),
  AsyncErrorHandler.wrap(inductionController.createVenue),
);
router.patch(
  "/venues/:id",
  requireRole(INDUCTION_ADMIN_ROLES),
  validate(UpsertVenueSchema.partial()),
  AsyncErrorHandler.wrap(inductionController.updateVenue),
);
router.delete(
  "/venues/:id",
  requireRole(INDUCTION_ADMIN_ROLES),
  AsyncErrorHandler.wrap(inductionController.deleteVenue),
);

router.get(
  "/holidays",
  requireRole(INDUCTION_REFRESHER_VIEW_ROLES),
  AsyncErrorHandler.wrap(inductionController.listHolidays),
);
router.post(
  "/holidays",
  requireRole(INDUCTION_ADMIN_ROLES),
  validate(CreateHolidaySchema),
  AsyncErrorHandler.wrap(inductionController.createHoliday),
);
router.delete(
  "/holidays/:id",
  requireRole(INDUCTION_ADMIN_ROLES),
  AsyncErrorHandler.wrap(inductionController.deleteHoliday),
);

router.get(
  "/blocked-dates",
  requireRole(INDUCTION_REFRESHER_VIEW_ROLES),
  AsyncErrorHandler.wrap(inductionController.listBlockedDates),
);
router.post(
  "/blocked-dates",
  requireRole(INDUCTION_ADMIN_ROLES),
  validate(BlockDatesSchema),
  AsyncErrorHandler.wrap(inductionController.blockDates),
);
router.delete(
  "/blocked-dates/:id",
  requireRole(INDUCTION_ADMIN_ROLES),
  AsyncErrorHandler.wrap(inductionController.unblockDate),
);

router.get(
  "/templates",
  requireRole(INDUCTION_ADMIN_ROLES),
  AsyncErrorHandler.wrap(inductionController.listTemplates),
);
router.patch(
  "/templates/:eventKey",
  requireRole(INDUCTION_ADMIN_ROLES),
  validate(UpdateTemplateSchema),
  AsyncErrorHandler.wrap(inductionController.updateTemplate),
);

router.get(
  "/slots",
  requireRole([...INDUCTION_REVIEWER_ROLES, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(inductionController.listSlots),
);
router.post(
  "/slots",
  requireRole(INDUCTION_ADMIN_ROLES),
  validate(CreateSlotsSchema),
  AsyncErrorHandler.wrap(inductionController.createSlots),
);
router.patch(
  "/slots/:id",
  requireRole(INDUCTION_ADMIN_ROLES),
  validate(UpdateSlotSchema),
  AsyncErrorHandler.wrap(inductionController.updateSlot),
);
router.delete(
  "/slots/:id",
  requireRole(INDUCTION_ADMIN_ROLES),
  AsyncErrorHandler.wrap(inductionController.deleteSlot),
);

// ─── Sync, Requests & Available Calendar ──────────────────────────────────────
router.post(
  "/sync",
  requireRole([...INDUCTION_REVIEWER_ROLES, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(inductionController.syncNow),
);
router.post(
  "/run-reminders",
  requireRole(INDUCTION_ADMIN_ROLES),
  AsyncErrorHandler.wrap(inductionController.runRemindersNow),
);

router.get(
  "/requests",
  requireRole(INDUCTION_REFRESHER_VIEW_ROLES),
  AsyncErrorHandler.wrap(inductionController.listRequests),
);
router.post(
  "/requests/manual",
  requireRole(INDUCTION_BOOKING_ROLES),
  validate(ManualCreateInductionRequestSchema),
  AsyncErrorHandler.wrap(inductionController.manualCreateRequests),
);

router.get(
  "/calendar/available-slots",
  requireRole(INDUCTION_BOOKING_ROLES),
  AsyncErrorHandler.wrap(inductionController.getAvailableSlots),
);

// ─── Booking, Review, Reassignment & Cancellation ─────────────────────────────
router.post(
  "/bookings",
  requireRole(INDUCTION_BOOKING_ROLES),
  validate(SubmitInductionBookingSchema),
  AsyncErrorHandler.wrap(inductionController.submitBooking),
);
router.post(
  "/bookings/:bookingId/review",
  requireRole(INDUCTION_REVIEWER_ROLES),
  validate(ReviewInductionBookingSchema),
  AsyncErrorHandler.wrap(inductionController.reviewBooking),
);
router.post(
  "/bookings/:bookingId/reassignment-response",
  requireRole(INDUCTION_BOOKING_ROLES),
  validate(RespondReassignmentSchema),
  AsyncErrorHandler.wrap(inductionController.respondToReassignment),
);
router.post(
  "/bookings/:bookingId/cancel-or-reschedule",
  requireRole(INDUCTION_BOOKING_ROLES),
  validate(CancelOrRescheduleSchema),
  AsyncErrorHandler.wrap(inductionController.cancelOrReschedule),
);

router.get(
  "/cancellations/pending",
  requireRole([...INDUCTION_REVIEWER_ROLES, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(inductionController.listPendingCancellations),
);
router.post(
  "/cancellations/:id/decide",
  requireRole(INDUCTION_ADMIN_ROLES),
  validate(DecideCancellationSchema),
  AsyncErrorHandler.wrap(inductionController.decideCancellation),
);

// ─── Reminders & Session Day ──────────────────────────────────────────────────
router.post(
  "/requests/request-to-book",
  requireRole(INDUCTION_REVIEWER_ROLES),
  validate(RequestToBookSchema),
  AsyncErrorHandler.wrap(inductionController.sendRequestToBook),
);
router.post(
  "/requests/manual-reminder",
  requireRole(INDUCTION_REVIEWER_ROLES),
  validate(ManualReminderSchema),
  AsyncErrorHandler.wrap(inductionController.sendManualReminder),
);

router.get(
  "/sessions/:slotId/roster",
  requireRole(INDUCTION_REVIEWER_ROLES),
  AsyncErrorHandler.wrap(inductionController.getSessionRoster),
);
router.post(
  "/sessions/:slotId/complete",
  requireRole(INDUCTION_REVIEWER_ROLES),
  validate(CompleteSessionSchema),
  AsyncErrorHandler.wrap(inductionController.completeSession),
);

// ─── Employee Acknowledgment ──────────────────────────────────────────────────
router.post(
  "/requests/:requestId/acknowledge",
  requireRole(INDUCTION_ACK_ROLES),
  AsyncErrorHandler.wrap(inductionController.recordAcknowledgment),
);

// ─── Audit, Dashboard & Reports ───────────────────────────────────────────────
router.get(
  "/audit-trail",
  requireRole(INDUCTION_REFRESHER_VIEW_ROLES),
  AsyncErrorHandler.wrap(inductionController.getAuditTrail),
);

router.get(
  "/dashboard",
  requireRole(INDUCTION_DASHBOARD_ROLES),
  AsyncErrorHandler.wrap(inductionController.getDashboard),
);
router.get(
  "/dashboard/coverage",
  requireRole(INDUCTION_DASHBOARD_ROLES),
  AsyncErrorHandler.wrap(inductionController.getDashboardCoverage),
);
router.get(
  "/dashboard/upcoming-refreshers",
  requireRole(INDUCTION_DASHBOARD_ROLES),
  AsyncErrorHandler.wrap(inductionController.getUpcomingRefreshers),
);
router.get(
  "/dashboard/drilldown",
  requireRole(INDUCTION_DASHBOARD_ROLES),
  AsyncErrorHandler.wrap(inductionController.getDashboardDrilldown),
);
router.get(
  "/reports/standard/export",
  requireRole(INDUCTION_DASHBOARD_ROLES),
  AsyncErrorHandler.wrap(inductionController.exportStandardExcel),
);
router.get(
  "/reports/custom/catalog",
  requireRole(INDUCTION_DASHBOARD_ROLES),
  AsyncErrorHandler.wrap(inductionController.getCustomReportCatalog),
);
router.post(
  "/reports/custom/run",
  requireRole(INDUCTION_DASHBOARD_ROLES),
  validate(CustomReportRunSchema),
  AsyncErrorHandler.wrap(inductionController.runCustomReport),
);
router.get(
  "/reports/custom/saved",
  requireRole(INDUCTION_DASHBOARD_ROLES),
  AsyncErrorHandler.wrap(inductionController.listSavedReports),
);
router.post(
  "/reports/custom/saved",
  requireRole(INDUCTION_DASHBOARD_ROLES),
  validate(SaveCustomReportSchema),
  AsyncErrorHandler.wrap(inductionController.saveCustomReport),
);
router.delete(
  "/reports/custom/saved/:id",
  requireRole(INDUCTION_DASHBOARD_ROLES),
  AsyncErrorHandler.wrap(inductionController.deleteSavedReport),
);

export default router;
