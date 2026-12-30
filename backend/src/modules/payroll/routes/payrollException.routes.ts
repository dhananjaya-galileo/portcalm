import { Router } from "express";
import { PayrollExceptionController } from "../controllers/payrollException.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";

const router = Router({ mergeParams: true });
const controller = new PayrollExceptionController();

const MANAGE_ROLES = [
  Role.SUPER_ADMIN,
  Role.PAYROLL_HEAD,
  Role.PAYROLL_ANALYST,
  Role.HRBP,
  Role.HRBP_HEAD,
];

const VIEW_ROLES = [
  ...MANAGE_ROLES,
  Role.PAYROLL_ADMINISTRATOR,
  Role.DIVISION_HEAD,
  Role.FINANCE_CONTROLLER,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
];

/* ----------- EMPLOYEE CONFIRMS OWN PAYSLIP (ESS) ------------------------- */

router.post(
  "/confirm/:payrollId",
  authenticate,
  requireRole([Role.EMPLOYEE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.confirm(req, res);
    res.status(201).json(data);
  }),
);

/* ----------- CONFIRMATION STATUS FOR A CYCLE ----------------------------- */

router.get(
  "/confirmation-status/:cycleId",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.confirmationStatus(req, res);
    res.status(200).json(data);
  }),
);

/* ----------- RAISE AN EXCEPTION ------------------------------------------ */

router.post(
  "/",
  authenticate,
  requireRole(MANAGE_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.raise(req, res);
    res.status(201).json(data);
  }),
);

/* ----------- LIST EXCEPTIONS BY CYCLE ------------------------------------ */

router.get(
  "/cycle/:cycleId",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.listByCycle(req, res);
    res.status(200).json(data);
  }),
);

/* ----------- RESOLVE AN EXCEPTION ---------------------------------------- */

router.patch(
  "/:id/resolve",
  authenticate,
  requireRole(MANAGE_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.resolve(req, res);
    res.status(200).json(data);
  }),
);

export default router;
