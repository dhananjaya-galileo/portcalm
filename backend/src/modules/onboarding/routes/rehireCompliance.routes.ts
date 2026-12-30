import { Router } from "express";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import { requireRole } from "../../../middlewares/role.middleware";
import { validate } from "../../../middlewares/validate.middleware";
import { Role } from "../../../config/roles";
import { RehireComplianceController } from "../controllers/rehireCompliance.controller";
import {
  CreateExemptionFlowStepSchema,
  UpdateExemptionFlowStepSchema,
  ReplaceExemptionFlowSchema,
} from "../validators/rehireExemptionApprovalFlow.schema";

const router = Router();
const controller = new RehireComplianceController();

router.use(authenticate);

/**
 * ===============================
 * PREVIOUS DIVISION HEAD APPROVALS
 * ===============================
 */
router.get(
  "/division-head/previous/pending",
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(controller.getPreviousDivisionHeadPendingApprovals),
);
router.get(
  "/division-head/previous/:candidateId",
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(controller.getPreviousDivisionHeadCandidateDetail),
);
router.post(
  "/division-head/previous/:candidateId/approve",
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(controller.approvePreviousDivisionHead),
);
router.post(
  "/division-head/previous/:candidateId/reject",
  requireRole([Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(controller.rejectPreviousDivisionHead),
);

/**
 * ===============================
 * REOPEN CHAIN — GENERAL_HR_MANAGER -> GM -> HR_MANAGER
 * ===============================
 */
router.get(
  "/reopen/eligible",
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(controller.getReopenEligibleCandidates),
);
router.post(
  "/reopen/:candidateId/initiate",
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(controller.initiateReopen),
);
router.get(
  "/reopen/history",
  requireRole([Role.DIVISION_ER, Role.DIVISION_HEAD]),
  AsyncErrorHandler.wrap(controller.getReopenHistory),
);
router.get(
  "/reopen/pending",
  requireRole([Role.GENERAL_HR_MANAGER, Role.GM, Role.HR_MANAGER]),
  AsyncErrorHandler.wrap(controller.getReopenPendingApprovals),
);
router.get(
  "/reopen/candidates/:candidateId",
  requireRole([Role.GENERAL_HR_MANAGER, Role.GM, Role.HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(controller.getReopenCandidateDetail),
);
router.get(
  "/reopen/candidates/:candidateId/workflow",
  requireRole([Role.GENERAL_HR_MANAGER, Role.GM, Role.HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(controller.getReopenCandidateWorkflow),
);
router.post(
  "/reopen/:candidateId/approve",
  requireRole([Role.GENERAL_HR_MANAGER, Role.GM, Role.HR_MANAGER]),
  AsyncErrorHandler.wrap(controller.approveReopenStage),
);
router.post(
  "/reopen/:candidateId/reject",
  requireRole([Role.GENERAL_HR_MANAGER, Role.GM, Role.HR_MANAGER]),
  AsyncErrorHandler.wrap(controller.rejectReopenStage),
);

/**
 * ===============================
 * EXEMPTION REQUESTS
 * ===============================
 * The approval chain (which roles, how many stages) is configured dynamically
 * by Super Admin via /exemption-flow below — so who may list/approve/reject
 * here can't be a fixed role list at the route layer. `authenticate` gates
 * these; the service checks the acting user's role against whatever
 * RehireExemptionApprovalStep.allowedRoles is currently configured for the
 * request's current stage, and 403s if it doesn't match.
 */
router.post(
  "/exemption-requests",
  requireRole([Role.DIVISION_ER, Role.HRBP]),
  AsyncErrorHandler.wrap(controller.requestExemption),
);
router.get(
  "/exemption-requests",
  AsyncErrorHandler.wrap(controller.listExemptionRequests),
);
router.post(
  "/exemption-requests/:id/approve",
  AsyncErrorHandler.wrap(controller.approveExemptionStage),
);
router.post(
  "/exemption-requests/:id/reject",
  AsyncErrorHandler.wrap(controller.rejectExemptionStage),
);

/**
 * ===============================
 * EXEMPTION APPROVAL FLOW CONFIG (Super Admin)
 * ===============================
 */
router.get(
  "/exemption-flow",
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(controller.getExemptionFlowSteps),
);
router.put(
  "/exemption-flow",
  requireRole([Role.SUPER_ADMIN]),
  validate(ReplaceExemptionFlowSchema),
  AsyncErrorHandler.wrap(controller.replaceExemptionFlow),
);
router.post(
  "/exemption-flow/steps",
  requireRole([Role.SUPER_ADMIN]),
  validate(CreateExemptionFlowStepSchema),
  AsyncErrorHandler.wrap(controller.createExemptionFlowStep),
);
router.patch(
  "/exemption-flow/steps/:id",
  requireRole([Role.SUPER_ADMIN]),
  validate(UpdateExemptionFlowStepSchema),
  AsyncErrorHandler.wrap(controller.updateExemptionFlowStep),
);
router.delete(
  "/exemption-flow/steps/:id",
  requireRole([Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(controller.deleteExemptionFlowStep),
);

/**
 * ===============================
 * FULL REHIRE HISTORY (unredacted)
 * ===============================
 */
router.get(
  "/employee/:employeeId/full-history",
  requireRole([Role.GENERAL_HR_MANAGER, Role.GM, Role.HR_MANAGER, Role.SUPER_ADMIN]),
  AsyncErrorHandler.wrap(controller.getFullRehireHistoryForEmployee),
);

export default router;
