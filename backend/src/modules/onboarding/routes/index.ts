import express from "express";
import candidateRoutes from "./candidate.routes";
import divisionHeadRoutes from "./divisionHead.routes";
import onBoardingReviewerRoutes from "./onBoardingReviewer.routes";

import onBoardingApproverRoutes from "./onboardingApprover.routes";
import divisionRoutes from "./division.routes";
import seniorManagerHrRoutes from "./seniorManagerHr.routes";
import executiveRoutes from "./executive.routes";
import gmRoutes from "./gm.routes";
import hrbpRoutes from "./hrbp.routes";
import hrbpHeadRoutes from "./hrbpHead.routes";
import hrbpReportsRoutes from "./hrbpReports.routes";
import epfTrackingRoutes from "./epfTracking.routes";
import hrbpSettingsRoutes from "./hrbpSettings.routes";
import clientServiceRoutes from "./clientService.routes";
import clientServiceSettingsRoutes from "./clientServiceSettings.routes";
import rehireComplianceRoutes from "./rehireCompliance.routes";
import hrOpsAllowanceRoutes from "./hrOpsAllowance.routes";
import offerLetterChangeRequestRoutes from "./offerLetterChangeRequest.routes";
import offerAutoWithdrawSettingsRoutes from "./offerAutoWithdrawSettings.routes";
import declinedCandidateArchiveRoutes from "./declinedCandidateArchive.routes";
import { CandidateController } from "../controllers/candidate.controller";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { Role } from "../../../config/roles";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { ActOnCancelOrWithdrawApprovalSchema } from "../validators/cancelOrWithdraw.schema";

const router = express.Router();
const candidateController = new CandidateController();

// Cancel / Withdraw approvals queue
router.get(
  "/cancel-withdraw-approvals",
  authenticate,
  requireRole([
    Role.SUPER_ADMIN,
    Role.DIVISION_HEAD,
    Role.VISA_TEAM_HEAD,
    Role.ONBOARDING_HEAD,
    Role.ONBOARDING_APPROVER,
  ]),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await candidateController.getCancelOrWithdrawApprovals(req, res);
    res.status(200).json(data);
  }),
);

router.post(
  "/cancel-withdraw-approvals/:requestId/act",
  authenticate,
  requireRole([
    Role.SUPER_ADMIN,
    Role.DIVISION_HEAD,
    Role.VISA_TEAM_HEAD,
    Role.ONBOARDING_HEAD,
    Role.ONBOARDING_APPROVER,
  ]),
  validate(ActOnCancelOrWithdrawApprovalSchema),
  AsyncErrorHandler.wrap(async (req, res) => {
    const data = await candidateController.actOnCancelOrWithdrawApproval(req, res);
    res.status(200).json(data);
  }),
);

// Mount sub-routers
router.use("/candidate", candidateRoutes);

router.use("/:candidateId/division-head", divisionHeadRoutes);

router.use("/:candidateId/reviewer", onBoardingReviewerRoutes);

router.use("/:candidateId/approver", onBoardingApproverRoutes);

router.use("/division", divisionRoutes);

router.use("/:candidateId/senior-manager-hr", seniorManagerHrRoutes);

router.use("/executive", executiveRoutes);

router.use("/:candidateId/gm", gmRoutes);

//HRBP
router.use("/hrbp", hrbpRoutes);
// HRBP_HEAD
router.use("/hrbp-head", hrbpHeadRoutes);

// HRBP / HRBP Head dashboard reports (read-only, all divisions)
router.use("/hrbp-reports", hrbpReportsRoutes);

// HRBP EPF / ETF tracking: mark / un-mark items, due-day settings
router.use("/hrbp-epf", epfTrackingRoutes);

// HRBP / HRBP Head personal settings (own aging alert thresholds)
router.use("/hrbp-settings", hrbpSettingsRoutes);
// CLIENT_SERVICE_HEAD / CLIENT_SERVICE_TEAM — own settings (aging alert rules)
router.use("/client-service/settings", clientServiceSettingsRoutes);
// CLIENT_SERVICE_HEAD / CLIENT_SERVICE_TEAM (read-only)
router.use("/client-service", clientServiceRoutes);

// Rehire compliance workflow (Previous Division Head, reopen chain, exemptions)
router.use("/rehire-compliance", rehireComplianceRoutes);

// HR Ops allowance review
router.use("/hr-ops", hrOpsAllowanceRoutes);

// Offer letter change request flow (candidate-initiated, local candidates only)
router.use("/offer-letter-change-requests", offerLetterChangeRequestRoutes);

// Offer auto-withdrawal & response timeline configuration (Onboarding Head)
router.use("/offer-auto-withdrawal-settings", offerAutoWithdrawSettingsRoutes);

// Declined-offer candidate archive (Super Admin)
router.use("/super-admin/declined-candidates-archive", declinedCandidateArchiveRoutes);

export default router;
