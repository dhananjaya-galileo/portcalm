import { Router } from "express";
import { Role } from "../../../config/roles";
import { authenticate } from "../../../middlewares/auth.middleware";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate, validateQuery } from "../../../middlewares/validate.middleware";
import { EmployeeChangeRequestController } from "../controllers/employeeChangeRequest.controller";
import { CandidateLeHistorySchema } from "../validators/employeeBillingUpdate.schema";
import {
  ApproveEmployeeChangeRequestSchema,
  ListEmployeeChangeRequestsSchema,
  RejectEmployeeChangeRequestSchema,
} from "../validators/employeeChangeRequest.schema";

const router = Router({ mergeParams: true });
const controller = new EmployeeChangeRequestController();

const APPROVER_ROLES = [Role.PAYROLL_HEAD, Role.VISA_TEAM_HEAD];

router.get(
  "/",
  authenticate,
  requireRole([...APPROVER_ROLES, Role.PAYROLL_ANALYST, Role.HR_DATA_ANALYST]),
  validateQuery(ListEmployeeChangeRequestsSchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await controller.list(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/:requestId/approve",
  authenticate,
  requireRole(APPROVER_ROLES),
  validate(ApproveEmployeeChangeRequestSchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await controller.approve(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/:requestId/reject",
  authenticate,
  requireRole(APPROVER_ROLES),
  validate(RejectEmployeeChangeRequestSchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await controller.reject(req, res);
    res.status(200).json(data);
  }),
);

router.put(
  "/candidates/:candidateId/le-history",
  authenticate,
  requireRole([Role.HR_DATA_ANALYST]),
  validate(CandidateLeHistorySchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await controller.submitCandidateLeHistory(req, res);
    res.status(200).json(data);
  }),
);

export default router;
