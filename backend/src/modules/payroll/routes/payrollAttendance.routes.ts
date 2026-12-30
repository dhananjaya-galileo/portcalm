import { Router } from "express";
import {
  PayrollAttendanceController,
  csvUpload,
} from "../controllers/payrollAttendance.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";

const router = Router({ mergeParams: true });
const controller = new PayrollAttendanceController();

const SUBMIT_ROLES = [
  Role.SUPER_ADMIN,
  Role.DIVISION_HEAD,
  Role.DIVISION_ER,
  Role.PAYROLL_ANALYST,
];

const VIEW_ROLES = [
  Role.SUPER_ADMIN,
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
  Role.PAYROLL_HEAD,
  Role.PAYROLL_ADMINISTRATOR,
  Role.PAYROLL_TEAM,
  Role.PAYROLL_ANALYST,
  Role.PAYROLL_COMPLIANCE_OFFICER,
  Role.FINANCE_CONTROLLER,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
];

/* --------------------------- SUBMIT ATTENDANCE --------------------------- */

router.post(
  "/",
  authenticate,
  requireRole(SUBMIT_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.submit(req, res);
    res.status(200).json(data);
  }),
);

/* ----------------------- GET ATTENDANCE BY CYCLE ------------------------- */

router.get(
  "/",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getByCycle(req, res);
    res.status(200).json(data);
  }),
);

/* ------------ GET EMPLOYEES ELIGIBLE FOR A CYCLE (with proRateFactor) ---- */

router.get(
  "/employees",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getEmployeesForCycle(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------- VALIDATE ATTENDANCE (pre-run) ---------------------- */

router.get(
  "/validate/:cycleId",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.validate(req, res);
    res.status(200).json(data);
  }),
);

/* -------------------- UPLOAD ATTENDANCE (CSV / XLSX) --------------------- */

router.post(
  "/upload/:cycleId",
  authenticate,
  requireRole(SUBMIT_ROLES),
  csvUpload.single("file"),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.uploadCsv(req, res);
    res.status(200).json(data);
  }),
);

export default router;
