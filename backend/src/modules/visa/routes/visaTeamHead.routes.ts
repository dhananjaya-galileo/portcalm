import { Router } from "express";

import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { Role } from "../../../config/roles";
import { VisaTeamHeadController } from "../controller/visaTeamHead.controller";
import { validate, validateQuery } from "../../../middlewares/validate.middleware";
import { DivisionDashboardStatsQuerySchema } from "../../onboarding/validators/divisionDashboardStats.schema";
import { uploadLocalStorage, handleMulterError } from "../../../middlewares/upload.middleware";
import { VisaTeamStatsCardQuerySchema } from "../../onboarding/validators/divisionDashboardStats.schema";
import { ActOnCancelOrWithdrawApprovalSchema } from "../../onboarding/validators/cancelOrWithdraw.schema";

const router = Router({ mergeParams: true });
const controller = new VisaTeamHeadController();

/* -------------------------------------------------------------------------- */
/*                         DASHBOARD SUMMARY                                  */
/* -------------------------------------------------------------------------- */

router.get(
  "/dashboard-stats",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD]),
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
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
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
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getCandidate(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/sign-pc-offer-letter",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD]),
  uploadLocalStorage.single("signature"),
  handleMulterError,
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.signPoliceClearanceOfferLetter(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/generate-pc-offer-letter",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.generatePoliceClearanceOfferLetter(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/request-pc-correction",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.requestPoliceClearanceCorrection(req, res);
    res.status(200).json(data);
  })
);

router.get(
  "/police-clearance-status",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.SUPER_ADMIN, Role.VISA_REVIEWER, Role.VISA_APPROVER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getPoliceClearanceStatus(req, res);
    res.status(200).json(data);
  })
);

router.get(
  "/pending-police-clearance",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.SUPER_ADMIN, Role.VISA_REVIEWER, Role.VISA_APPROVER, Role.VISA_TEAM]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getCandidatesWithoutPoliceClearance(req, res);
    res.status(200).json(data);
  })
);

router.get(
  "/awaiting-police-clearance",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.SUPER_ADMIN, Role.VISA_REVIEWER, Role.VISA_APPROVER, Role.VISA_TEAM]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getExpatsAwaitingPoliceClearance(req, res);
    res.status(200).json(data);
  })
);

router.get(
  "/get-all-candidates/export-excel",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  validateQuery(VisaTeamStatsCardQuerySchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    await controller.exportCandidatesExcel(req, res);
  })
);

router.get(
  "/get-all-candidates",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  validateQuery(VisaTeamStatsCardQuerySchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await controller.getAllCandidates(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/approve",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([Role.VISA_TEAM_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.approve(req, res);
    res.status(200).json(data);
  })
);

router.post(
  "/request-correction",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([Role.VISA_TEAM_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.requestCorrection(req, res);
    res.status(200).json(data);
  })
);

router.get(
  "/cancel-withdraw-approvals",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getCancelOrWithdrawApprovals(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/cancel-withdraw-approvals/:requestId/act",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.SUPER_ADMIN]),
  validate(ActOnCancelOrWithdrawApprovalSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.actOnCancelOrWithdrawApproval(req, res);
    res.status(200).json(data);
  }),
);

router.get(
  "/sidebar-stats",
  authenticate,
  requireRole([Role.VISA_TEAM_HEAD, Role.VISA_TEAM, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.getSidebarStats(req, res);
    res.status(200).json(data);
  })
);

export default router;
