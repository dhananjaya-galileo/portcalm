import { Router } from "express";
import { VisaReviewerController } from "../controller/visaReviewer.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { Role } from "../../../config/roles";
import { validateQuery } from "../../../middlewares/validate.middleware";
import {
  DivisionDashboardStatsQuerySchema,
  ExecutiveStatsCardQuerySchema,
} from "../../onboarding/validators/divisionDashboardStats.schema";
// import { CandidateController } from "../../onboarding/controllers/candidate.controller";

const router = Router({ mergeParams: true });
const controller = new VisaReviewerController();

/* -------------------------------------------------------------------------- */
/*                         DASHBOARD SUMMARY                                 */
/* -------------------------------------------------------------------------- */

router.get(
  "/dashboard-stats",
  authenticate,
  requireRole([Role.VISA_REVIEWER]),
  validateQuery(DivisionDashboardStatsQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getDashboardStats(req, res);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.status(200).json(data);
  }),
);

router.get(
  "/dashboard-summary",
  authenticate,
  requireRole([Role.VISA_REVIEWER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getDashboardSummary(req, res);
    res.status(200).json(data);
  })
);

/* -------------------------------------------------------------------------- */
/*                               CANDIDATES                                   */
/* -------------------------------------------------------------------------- */

router.get(
  "/review",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([
    Role.VISA_REVIEWER,
    Role.VISA_TEAM_HEAD,
    Role.POEA_VISA_PROCESSOR,
  ]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getCandidate(req, res);
    res.status(200).json(data);
  })
);

router.get(
  "/get-all-candidates/export-excel",
  authenticate,
  requireRole([Role.VISA_REVIEWER, Role.VISA_TEAM]),
  validateQuery(ExecutiveStatsCardQuerySchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    await controller.exportCandidatesExcel(req, res);
  })
);

router.get(
  "/get-all-candidates",
  authenticate,
  requireRole([Role.VISA_REVIEWER, Role.VISA_TEAM]),
  validateQuery(ExecutiveStatsCardQuerySchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await controller.getAllCandidates(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/approve",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([
    Role.DIVISION_HEAD,
    Role.VISA_REVIEWER,
    Role.VISA_TEAM_HEAD,
    Role.POEA_VISA_PROCESSOR,
    Role.SENIOR_MANAGER_HR,
    Role.GENERAL_HR_MANAGER,
  ]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.approve(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/request-correction",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([Role.DIVISION_HEAD, Role.VISA_REVIEWER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.requestCorrection(req, res);
    res.status(200).json(data);
  })
);

export default router;
