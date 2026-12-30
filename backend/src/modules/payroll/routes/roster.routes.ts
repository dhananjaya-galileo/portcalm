import { Router } from "express";
import { RosterController } from "../controllers/roster.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";

const router = Router({ mergeParams: true });
const controller = new RosterController();

const MANAGE_ROLES = [
  Role.SUPER_ADMIN,
  Role.DIVISION_HEAD,
  Role.PAYROLL_ADMINISTRATOR,
  Role.PAYROLL_HEAD,
  Role.DIVISION_ER
];

const VIEW_ROLES = [
  Role.SUPER_ADMIN,
  Role.DIVISION_HEAD,
  Role.DIVISION_ER,
  Role.PAYROLL_ADMINISTRATOR,
  Role.PAYROLL_HEAD,
  Role.PAYROLL_TEAM,
  Role.PAYROLL_COMPLIANCE_OFFICER,
  Role.PAYROLL_ANALYST,
  Role.FINANCE_HEAD,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
];

/* ------------------- UPSERT ROSTER (create or update) -------------------- */

router.put(
  "/:subdivisionCode",
  authenticate,
  requireRole(MANAGE_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.upsert(req, res);
    res.status(200).json(data);
  }),
);

/* ----------------------- GET ROSTER BY SUBDIVISION ----------------------- */

router.get(
  "/:subdivisionCode",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getBySubdivision(req, res);
    res.status(200).json(data);
  }),
);

export default router;
