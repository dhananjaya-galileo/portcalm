import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { Role } from "../../../config/roles";
import { OfferLetterChangeRequestController } from "../controllers/offerLetterChangeRequest.controller";
import {
  SubmitOfferLetterChangeRequestSchema,
  RejectOfferLetterChangeRequestSchema,
} from "../validators/offerLetterChangeRequest.schema";

const router = Router();
const controller = new OfferLetterChangeRequestController();

router.use(authenticate);

/**
 * ===============================
 * CANDIDATE
 * ===============================
 */
router.post(
  "/",
  requireRole([Role.CANDIDATE]),
  validate(SubmitOfferLetterChangeRequestSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.submit(req, res);
    res.status(201).json(data);
  }),
);
router.get(
  "/my-active-request",
  requireRole([Role.CANDIDATE]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getMyActiveRequest(req, res);
    res.status(200).json(data);
  }),
);

/**
 * ===============================
 * CREATOR (Division ER or Division Head — whichever onboarded the candidate)
 * From here the candidate re-enters the *original* onboarding workflow at
 * the creator's step and proceeds through the existing remaining steps
 * (Onboarding Reviewer -> Onboarding Approver -> Senior Manager HR ->
 * Candidate -> GM), unmodified.
 * ===============================
 */
router.get(
  "/candidate/:candidateId",
  requireRole([
    Role.DIVISION_ER,
    Role.DIVISION_HEAD,
    Role.ONBOARDING_REVIEWER,
    Role.ONBOARDING_APPROVER,
    Role.ONBOARDING_HEAD,
  ]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.getActiveRequestForCandidate(req, res);
    res.status(200).json(data);
  }),
);
router.put(
  "/candidate/:candidateId/edit-and-advance",
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.editAndAdvance(req, res);
    res.status(200).json(data);
  }),
);
router.post(
  "/candidate/:candidateId/reject",
  requireRole([
    Role.DIVISION_HEAD,
    Role.ONBOARDING_REVIEWER,
    Role.ONBOARDING_APPROVER,
    Role.ONBOARDING_HEAD,
  ]),
  validate(RejectOfferLetterChangeRequestSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await controller.reject(req, res);
    res.status(200).json(data);
  }),
);

export default router;
