import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";

import { HrbpHeadController } from "../controllers/hrbpHead.controller";
import { validateQuery } from "../../../middlewares/validate.middleware";
import {
  HrbpHeadStatsCardQuerySchema,
  ScopedDashboardStatsQuerySchema,
} from "../validators/divisionDashboardStats.schema";

const router = Router();
const controller = new HrbpHeadController();

/**
 * Apply common middlewares ONCE
 */
router.use(authenticate);
router.use(
  requireRole([
    Role.HRBP_HEAD,
    // Executives can access HRBP-Head report endpoints without subdivision restriction.
    Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
    Role.GM,
  Role.GENERAL_HR_MANAGER,
    Role.CEO,
    Role.COO,
    Role.SUPER_ADMIN,
  ]),
);

/**
 * ===============================
 * HRBP HEAD ROUTES
 * ===============================
 */

// Get all candidates
router.get(
  "/candidates",
  validateQuery(HrbpHeadStatsCardQuerySchema),
  AsyncErrorHandler.wrap(controller.getAllCandidates),
);

router.post(
  "/candidates/export",
  AsyncErrorHandler.wrap(controller.exportCandidatesExcel),
);
router.get(
  "/dashboard-summary",
  AsyncErrorHandler.wrap(controller.getDashboardSummary),
);

router.get(
  "/dashboard-stats",
  requireRole([Role.HRBP_HEAD]),
  validateQuery(ScopedDashboardStatsQuerySchema),
  AsyncErrorHandler.wrap(controller.getDashboardStats),
);

// Get all employees
router.get(
  "/employees",
  validateQuery(HrbpHeadStatsCardQuerySchema),
  AsyncErrorHandler.wrap(controller.getAllEmployees),
);

router.post(
  "/employees/export",
  AsyncErrorHandler.wrap(controller.exportEmployeesExcel),
);

// Get employees on probation
router.get(
  "/employees/probation",
  AsyncErrorHandler.wrap(controller.getEmployeesOnProbation),
);

router.get(
  "/employees/:id",
  AsyncErrorHandler.wrap(controller.getEmployeeDetails),
);

// Get candidates marked as joined
router.get(
  "/candidates-joined",
  AsyncErrorHandler.wrap(controller.getDivisionErJoinedCandidates),
);

// Get single candidate
router.get(
  "/candidates/:candidateId",
  AsyncErrorHandler.wrap(controller.getCandidateDetails),
);

// Get candidate workflow
router.get(
  "/candidates/:candidateId/workflow",
  AsyncErrorHandler.wrap(controller.getCandidateWorkflowDetails),
);

// Get contracts
router.get(
  "/contracts",
  AsyncErrorHandler.wrap(controller.getAllContracts),
);

export default router;