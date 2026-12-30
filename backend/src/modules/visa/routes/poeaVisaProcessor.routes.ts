import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { Role } from "../../../config/roles";
import { PoeaVisaProcessorController } from "../controller/poeaVisaProcessor.controller";
import { validateQuery } from "../../../middlewares/validate.middleware";
import { DivisionDashboardStatsQuerySchema } from "../../onboarding/validators/divisionDashboardStats.schema";
import { PoeaStatsCardQuerySchema } from "../../onboarding/validators/divisionDashboardStats.schema";

const router = Router({ mergeParams: true });
const controller = new PoeaVisaProcessorController();

/* -------------------------------------------------------------------------- */
/*                         DASHBOARD SUMMARY                                 */
/* -------------------------------------------------------------------------- */

router.get(
  "/dashboard-stats",
  authenticate,
  requireRole([Role.POEA_VISA_PROCESSOR]),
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
  requireRole([Role.POEA_VISA_PROCESSOR]),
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
  }),
);

router.get(
  "/get-all-candidates",
  authenticate,
  requireRole([Role.POEA_VISA_PROCESSOR]),
  validateQuery(PoeaStatsCardQuerySchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const data = await controller.getAllCandidates(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/approve",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([Role.POEA_VISA_PROCESSOR]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.approve(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/update-poea-clearance-date",
  authenticate,
  requireRole([Role.POEA_VISA_PROCESSOR]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.updatePoeaClearanceDate(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/update-airmail-number",
  authenticate,
  requireRole([Role.POEA_VISA_PROCESSOR]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.updateAirmailNumber(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/request-correction",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([Role.POEA_VISA_PROCESSOR]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await controller.requestCorrection(req, res);
    res.status(200).json(data);
  }),
);

export default router;
