import { Router } from "express";
import { CandidateController } from "../controllers/candidate.controller";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { MarkDivisionErJoinedSchema } from "../validators/markDivisionErJoined.schema";
// import { DivisionHeadController } from "../controllers/workflowApproval.controller";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { OnboardingReviewerController } from "../controllers/onbonardingReviewer.controller";

const router = Router({ mergeParams: true });
// const divisionHeadController = new DivisionHeadController();
const candidateController = new CandidateController();
const onboardingReviewerController = new OnboardingReviewerController();

/* -------------------------------------------------------------------------- */
/*                               CANDIDATES                                   */
/* -------------------------------------------------------------------------- */

router.get(
  "/review",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([Role.ONBOARDING_REVIEWER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await onboardingReviewerController.getCandidate(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/approve",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([Role.ONBOARDING_REVIEWER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await onboardingReviewerController.approve(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/reject",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([Role.ONBOARDING_REVIEWER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await onboardingReviewerController.reject(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/request-correction",
  authenticate,
  //   validate(CreateCandidateSchema),
  requireRole([Role.ONBOARDING_REVIEWER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await onboardingReviewerController.requestCorrection(req, res);
    res.status(200).json(data);
  }),
);

router.patch(
  "/confirm-onboarding-reviewer",
  authenticate,
  requireRole([Role.ONBOARDING_REVIEWER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await onboardingReviewerController.confirmOnboardingReviewer(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

router.patch(
  "/joining-date",
  authenticate,
  requireRole([Role.ONBOARDING_REVIEWER]),
  validate(MarkDivisionErJoinedSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const data = await onboardingReviewerController.updateJoiningDate(
      req,
      res,
    );
    res.status(200).json(data);
  }),
);

router.get(
  "/get-offer-letter",
  authenticate,
  requireRole([Role.ONBOARDING_REVIEWER]),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    await candidateController.getOfferLetterForOnboardingReviewer(req, res);
  }),
);

export default router;
