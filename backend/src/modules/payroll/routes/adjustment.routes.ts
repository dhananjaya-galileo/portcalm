import { Router } from "express";
import { AdjustmentController } from "../controllers/adjustment.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";

const router = Router({ mergeParams: true });
const controller = new AdjustmentController();

const ADJUST_ROLES = [
  Role.SUPER_ADMIN,
  Role.PAYROLL_HEAD,
  Role.PAYROLL_ADMINISTRATOR,
];

const VIEW_ROLES = [
  ...ADJUST_ROLES,
  Role.PAYROLL_COMPLIANCE_OFFICER,
  Role.FINANCE_HEAD,
  Role.FINANCE_TEAM,
];

/* --------------------------- CREATE ADJUSTMENT --------------------------- */

router.post(
  "/",
  authenticate,
  requireRole(ADJUST_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.create(req, res);
    res.status(201).json(data);
  }),
);

/* ---------------------- GET ADJUSTMENTS BY PAYROLL ----------------------- */

router.get(
  "/:payrollId",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getByPayroll(req, res);
    res.status(200).json(data);
  }),
);

export default router;
