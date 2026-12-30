import { Router } from "express";
import { PayrollCycleController } from "../controllers/payrollCycle.controller";
import { PayrollController } from "../controllers/payroll.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";

const router = Router({ mergeParams: true });
const controller = new PayrollCycleController();
const payrollController = new PayrollController();

const CREATE_ROLES = [
  Role.SUPER_ADMIN,
  Role.PAYROLL_HEAD,
  Role.PAYROLL_ADMINISTRATOR,
  Role.PAYROLL_ANALYST,
  Role.DIVISION_HEAD,
];

const VIEW_ROLES = [
  Role.SUPER_ADMIN,
  Role.PAYROLL_HEAD,
  Role.PAYROLL_ADMINISTRATOR,
  Role.PAYROLL_TEAM,
  Role.PAYROLL_ANALYST,
  Role.PAYROLL_COMPLIANCE_OFFICER,
  Role.FINANCE_CONTROLLER,
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.CEO,
  Role.HRBP,
  Role.HRBP_HEAD
];

// All roles that can act at any stage (union of all stage roles)
const ADVANCE_ROLES = [
  Role.SUPER_ADMIN,
  Role.DIVISION_HEAD,
  Role.PAYROLL_ANALYST,
  Role.PAYROLL_HEAD,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.FINANCE_CONTROLLER,
  Role.CEO,
];

/* -------------------- UPSERT CYCLE SCHEDULE (set once) ------------------ */

router.post(
  "/schedule",
  authenticate,
  requireRole(CREATE_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.setSchedule(req, res);
    res.status(200).json(data);
  }),
);

/* ----------------------- GET CYCLE SCHEDULE ----------------------------- */

router.get(
  "/schedule",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getSchedule(req, res);
    res.status(200).json(data);
  }),
);

/* ----------------------- DEACTIVATE SCHEDULE ---------------------------- */

router.delete(
  "/schedule",
  authenticate,
  requireRole(CREATE_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.removeSchedule(req, res);
    res.status(200).json(data);
  }),
);

/* ----------------------- LIST ACTIVE SUBDIVISIONS ------------------------ */

router.get(
  "/subdivisions",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.listSubdivisions(req, res);
    res.status(200).json(data);
  }),
);

/* ----------- CURRENT CYCLE START DATE (all authenticated users) ---------- */

router.get(
  "/current-start-date",
  authenticate,
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getCurrentCycleStartDate(req, res);
    res.status(200).json(data);
  }),
);

/* ----------------------------- CREATE CYCLE ------------------------------ */

router.post(
  "/",
  authenticate,
  requireRole(CREATE_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.create(req, res);
    res.status(201).json(data);
  }),
);

/* ----------------------------- LIST CYCLES ------------------------------- */

router.get(
  "/",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.list(req, res);
    res.status(200).json(data);
  }),
);

/* ----------------------------- GET BY ID --------------------------------- */

router.get(
  "/:id",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getById(req, res);
    res.status(200).json(data);
  }),
);

/* ------------------- ADVANCE CYCLE (all 6 stages + reject) --------------- */

router.post(
  "/:id/advance",
  authenticate,
  requireRole(ADVANCE_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.advance(req, res);
    res.status(200).json(data);
  }),
);

/* ----------------------- GET APPROVAL TRAIL ------------------------------ */

router.get(
  "/:id/approvals",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getApprovals(req, res);
    res.status(200).json(data);
  }),
);

/* ------------------- HRIS CHANGE DETECTION ------------------------------ */

router.get(
  "/:id/hris-changes",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await payrollController.getHrisChanges(req, res);
    res.status(200).json(data);
  }),
);

/* ----------- ASSIGN Analyst (Payroll Head only) ---------------- */

router.post(
  "/reviewer-assignments",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.PAYROLL_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.assignReviewer(req, res);
    res.status(200).json(data);
  }),
);

/* ----------- GET REVIEWER ASSIGNMENT ------------------------------------ */

router.get(
  "/reviewer-assignments/:subdivisionCode",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getReviewerAssignment(req, res);
    res.status(200).json(data);
  }),
);

/* ----------- UPDATE CHECKLIST ITEM (assigned reviewer only) ------------- */

router.put(
  "/:id/checklist",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.PAYROLL_ANALYST]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updateChecklist(req, res);
    res.status(200).json(data);
  }),
);

/* ----------- GET CHECKLIST ---------------------------------------------- */

router.get(
  "/:id/checklist",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getChecklist(req, res);
    res.status(200).json(data);
  }),
);

/* ----------- UPDATE PAY PERIOD (Analyst / Admin — Draft only) ----------- */

router.patch(
  "/:id/pay-period",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.PAYROLL_ANALYST]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.updatePayPeriod(req, res);
    res.status(200).json(data);
  }),
);

/* ----------- MARK AS PAID (Finance team — after bank file credited) ----- */

router.post(
  "/:id/mark-paid",
  authenticate,
  requireRole([Role.FINANCE_CONTROLLER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.markAsPaid(req, res);
    res.status(200).json(data);
  }),
);

/* ----------- LIST AnalystS ------------------------------------- */

router.get(
  "/reviewers/list",
  authenticate,
  requireRole([Role.SUPER_ADMIN, Role.PAYROLL_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.listPayrollReviewers(req, res);
    res.status(200).json(data);
  }),
);

export default router;
