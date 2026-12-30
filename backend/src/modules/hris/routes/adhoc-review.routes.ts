import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import { AdhocReviewController } from "../controller/adhoc-review.controller";
import {
  AdhocReviewCancelWithdrawSchema,
  AdhocReviewCancelWithdrawDecisionSchema,
} from "../validators/adhocReviewCancelWithdraw.schema";

const router = Router();
const controller = new AdhocReviewController();

// ── SUPERVISOR (employee acting as supervisor) ──────────────────────────────

/** POST /hris/adhoc-reviews — Create a new adhoc review for a subordinate */
router.post(
  "/",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.create(req, res);
    res.status(201).json(data);
  }),
);

/** GET /hris/adhoc-reviews/my-reviews — Get reviews I created as supervisor */
router.get(
  "/my-reviews",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getMySupervisorReviews(req, res);
    res.status(200).json(data);
  }),
);

/** PATCH /hris/adhoc-reviews/:id/resubmit — Supervisor resubmit after correction */
router.patch(
  "/:id/resubmit",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.resubmit(req, res);
    res.status(200).json(data);
  }),
);

// ── EMPLOYEE ────────────────────────────────────────────────────────────────

/** GET /hris/adhoc-reviews/pending-for-me — Employee: reviews pending acknowledgement */
router.get(
  "/pending-for-me",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getPendingForEmployee(req, res);
    res.status(200).json(data);
  }),
);

/** POST /hris/adhoc-reviews/:id/acknowledge — Employee initial acknowledgement */
router.post(
  "/:id/acknowledge",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.acknowledge(req, res);
    res.status(200).json(data);
  }),
);

/** PATCH /hris/adhoc-reviews/:id/final-sign-off — Employee final sign-off */
router.patch(
  "/:id/final-sign-off",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.finalSignOff(req, res);
    res.status(200).json(data);
  }),
);

// ── DIVISION HEAD ───────────────────────────────────────────────────────────

/** GET /hris/adhoc-reviews/pending-approvals — Division Head: approval queue */
router.get(
  "/pending-approvals",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getPendingApprovals(req, res);
    res.status(200).json(data);
  }),
);

/** GET /hris/adhoc-reviews/approved-approvals — Division Head: approval history */
router.get(
  "/approved-approvals",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getApprovedApprovals(req, res);
    res.status(200).json(data);
  }),
);

/** PATCH /hris/adhoc-reviews/:id/approve — Division Head approve (first or final) */
router.patch(
  "/:id/approve",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.approve(req, res);
    res.status(200).json(data);
  }),
);

/** PATCH /hris/adhoc-reviews/:id/request-correction — Division Head request correction */
router.patch(
  "/:id/request-correction",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.requestCorrection(req, res);
    res.status(200).json(data);
  }),
);

// ── CANCEL / WITHDRAW ───────────────────────────────────────────────────────

/** POST /hris/adhoc-reviews/:id/cancel-or-withdraw — Supervisor/Employee requests it; Division Head/HR Ops/HR Manager can act on behalf */
router.post(
  "/:id/cancel-or-withdraw",
  authenticate,
  requireRole([Role.EMPLOYEE, Role.DIVISION_HEAD, Role.HR_OPS, Role.HR_MANAGER]),
  validate(AdhocReviewCancelWithdrawSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.cancelOrWithdraw(req, res);
    res.status(200).json(data);
  }),
);

/** GET /hris/adhoc-reviews/cancel-withdrawals — Division Head sees pending + decided cancel/withdraw requests, paginated */
router.get(
  "/cancel-withdrawals",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getCancelWithdrawals(req, res);
    res.status(200).json(data);
  }),
);

/** PATCH /hris/adhoc-reviews/:id/cancel-withdraw/approve — Division Head approves a pending request */
router.patch(
  "/:id/cancel-withdraw/approve",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  validate(AdhocReviewCancelWithdrawDecisionSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.approveCancelWithdraw(req, res);
    res.status(200).json(data);
  }),
);

/** PATCH /hris/adhoc-reviews/:id/cancel-withdraw/reject — Division Head rejects a pending request */
router.patch(
  "/:id/cancel-withdraw/reject",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  validate(AdhocReviewCancelWithdrawDecisionSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.rejectCancelWithdraw(req, res);
    res.status(200).json(data);
  }),
);

// ── HR OPS / ADMIN ──────────────────────────────────────────────────────────

/** GET /hris/adhoc-reviews — All adhoc reviews (HR Ops, HR Manager) */
router.get(
  "/",
  authenticate,
  requireRole([Role.HR_OPS, Role.HR_MANAGER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getAll(req, res);
    res.status(200).json(data);
  }),
);

// ── SHARED ──────────────────────────────────────────────────────────────────

/** GET /hris/adhoc-reviews/:id — Get single review by ID */
router.get(
  "/:id",
  authenticate,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getById(req, res);
    res.status(200).json(data);
  }),
);

export default router;
