import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { uploadLocalStorage } from "../../../middlewares/upload.middleware";
import { Role } from "../../../config/roles";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { UnauthorizedAbsenceController } from "../controller/unauthorized-absence.controller";
import {
  CreateUnauthorizedAbsenceCaseSchema,
  RecordContactAttemptSchema,
  RecordReturnToWorkSchema,
  DivisionHeadApproveNoticeSchema,
  HrOpsProcessNoticeSchema,
  ApproveNoticeLetterSchema,
  CloseRejectedCaseSchema,
  RecordRegisteredPostDispatchSchema,
} from "../validators/unauthorizedAbsence.schema";

const router = Router();
const controller = new UnauthorizedAbsenceController();

/* POST /hris/unauthorized-absence - Division ER opens a new case */
router.post(
  "/",
  authenticate,
  requireRole([Role.DIVISION_ER]),
  validate(CreateUnauthorizedAbsenceCaseSchema),
  AsyncErrorHandler.wrap(controller.createCase),
);

/* PATCH /hris/unauthorized-absence/:caseId/contact-attempt - Division ER records contact attempt outcome */
router.patch(
  "/:caseId/contact-attempt",
  authenticate,
  requireRole([Role.DIVISION_ER]),
  validate(RecordContactAttemptSchema),
  AsyncErrorHandler.wrap(controller.recordContactAttempt),
);

/* PATCH /hris/unauthorized-absence/:caseId/return-to-work - Close the case, employee returned (Division ER only) */
router.patch(
  "/:caseId/return-to-work",
  authenticate,
  requireRole([Role.DIVISION_ER]),
  validate(RecordReturnToWorkSchema),
  AsyncErrorHandler.wrap(controller.recordReturnToWork),
);

/* PATCH /hris/unauthorized-absence/:caseId/division-head-approve - DH approves/rejects a notice trigger */
router.patch(
  "/:caseId/division-head-approve",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  validate(DivisionHeadApproveNoticeSchema),
  AsyncErrorHandler.wrap(controller.divisionHeadApprove),
);

/* PATCH /hris/unauthorized-absence/:caseId/hr-ops-process - HR Ops generates the letter and routes to GM */
router.patch(
  "/:caseId/hr-ops-process",
  authenticate,
  requireRole([Role.HR_OPS, Role.HR_MANAGER]),
  validate(HrOpsProcessNoticeSchema),
  AsyncErrorHandler.wrap(controller.hrOpsProcess),
);

/* PATCH /hris/unauthorized-absence/:caseId/approve-letter - GM/Authorized Officer signs off the letter */
router.patch(
  "/:caseId/approve-letter",
  authenticate,
  requireRole([Role.GM, Role.GENERAL_HR_MANAGER]),
  uploadLocalStorage.single("signature"),
  validate(ApproveNoticeLetterSchema),
  AsyncErrorHandler.wrap(controller.approveLetter),
);

/* PATCH /hris/unauthorized-absence/:caseId/close-rejected - Division ER closes a case rejected by DH/GM */
router.patch(
  "/:caseId/close-rejected",
  authenticate,
  requireRole([Role.DIVISION_ER]),
  validate(CloseRejectedCaseSchema),
  AsyncErrorHandler.wrap(controller.closeRejectedCase),
);

/* PATCH /hris/unauthorized-absence/:caseId/registered-post - HR Ops records Registered Post dispatch */
router.patch(
  "/:caseId/registered-post",
  authenticate,
  requireRole([Role.HR_OPS]),
  validate(RecordRegisteredPostDispatchSchema),
  AsyncErrorHandler.wrap(controller.recordRegisteredPostDispatch),
);

/* GET /hris/unauthorized-absence - List cases (scoped to own record for EMPLOYEE role) */
// Roles that may read cases. Division ER / Head / HRBP only see their own sub-divisions, an employee only their own case (service).
const CASE_READ_ROLES = [
  Role.EMPLOYEE, Role.DIVISION_ER, Role.DIVISION_HEAD, Role.HRBP, Role.HRBP_HEAD,
  Role.HR_OPS, Role.HR_MANAGER, Role.SENIOR_MANAGER_HR, Role.GM, Role.GENERAL_HR_MANAGER, Role.CEO, Role.COO, Role.SUPER_ADMIN,
];

router.get("/", authenticate, requireRole(CASE_READ_ROLES), AsyncErrorHandler.wrap(controller.getCases));

/* GET /hris/unauthorized-absence/:caseId - Get a specific case */
router.get("/:caseId", authenticate, requireRole(CASE_READ_ROLES), AsyncErrorHandler.wrap(controller.getCaseById));

/* GET /hris/unauthorized-absence/:caseId/letter-url - Get signed URL for a stage's letter (ESS visibility) */
router.get("/:caseId/letter-url", authenticate, requireRole(CASE_READ_ROLES), AsyncErrorHandler.wrap(controller.getLetterUrl));

export default router;
