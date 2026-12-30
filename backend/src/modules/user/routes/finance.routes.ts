import { Router } from "express";
import { validate, validateParams } from "../../../middlewares/validate.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import {
  addSubDivisionParamSchema,
  addSubDivisionSchema,
  createDivisionSchema,
  updateDivisionSchema,
} from "../validators/finance.schema";
import { FinanceController } from "../controllers/finance.controller";
import { authenticate } from "../../../middlewares/auth.middleware";

const router = Router();

router.post(
  "/create-division",
  authenticate,
  validate(createDivisionSchema),
  requireRole([
    Role.FINANCE_HEAD,
    Role.FINANCE_TEAM,
    Role.CLIENT_SERVICE_HEAD,
    Role.CLIENT_SERVICE_TEAM,
  ]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await FinanceController.createDivision(req);
    res.status(200).json(data);
  })
);

router.get(
  "/dashboard-summary",
  authenticate,
  requireRole([Role.FINANCE_HEAD, Role.FINANCE_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await FinanceController.getDashboardSummary(req);
    res.status(200).json(result);
  })
);

router.get(
  "/sidebar-stats",
  authenticate,
  requireRole([Role.FINANCE_HEAD, Role.FINANCE_TEAM]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await FinanceController.getSidebarStats(req);
    res.status(200).json(data);
  })
);

router.get(
  "/get-divisions",
  authenticate,
  requireRole([Role.FINANCE_HEAD, Role.FINANCE_TEAM, Role.CLIENT_SERVICE_HEAD, Role.CLIENT_SERVICE_TEAM, Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER, Role.GM,
  Role.GENERAL_HR_MANAGER, Role.CEO, Role.COO, Role.SUPER_ADMIN, Role.VISA_TEAM_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await FinanceController.getDivisions(req);
    res.status(200).json(data);
  })
);

router.get(
  "/get-division/:id",
  authenticate,
  requireRole([Role.FINANCE_HEAD, Role.FINANCE_TEAM, Role.CLIENT_SERVICE_HEAD, Role.CLIENT_SERVICE_TEAM, Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER, Role.GM,
  Role.GENERAL_HR_MANAGER, Role.CEO, Role.COO, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await FinanceController.getDivisionById(req);
    res.status(200).json(data);
  })
);

router.get(
  "/get-users-by-role/:role",
  authenticate,
  requireRole([Role.FINANCE_HEAD, Role.FINANCE_TEAM]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await FinanceController.getUsersByRole(req);
    res.status(200).json(data);
  })
);

// Client Service: add a single sub-division to an existing division
router.post(
  "/divisions/:id/sub-divisions",
  authenticate,
  requireRole([Role.CLIENT_SERVICE_HEAD, Role.CLIENT_SERVICE_TEAM]),
  validateParams(addSubDivisionParamSchema),
  validate(addSubDivisionSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await FinanceController.addSubDivision(req);
    res.status(201).json(data);
  })
);

router.put(
  "/update-division/:id",
  authenticate,
  requireRole([
    Role.FINANCE_HEAD,
    Role.FINANCE_TEAM,
    Role.CLIENT_SERVICE_HEAD,
    Role.CLIENT_SERVICE_TEAM,
    Role.SUPER_ADMIN,
  ]),
  validate(updateDivisionSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await FinanceController.updateDivision(req);
    res.status(200).json(data);
  })
);

export default router;
