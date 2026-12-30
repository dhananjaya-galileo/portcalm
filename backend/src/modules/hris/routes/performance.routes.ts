import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { Role } from "../../../config/roles";
import { PerformanceController } from "../controller/performance.controller";
import {
  PerformanceReviewCancelWithdrawSchema,
  PerformanceReviewCancelWithdrawDecisionSchema,
} from "../validators/performanceReviewCancelWithdraw.schema";

const router = Router();
const controller = new PerformanceController();
router.post(
  "/",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.createReview(req, res);
    res.status(201).json(data);
  }),
);
router.get(
  "/my-reviews",
  authenticate,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getMyReviews(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/my-allowances",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getMyAllowances(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/employee/pending-acknowledgements",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getPendingAcknowledgements(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/employee/history",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getPerformanceHistory(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/approved",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.HR_OPS, Role.HRBP, Role.HRBP_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getApproved(req, res);
    res.status(200).json(data);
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

router.post(
  "/:id/acknowledge",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.acknowledge(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/:id/request-correction",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.requestCorrection(req, res);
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

router.patch(
  "/:id/final-sign-off",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.finalSignOff(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/:id/final-division-approve",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.finalDivisionApproval(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/sidebar-stats",
  authenticate,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getEmployeePerformanceStats(req, res);
    res.status(200).json(data);
  }),
);

// ── CANCEL / WITHDRAW ───────────────────────────────────────────────────────

/** POST /performances/:id/cancel-or-withdraw — Supervisor/Employee requests it; Division Head/HR Ops/HR Manager/HRBP can act on behalf (HRBP raises only, cannot decide) */
router.post(
  "/:id/cancel-or-withdraw",
  authenticate,
  requireRole([Role.EMPLOYEE, Role.DIVISION_HEAD, Role.HR_OPS, Role.HR_MANAGER, Role.HRBP, Role.HRBP_HEAD]),
  validate(PerformanceReviewCancelWithdrawSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.cancelOrWithdraw(req, res);
    res.status(200).json(data);
  }),
);

/** GET /performances/cancel-withdrawals — Division Head sees pending + decided cancel/withdraw requests, paginated. HRBP/HR Ops have read-only visibility (no approval authority). */
router.get(
  "/cancel-withdrawals",
  authenticate,
  requireRole([Role.DIVISION_HEAD, Role.HR_OPS, Role.HRBP, Role.HRBP_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getCancelWithdrawals(req, res);
    res.status(200).json(data);
  }),
);

/** PATCH /performances/:id/cancel-withdraw/approve — Division Head approves a pending request */
router.patch(
  "/:id/cancel-withdraw/approve",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  validate(PerformanceReviewCancelWithdrawDecisionSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.approveCancelWithdraw(req, res);
    res.status(200).json(data);
  }),
);

/** PATCH /performances/:id/cancel-withdraw/reject — Division Head rejects a pending request */
router.patch(
  "/:id/cancel-withdraw/reject",
  authenticate,
  requireRole([Role.DIVISION_HEAD]),
  validate(PerformanceReviewCancelWithdrawDecisionSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.rejectCancelWithdraw(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/:id",
  authenticate,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getById(req, res);
    res.status(200).json(data);
  }),
);

export default router;
