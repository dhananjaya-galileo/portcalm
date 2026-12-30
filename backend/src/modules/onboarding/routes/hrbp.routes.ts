// src/modules/hrbp/routes/hrbp.routes.ts

import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";

import { HrbpController } from "../controllers/hrbp.controller";
import { validateQuery } from "../../../middlewares/validate.middleware";
import {
  HrbpStatsCardQuerySchema,
  ScopedDashboardStatsQuerySchema,
} from "../validators/divisionDashboardStats.schema";

const router = Router();
const controller = new HrbpController();

/**
 * Apply common middlewares ONCE
 */
const HRBP_ROUTE_ROLES = [
  Role.HRBP,
  Role.HRBP_HEAD,
  // Executives can access HRBP report endpoints without subdivision restriction.
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.GM,
  Role.CEO,
  Role.COO,
  Role.SUPER_ADMIN,
];

router.use(authenticate);
router.use(
  requireRole([
    ...HRBP_ROUTE_ROLES,
    // HR Data Analyst: read-only (divisions overview + reports). Every
    // state-changing route below re-checks HRBP_ROUTE_ROLES or narrower.
    Role.HR_DATA_ANALYST,
  ]),
);

/**
 * ===============================
 * HRBP ROUTES
 * ===============================
 */

// Get all divisions
router.get("/divisions", AsyncErrorHandler.wrap(controller.getAllDivisions));

// Dashboard stats: day / month / year counts (HRBP only)
router.get(
  "/dashboard-stats",
  requireRole([Role.HRBP]),
  validateQuery(ScopedDashboardStatsQuerySchema),
  AsyncErrorHandler.wrap(controller.getDashboardStats),
);

// Get division by ID
router.get(
  "/divisions/:divisionId",
  AsyncErrorHandler.wrap(controller.getDivisionById),
);

// Get all candidates
router.get(
  "/candidates",
  validateQuery(HrbpStatsCardQuerySchema),
  AsyncErrorHandler.wrap(controller.getAllCandidates),
);

router.post(
  "/candidates/export",
  AsyncErrorHandler.wrap(controller.exportCandidatesExcel),
);

router.get(
  "/employees",
  validateQuery(HrbpStatsCardQuerySchema),
  AsyncErrorHandler.wrap(controller.getAllEmployees),
);

router.post(
  "/employees/export",
  AsyncErrorHandler.wrap(controller.exportEmployeesExcel),
);

// Get employees on probation
router.get(
  "/employees/probation",
  validateQuery(HrbpStatsCardQuerySchema),
  AsyncErrorHandler.wrap(controller.getEmployeesOnProbation),
);

router.get(
  "/employees/:id",
  AsyncErrorHandler.wrap(controller.getEmployeeDetails),
);

// Get single candidate details
router.get(
  "/candidates/:candidateId",
  AsyncErrorHandler.wrap(controller.getCandidateDetails),
);

// Get candidate workflow
router.get(
  "/candidates/:candidateId/workflow",
  AsyncErrorHandler.wrap(controller.getCandidateWorkflowDetails),
);

// Get all contracts
router.get("/contracts", AsyncErrorHandler.wrap(controller.getAllContracts));

// Get candidates marked as joined by Division ER
router.get(
  "/candidates-joined",
  AsyncErrorHandler.wrap(controller.getDivisionErJoinedCandidates),
);

router.post(
  "/candidates-joined/export",
  AsyncErrorHandler.wrap(controller.exportJoinedCandidatesExcel),
);

// Confirm a joined candidate — HRBP/HRBP_HEAD only (narrower than the router-level view roles)
router.patch(
  "/candidates-joined/:candidateId/confirm",
  requireRole([Role.HRBP, Role.HRBP_HEAD]),
  AsyncErrorHandler.wrap(controller.confirmHrbpJoined),
);


// ===============================
// REJOIN APPROVALS (Previous-subdivision HRBP only)
// ===============================

router.get("/rejoin-approvals", AsyncErrorHandler.wrap(controller.getRejoinPendingApprovals));

router.post(
  "/rejoin/:candidateId/approve",
  requireRole(HRBP_ROUTE_ROLES),
  AsyncErrorHandler.wrap(controller.approveRejoinCandidate),
);

router.post(
  "/rejoin/:candidateId/reject",
  requireRole(HRBP_ROUTE_ROLES),
  AsyncErrorHandler.wrap(controller.rejectRejoinCandidate),
);

export default router;
