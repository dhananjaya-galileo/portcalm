import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { Role } from "../../../config/roles";
import { VisaApproverController } from "../controller/visaApprover.controller";
import { validateQuery } from "../../../middlewares/validate.middleware";
import {
  DivisionDashboardStatsQuerySchema,
  ExecutiveStatsCardQuerySchema,
} from "../../onboarding/validators/divisionDashboardStats.schema";
// import { CandidateController } from "../../onboarding/controllers/candidate.controller";

const router = Router({ mergeParams: true });
const controller = new VisaApproverController();

router.get(
  "/dashboard-stats",
  authenticate,
  requireRole([Role.VISA_APPROVER]),
  validateQuery(DivisionDashboardStatsQuerySchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getDashboardStats(req, res);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.status(200).json(data);
  }),
);

/* -------------------------------------------------------------------------- */
/*                               CANDIDATES                                   */
/* -------------------------------------------------------------------------- */

router.get(
  "/get-all-candidates",
  authenticate,
  requireRole([Role.VISA_REVIEWER, Role.VISA_APPROVER]),
  validateQuery(ExecutiveStatsCardQuerySchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await controller.getAllCandidates(req, res);
    res.status(200).json(data);
  })
);

router.get(
  "/review",
  authenticate,
  requireRole([Role.VISA_REVIEWER, Role.VISA_APPROVER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getCandidate(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/approve",
  authenticate,
  requireRole([
    Role.DIVISION_HEAD,
    Role.VISA_REVIEWER,
    Role.VISA_TEAM_HEAD,
    Role.VISA_APPROVER,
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
  requireRole([Role.DIVISION_HEAD, Role.VISA_REVIEWER, Role.VISA_APPROVER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.requestCorrection(req, res);
    res.status(200).json(data);
  })
);

export default router;
