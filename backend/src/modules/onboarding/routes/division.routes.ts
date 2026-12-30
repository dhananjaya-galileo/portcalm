import { Router } from "express";
import { CandidateController } from "../controllers/candidate.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { validate, validateQuery } from "../../../middlewares/validate.middleware";
import {
  CandidatesStatsCardQuerySchema,
  DashboardSummaryQuerySchema,
  DivisionDashboardStatsQuerySchema,
  ScopedDashboardStatsQuerySchema,
} from "../validators/divisionDashboardStats.schema";
import { CreateCandidateSchema } from "../validators/candidate.schema";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { UpdateFlightAndHealthCheckSchema } from "../validators/divisionUpdate.schema";
import { CreateCoolingPeriodSchema } from "../validators/candidateCoolingPeriod.schema";
import { MarkDivisionErJoinedSchema } from "../validators/markDivisionErJoined.schema";
import { DivisionController } from "../controllers/division.controller";
import {
  CreateDesignationSchema,
  UpdateDesignationSchema,
} from "../validators/designation.schema";
import { userController } from "../../user/controllers/admin.controller";
import {
  uploadLocalStorage,
  uploadLocalStorageLargeFile,
  handleMulterError,
  handleMulterErrorLargeFile,
} from "../../../middlewares/upload.middleware";
import { OnboardingDraftController } from "../controllers/onboardingDraft.controller";
import {
  UpsertOnboardingDraftSchema,
  UploadOnboardingDraftDocumentSchema,
} from "../validators/onboardingDraft.schema";
import {
  SubmitReOnboardingSchema,
  ActOnReOnboardingApprovalSchema,
} from "../validators/reOnboarding.schema";
import { ActOnCancelOrWithdrawApprovalSchema } from "../validators/cancelOrWithdraw.schema";
import multer from "multer";
import { CreateDepartmentSchema } from "../validators/department.schema";

const bulkExcelUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ];
    if (
      allowed.includes(file.mimetype) ||
      file.originalname.toLowerCase().endsWith(".xlsx")
    ) {
      cb(null, true);
    } else {
      cb(new Error("Only XLSX files are allowed"));
    }
  },
});

const router = Router();
const divisionController = new DivisionController();
new CandidateController();
const onboardingDraftController = new OnboardingDraftController();

/* -------------------------------------------------------------------------- */
/*                               DIVISIONS                                   */
/* -------------------------------------------------------------------------- */

router.get(
  "/dashboard-summary",
  authenticate,
  requireRole([
    Role.DIVISION_ER,
    Role.DIVISION_HEAD,
    Role.HRBP,
    Role.HRBP_HEAD,
    Role.HR_OPS,
    Role.ONBOARDING_REVIEWER,
  ]),
  validateQuery(DashboardSummaryQuerySchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await divisionController.getDashboardSummary(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/dashboard-stats",
  authenticate,
  requireRole([Role.DIVISION_ER]),
  validateQuery(DivisionDashboardStatsQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getDivisionErDashboardStats(req, res);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.status(200).json(data);
  }),
);

router.get(
  "/division-head/dashboard-stats",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  validateQuery(ScopedDashboardStatsQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getDivisionHeadDashboardStats(req, res);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.status(200).json(data);
  }),
);

router.get(
  "/sidebar-stats",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await divisionController.getSidebarStats(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/candidates-paginated",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  validateQuery(CandidatesStatsCardQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getCandidatesPaginated(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/candidates-meta",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getCandidatesMetadata(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/get-all-candidates",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await divisionController.getAllCandidates(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/get-candidate/:id",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await divisionController.getById(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/division-er/joined/:candidateId",
  authenticate,
  requireRole([Role.DIVISION_ER]),
  validate(MarkDivisionErJoinedSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await divisionController.markDivisionErJoined(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/division-er/joined/:candidateId/joining-date",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  validate(MarkDivisionErJoinedSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await divisionController.updateDivisionErJoiningDate(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

router.get(
  "/division-head/joined-candidates",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await divisionController.getDivisionHeadJoinedCandidates(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

router.patch(
  "/division-head/confirm-joined/:candidateId",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await divisionController.confirmDivisionHeadJoined(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

router.post(
  "/division-er/resolve-correction/:candidateId",
  authenticate,
  requireRole([Role.DIVISION_ER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.resolveCorrection(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/get-all-le-visa-issued-candidates",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await divisionController.getAllCandidatesByLeVisaIssued(
      req,
      res,
    );
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.status(200).json(data);
  }),
);

router.get(
  "/get-all-le-visa-issued-employees",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getAllEmployeesByLeVisaIssued(req, res);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.status(200).json(data);
  }),
);

router.get(
  "/get-all-le-visa-issued-dependants",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getAllDependantsByLeVisaIssued(req, res);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.status(200).json(data);
  }),
);

router.get(
  "/le-reapply-candidates",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getLeReapplyCandidates(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/le-reapply-history",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getLeReapplyHistory(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/le-reapply-candidates/:candidateId/mark-reapply",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.markCandidateLeReapply(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/division-er/get-all-accepted-candidates",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await divisionController.getDivisionErCandidatesByOfferStatus(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

router.get(
  "/banks",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.getAllBanks(req);
    res.status(200).json(data);
  }),
);

router.get(
  "/banks/:id",
  authenticate,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await userController.getBankById(req);
    res.status(200).json(data);
  }),
);

router.get(
  "/subdivisions/lob/:lobCode",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.SUPER_ADMIN, Role.PAYROLL_ANALYST, Role.PAYROLL_HEAD, Role.HR_DATA_ANALYST]),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await divisionController.getSubDivisionByLobCode(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/my-subdivision-range",
  authenticate,
  requireRole([Role.DIVISION_ER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getMySubdivisionRange(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/get-department",
  authenticate,
  requireRole([
    Role.DIVISION_ER,
    Role.DIVISION_HEAD,
    Role.EMPLOYEE,
    Role.HR_OPS,
    Role.HRBP,
    Role.SUPER_ADMIN,
    Role.PAYROLL_ANALYST,
    Role.PAYROLL_HEAD,
    Role.HR_DATA_ANALYST,
  ]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getAllDepartments(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/employees-by-department",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getEmployeesByDepartment(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/assign-supervisor",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.assignSupervisor(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/assigned-supervisors",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getAssignedSupervisors(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/supervisors/:supervisorId/subordinates",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getSupervisorTree(req, res);
    res.status(200).json(data);
  }),
);

// GET department by ID
router.get(
  "/get-department/:id",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getDepartmentById(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*             DEPARTMENT & DESIGNATION MANAGEMENT (SUPER ADMIN ONLY)         */
/* -------------------------------------------------------------------------- */

router.post(
  "/departments",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(CreateDepartmentSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.createDepartment(req, res);
    res.status(201).json(data);
  }),
);

router.post(
  "/departments/:departmentId/designations",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(CreateDesignationSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.createDesignation(req, res);
    res.status(201).json(data);
  }),
);

router.put(
  "/designations/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  validate(UpdateDesignationSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.updateDesignation(req, res);
    res.status(200).json(data);
  }),
);

router.delete(
  "/designations/:id",
  authenticate,
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.deleteDesignation(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                    ENTRY VISA EMBASSY STAMP REVIEW                         */
/* -------------------------------------------------------------------------- */

router.get(
  "/entry-visa-stamp-candidates",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data =
      await divisionController.getCandidatesWithEntryVisaEmbassyStamp(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/entry-visa-stamp-candidates/:candidateId/approve",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.approveEntryVisaEmbassyStamp(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

router.post(
  "/entry-visa-stamp-candidates/:candidateId/reject",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.rejectEntryVisaEmbassyStamp(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                    HCU APPOINTMENT CANDIDATES                              */
/* -------------------------------------------------------------------------- */

router.get(
  "/get-candidates-for-hcu-appointment",
  authenticate,
  requireRole([Role.VISA_TEAM, Role.VISA_TEAM_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getCandidatesForHcuAppointment(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

router.get(
  "/get-pending-hcu-candidates",
  authenticate,
  requireRole([
    Role.DIVISION_ER,
    Role.DIVISION_HEAD,
    Role.VISA_TEAM,
    Role.VISA_TEAM_HEAD,
    Role.SUPER_ADMIN,
  ]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getCandidatesPendingHcuAppointment(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

router.get(
  "/get-le-completed-for-hcu-booking",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getLeCompletedForHcuBooking(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/get-candidates-for-hcu-slot-confirm",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getCandidatesForHcuSlotConfirmPaginated(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/get-employees-for-hcu-slot-confirm",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getEmployeesForHcuSlotConfirmPaginated(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/get-dependants-for-hcu-slot-confirm",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getDependantsForHcuSlotConfirmPaginated(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/get-hcu-status-update-candidates",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getHcuStatusUpdateCandidates(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                    HCU BATCHES FOR DIVISION ER                             */
/* -------------------------------------------------------------------------- */

router.get(
  "/hcu-batches",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getHcuBatchesForCurrentUser(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/hcu-batches/:batchId/candidates",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getHcuBatchCandidatesForUser(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                    FLIGHT DETAILS & HEALTH CHECK UPDATE                    */
/* -------------------------------------------------------------------------- */

router.put(
  "/update-flight-health/:candidateId",
  authenticate,
  requireRole([
    Role.DIVISION_ER,
    Role.DIVISION_HEAD,
    Role.VISA_TEAM,
    Role.VISA_TEAM_HEAD,
    Role.SUPER_ADMIN,
  ]),
  validate(UpdateFlightAndHealthCheckSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.updateFlightAndHealthCheck(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/arrival-details/:id/approve",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.SUPER_ADMIN, Role.VISA_TEAM_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    await divisionController.approveArrivalDetails(req, res);
  }),
);

router.post(
  "/arrival-details/:id/reject",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.SUPER_ADMIN, Role.VISA_TEAM_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    await divisionController.rejectArrivalDetails(req, res);
  }),
);

router.post(
  "/arrival-details/:id/mark-not-arrived",
  authenticate,
  requireRole([
    Role.DIVISION_ER,
    Role.DIVISION_HEAD,
    Role.SUPER_ADMIN,
    Role.VISA_TEAM,
    Role.VISA_TEAM_HEAD,
  ]),
  AsyncErrorHandler.wrap(async (req, res) => {
    await divisionController.markPersonNotArrived(req, res);
  }),
);

/* -------------------------------------------------------------------------- */
/*                            not joined                                  */
/* -------------------------------------------------------------------------- */

router.get(
  "/check-existing",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.checkExistingRecord(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/cooling-period/check",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.checkCoolingPeriod(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/cooling-period",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getCoolingPeriodCandidates(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/candidates/:candidateId/cooling-period",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  validate(CreateCoolingPeriodSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.pushToCoolingPeriod(req, res);
    res.status(201).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                            RESTAMPING                                      */
/* -------------------------------------------------------------------------- */

router.get(
  "/restamping-events",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getRestampingEvents(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/restamping-events/pending-approval",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.VISA_REVIEWER, Role.VISA_APPROVER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getRestampingEventsForApproval(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

router.post(
  "/restamping-events/:eventId/act",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.VISA_REVIEWER, Role.VISA_APPROVER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.actOnRestampingApproval(req, res);
    res.status(200).json(data);
  }),
);

router.put(
  "/restamping-events/:eventId/restamp-requests/:requestId",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.updateRestampRequest(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/restamping-events/:eventId/reapply",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.reapplyRestampingEvent(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/employees/:employeeId/visa-immigration/:visaImmigrationId/restamp",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  uploadLocalStorageLargeFile.single("passportDocument"),
  handleMulterErrorLargeFile,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.restampPassport(req);
    res.status(201).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                       CANDIDATE RESTAMPING                                 */
/* -------------------------------------------------------------------------- */

router.post(
  "/candidates/:candidateId/visa-immigration/:visaImmigrationId/restamp",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  uploadLocalStorageLargeFile.single("passportDocument"),
  handleMulterErrorLargeFile,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.restampCandidatePassport(req);
    res.status(201).json(data);
  }),
);

router.get(
  "/candidate-restamping-events",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getCandidateRestampingEvents(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

router.get(
  "/candidate-restamping-events/pending-approval",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.VISA_REVIEWER, Role.VISA_APPROVER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data =
      await divisionController.getCandidateRestampingEventsForApproval(
        req,
        res,
      );
    res.status(200).json(data);
  }),
);

router.post(
  "/candidate-restamping-events/:eventId/act",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.VISA_REVIEWER, Role.VISA_APPROVER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.actOnCandidateRestampingApproval(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

router.post(
  "/candidate-restamping-events/:eventId/reapply",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.reapplyCandidateRestampingEvent(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                     LE REAPPLY APPROVAL WORKFLOW                           */
/* -------------------------------------------------------------------------- */

router.post(
  "/candidates/:candidateId/le-reapply/submit",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.submitLeReapplyForApproval(req, res);
    res.status(201).json(data);
  }),
);

router.get(
  "/le-reapply-approval-events",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getLeReapplyEventsByDivision(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/le-reapply-approval-events/pending-approval",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.VISA_APPROVER, Role.VISA_TEAM_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getLeReapplyApprovalEvents(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/le-reapply-approval-events/:eventId/act",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.VISA_APPROVER, Role.VISA_TEAM_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.actOnLeReapplyApproval(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/le-reapply-approval-events/history",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.VISA_APPROVER, Role.VISA_TEAM_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getLeReapplyHistoryForApprover(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/le-reapply-approval-events/:eventId/cancel",
  authenticate,
  requireRole([Role.DIVISION_ER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.cancelLeReapplyEvent(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/le-reapply-approval-events/:eventId/reapply",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.reapplyLeReapplyEvent(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                     RE-ONBOARDING APPROVAL WORKFLOW                        */
/* -------------------------------------------------------------------------- */

router.post(
  "/candidates/:candidateId/re-onboarding/submit",
  authenticate,
  requireRole([Role.DIVISION_ER]),
  validate(SubmitReOnboardingSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.submitReOnboarding(req, res);
    res.status(201).json(data);
  }),
);

router.get(
  "/re-onboarding-events",
  authenticate,
  requireRole([Role.DIVISION_ER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getReOnboardingEventsByDivision(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/re-onboarding-events/pending-approval",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.HRBP, Role.ONBOARDING_REVIEWER, Role.ONBOARDING_APPROVER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getReOnboardingApprovalEvents(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/re-onboarding-events/:eventId/act",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.HRBP, Role.ONBOARDING_REVIEWER, Role.ONBOARDING_APPROVER]),
  validate(ActOnReOnboardingApprovalSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.actOnReOnboardingApproval(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/re-onboarding-events/history",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.HRBP, Role.ONBOARDING_REVIEWER, Role.ONBOARDING_APPROVER]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getReOnboardingHistory(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*              CANCEL / WITHDRAW DIVISION HEAD APPROVAL WORKFLOW             */
/* -------------------------------------------------------------------------- */

router.get(
  "/cancel-withdraw-approvals",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getCancelOrWithdrawApprovals(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/cancel-withdraw-approvals/:requestId/act",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  validate(ActOnCancelOrWithdrawApprovalSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.actOnCancelOrWithdrawApproval(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                       PCEC COVER LETTER APPROVAL                           */
/* -------------------------------------------------------------------------- */

router.get(
  "/pcec-cover-letter-approvals",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getPcecApprovals(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/pcec-cover-letter-approvals/:candidateId/approve",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.approvePcecCoverLetter(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/pcec-cover-letter-approvals/:candidateId/reject",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.rejectPcecCoverLetter(req, res);
    res.status(200).json(data);
  }),
);

//hold pcec doc
router.post(
  "/pcec-cover-letter-approvals/:candidateId/hold",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.holdPcecCoverLetter(req, res);
    res.status(200).json(data);
  }),
);

// Resume PCEC document
router.post(
  "/pcec-cover-letter-approvals/:candidateId/resume",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.resumePcecCoverLetter(req, res);
    res.status(200).json(data);
  }),
);

// Resubmission routes for WO confirmation
router.post(
  "/pcec-cover-letter-approvals/:candidateId/resubmission/request",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.requestPcecResubmission(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/pcec-cover-letter-approvals/:candidateId/resubmission/review-div-head",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.reviewPcecResubmissionDivHead(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/pcec-cover-letter-approvals/:candidateId/resubmission/review-visa-head",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.reviewPcecResubmissionVisaHead(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/pcec-cover-letter-approvals/:candidateId/resubmission/resubmit-er",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.resubmitPcecByDivisionEr(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/pcec-cover-letter-approvals/:candidateId/resubmission/final-approve-div-head",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.finalApprovePcecResubmissionDivHead(req, res);
    res.status(200).json(data);
  }),
);

// New WorkOrderResubmission table routes
router.get(
  "/wo-resubmissions",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getWorkOrderResubmissions(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/wo-resubmissions/:resubmissionId/review",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.VISA_TEAM_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.reviewWorkOrderResubmission(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/wo-resubmissions/:resubmissionId/open-die-batches",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.VISA_TEAM_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getMatchingOpenDieBatchesForResubmission(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/wo-resubmissions/:resubmissionId/submit-under-60",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.submitWoResubmissionUnder60(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/wo-resubmissions/:resubmissionId/submit-over-60",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.submitWoResubmissionOver60(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/wo-resubmissions/:resubmissionId/initiate",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.initiateStage2WoResubmission(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/wo-resubmissions/:resubmissionId/generate-over-60-letter",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.generateWoResubmissionOver60Letter(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/wo-resubmissions/:resubmissionId/proceed-to-le",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.proceedWoResubmissionOver60ToLe(req, res);
    res.status(200).json(data);
  }),
);



/* -------------------------------------------------------------------------- */
/*                    POLICE CLEARANCE CANDIDATES                             */
/* -------------------------------------------------------------------------- */

router.get(
  "/police-clearance-candidates",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getPoliceClearanceCandidates(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/police-clearance/:candidateId/documents",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.getPoliceClearanceDocuments(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/police-clearance/:candidateId/upload",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  uploadLocalStorage.single("file"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.uploadPoliceClearance(req, res);
    res.status(201).json(data);
  }),
);

router.post(
  "/police-clearance/documents/:documentId/approve",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.approvePoliceClearance(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/police-clearance/documents/:documentId/reject",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.rejectPoliceClearance(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                    CANDIDATE ONBOARDING DRAFTS                             */
/* -------------------------------------------------------------------------- */

router.get(
  "/drafts/current",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await onboardingDraftController.getCurrent(req, res);
    res.status(200).json(data);
  }),
);

router.put(
  "/drafts",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  validate(UpsertOnboardingDraftSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await onboardingDraftController.upsert(req, res);
    res.status(200).json(data);
  }),
);

router.delete(
  "/drafts",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await onboardingDraftController.discard(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/drafts/documents",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  uploadLocalStorageLargeFile.single("file"),
  handleMulterErrorLargeFile,
  AsyncErrorHandler.wrap(async (req, res) => {
    try {
      req.body = UploadOnboardingDraftDocumentSchema.parse(req.body);
    } catch (error: any) {
      return res.status(400).json({
        success: false,
        message: error?.message || "Invalid document metadata",
      });
    }
    const data = await onboardingDraftController.uploadDocument(req, res);
    res.status(200).json(data);
  }),
);

router.delete(
  "/drafts/documents/:documentId",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await onboardingDraftController.deleteDocument(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/drafts/documents/:documentId/preview",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await onboardingDraftController.previewDocument(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/drafts/documents/:documentId/download",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    await onboardingDraftController.downloadDocument(req, res);
  }),
);

/* -------------------------------------------------------------------------- */
/*                    BULK CANDIDATE EXCEL ONBOARDING                         */
/* -------------------------------------------------------------------------- */

router.get(
  "/bulk-candidates/template",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    await divisionController.downloadBulkCandidateTemplate(req, res);
  }),
);

router.post(
  "/bulk-candidates/parse",
  authenticate,
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  bulkExcelUpload.single("file"),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await divisionController.parseBulkCandidateExcel(req, res);
    res.status(200).json(data);
  }),
);

export default router;
