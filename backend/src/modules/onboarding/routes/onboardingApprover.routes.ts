import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
// import { DivisionHeadController } from "../controllers/workflowApproval.controller";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { OnboardingApproverController } from "../controllers/onboardingApprover.controller";

const router = Router({ mergeParams: true });
const onboardingApproverController = new OnboardingApproverController();

/* -------------------------------------------------------------------------- */
/*                               CANDIDATES                                   */
/* -------------------------------------------------------------------------- */

router.get(
  "/start",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([Role.ONBOARDING_APPROVER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await onboardingApproverController.getCandidate(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/approve",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([Role.ONBOARDING_APPROVER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await onboardingApproverController.approve(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/reject",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([Role.ONBOARDING_APPROVER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await onboardingApproverController.reject(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/request-correction",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([Role.ONBOARDING_APPROVER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await onboardingApproverController.requestCorrection(req, res);
    res.status(200).json(data);
  }),
);

export default router;
