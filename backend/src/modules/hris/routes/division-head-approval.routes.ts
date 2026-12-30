import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { DivisionHeadApprovalController } from "../controller/division-head-approval.controller";
import { validateQuery } from "../../../middlewares/validate.middleware";
import {
  DivisionDashboardStatsQuerySchema,
  HrManagerStatsCardQuerySchema,
} from "../../onboarding/validators/divisionDashboardStats.schema";

const router = Router();
const controller = new DivisionHeadApprovalController();

/** Roles that can access employee HRIS approvals (reviews, PIPs, confirmations). */
const HRIS_EMPLOYEE_APPROVAL_ROLES = [
  Role.DIVISION_HEAD,
  Role.HR_OPS,
  Role.HR_MANAGER,
  Role.HRBP,
  Role.HRBP_HEAD,
  Role.ONBOARDING_REVIEWER,
] as const;

/* -------------------------------------------------------------------------- */
/*                  DIVISION HEAD APPROVAL DASHBOARD ROUTES                   */
/* -------------------------------------------------------------------------- */
router.get(
  "/hr-ops/dashboard-stats",
  authenticate,
  requireRole([Role.HR_OPS]),
  validateQuery(DivisionDashboardStatsQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getHrOpsDashboardStats(req, res);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.status(200).json(data);
  }),
);

router.get(
  "/dashboard-stats",
  authenticate,
  requireRole([Role.HR_MANAGER]),
  validateQuery(DivisionDashboardStatsQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getHrManagerDashboardStats(req, res);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.status(200).json(data);
  }),
);

router.get(
  "/dashboard",
  authenticate,
  requireRole([...HRIS_EMPLOYEE_APPROVAL_ROLES]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getDashboard(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/reviews",
  authenticate,
  requireRole([...HRIS_EMPLOYEE_APPROVAL_ROLES]),
  validateQuery(HrManagerStatsCardQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getPendingReviews(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/pips",
  authenticate,
  requireRole([...HRIS_EMPLOYEE_APPROVAL_ROLES]),
  validateQuery(HrManagerStatsCardQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getPendingPIPs(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/confirmations",
  authenticate,
  requireRole([...HRIS_EMPLOYEE_APPROVAL_ROLES]),
  validateQuery(HrManagerStatsCardQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getPendingConfirmations(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                      SIDEBAR STATS (counts only)                           */
/* -------------------------------------------------------------------------- */
router.get(
  "/sidebar-stats",
  authenticate,
  requireRole([...HRIS_EMPLOYEE_APPROVAL_ROLES]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getSidebarStats(req, res);
    res.status(200).json(data);
  }),
);

export default router;
