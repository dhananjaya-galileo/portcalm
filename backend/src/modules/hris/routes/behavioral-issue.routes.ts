import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { Role } from "../../../config/roles";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { BehavioralIssueController } from "../controller/behavioral-issue.controller";
import {
  BehavioralIssueCancelWithdrawSchema,
  BehavioralIssueCancelWithdrawDecisionSchema,
} from "../validators/behavioralIssueCancelWithdraw.schema";

const router = Router();
const controller = new BehavioralIssueController();

/* POST /hris/behavioral-issues - Create a new behavioral issue */
router.post(
  "/",
  authenticate,
  requireRole([Role.EMPLOYEE, Role.DIVISION_ER, Role.DIVISION_HEAD, Role.HRBP]),
  AsyncErrorHandler.wrap(controller.createIssue)
);

/* PATCH /hris/behavioral-issues/:issueId/division-head-approve - Division Head approval/rejection */
router.patch(
  "/:issueId/division-head-approve",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(controller.divisionHeadApprove)
);

/* PATCH /hris/behavioral-issues/:issueId/hrbp-review - HRBP records feedback / review */
router.patch(
  "/:issueId/hrbp-review",
  authenticate,
  requireRole([Role.HRBP, Role.HRBP_HEAD]),
  AsyncErrorHandler.wrap(controller.hrbpReview)
);

/* PATCH /hris/behavioral-issues/:issueId/investigation - Record investigation details */
router.patch(
  "/:issueId/investigation",
  authenticate,
  requireRole([Role.HR_OPS, Role.HR_MANAGER]),
  AsyncErrorHandler.wrap(controller.recordInvestigation)
);

/* PATCH /hris/behavioral-issues/:issueId/finalize - Finalize outcome of the behavioral issue */
router.patch(
  "/:issueId/finalize",
  authenticate,
  requireRole([Role.HR_OPS, Role.HR_MANAGER]),
  AsyncErrorHandler.wrap(controller.finalizeOutcome)
);

import { uploadLocalStorage } from "../../../middlewares/upload.middleware";

/* PATCH /hris/behavioral-issues/:issueId/approve-letter - Executive signatory approve letter */
router.patch(
  "/:issueId/approve-letter",
  authenticate,
  requireRole([Role.GM, Role.GENERAL_HR_MANAGER, Role.CEO, Role.SENIOR_MANAGER_HR, Role.COO]),
  uploadLocalStorage.single("signature"),
  AsyncErrorHandler.wrap(controller.approveLetter)
);


/* PATCH /hris/behavioral-issues/:issueId/supervisor-comment - Supervisor provides comments/input */
router.patch(
  "/:issueId/supervisor-comment",
  authenticate,
  AsyncErrorHandler.wrap(controller.supervisorComment)
);

/* PATCH /hris/behavioral-issues/:issueId/acknowledge - Employee acknowledges the behavioral issue */
router.patch(
  "/:issueId/acknowledge",
  authenticate,
  uploadLocalStorage.single("signature"),
  AsyncErrorHandler.wrap(controller.employeeAcknowledge)
);

// ── CANCEL / WITHDRAW ───────────────────────────────────────────────────────

/** POST /hris/behavioral-issues/:issueId/cancel-or-withdraw - Supervisor/Division ER/HRBP requests it; Division Head can act on behalf */
router.post(
  "/:issueId/cancel-or-withdraw",
  authenticate,
  requireRole([Role.EMPLOYEE, Role.DIVISION_ER, Role.DIVISION_HEAD, Role.HRBP, Role.HRBP_HEAD]),
  validate(BehavioralIssueCancelWithdrawSchema),
  AsyncErrorHandler.wrap(controller.requestCancelOrWithdraw)
);

/* GET /hris/behavioral-issues/pending-cancel-withdrawals - Division Head sees pending cancel/withdraw queue */
router.get(
  "/pending-cancel-withdrawals",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(controller.getPendingCancelWithdrawals)
);

/* PATCH /hris/behavioral-issues/:issueId/cancel-withdraw/approve - Division Head approves a pending request */
router.patch(
  "/:issueId/cancel-withdraw/approve",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  validate(BehavioralIssueCancelWithdrawDecisionSchema),
  AsyncErrorHandler.wrap(controller.approveCancelWithdraw)
);

/* PATCH /hris/behavioral-issues/:issueId/cancel-withdraw/reject - Division Head rejects a pending request */
router.patch(
  "/:issueId/cancel-withdraw/reject",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  validate(BehavioralIssueCancelWithdrawDecisionSchema),
  AsyncErrorHandler.wrap(controller.rejectCancelWithdraw)
);

/* GET /hris/behavioral-issues - Get paginated list of behavioral issues for the logged-in user */
router.get(
  "/",
  authenticate,
  AsyncErrorHandler.wrap(controller.getIssues)
);

/* GET /hris/behavioral-issues/:issueId - Get a specific behavioral issue */
router.get(
  "/:issueId",
  authenticate,
  AsyncErrorHandler.wrap(controller.getIssueById)
);

/* GET /hris/behavioral-issues/:issueId/letter-url - Get signed URL for the letter */
router.get(
  "/:issueId/letter-url",
  authenticate,
  AsyncErrorHandler.wrap(controller.getLetterUrl)
);

export default router;
