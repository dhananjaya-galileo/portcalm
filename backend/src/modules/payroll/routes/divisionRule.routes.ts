import { Router } from "express";
import { DivisionRuleController } from "../controllers/divisionRule.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";

const router = Router({ mergeParams: true });
const controller = new DivisionRuleController();

// Only SUPER_ADMIN can create global payroll rules
const CREATE_ROLES = [Role.SUPER_ADMIN];

const VIEW_ROLES = [
  Role.SUPER_ADMIN,
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
  Role.PAYROLL_HEAD,
  Role.PAYROLL_ADMINISTRATOR,
  Role.PAYROLL_COMPLIANCE_OFFICER,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.FINANCE_HEAD,
];

/* ----------------------------- CREATE RULE ------------------------------- */

router.post(
  "/",
  authenticate,
  requireRole(CREATE_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.create(req, res);
    res.status(201).json(data);
  }),
);

/* ----------------------------- LIST ALL RULES ---------------------------- */

router.get(
  "/",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getAll(req, res);
    res.status(200).json(data);
  }),
);

/* ----------------------------- GET ACTIVE RULE --------------------------- */

router.get(
  "/active",
  authenticate,
  requireRole(VIEW_ROLES),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getActive(req, res);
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

export default router;
