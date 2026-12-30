import { Router } from "express";
import notificationRoutes from "./notification.routes";
import supervisorRoutes from "./supervisor.routes";
import performanceRoutes from "./performance.routes";
import confirmationRoutes from "./confirmation.routes";
import pipRoutes from "./pip.routes";
import divisionHeadApprovalRoutes from "./division-head-approval.routes";
import contractAllowanceRoutes from "./contract-allowance.routes";
import contractRenewalRoutes from "./contract-renewal.routes";
import discontinuationRoutes from "./discontinuation.routes";
import resignationRoutes from "./resignation.routes";
import visaCancellationRoutes from "./visa-cancellation.routes";
import behavioralIssueRoutes from "./behavioral-issue.routes";
import adhocReviewRoutes from "./adhoc-review.routes";
import unauthorizedAbsenceRoutes from "./unauthorized-absence.routes";

const router = Router();

/**
 * HRIS Module Routes
 * Base path: /hris
 */

router.use("/notifications", notificationRoutes);
router.use("/supervisor", supervisorRoutes);
router.use("/performances", performanceRoutes);
router.use("/confirmations", confirmationRoutes);
router.use("/pips", pipRoutes);
router.use("/division-head-approvals", divisionHeadApprovalRoutes);
router.use("/contract-allowances", contractAllowanceRoutes);
router.use("/contract-renewals", contractRenewalRoutes);
router.use("/discontinuations", discontinuationRoutes);
router.use("/resignations", resignationRoutes);
router.use("/visa-cancellations", visaCancellationRoutes);
router.use("/behavioral-issues", behavioralIssueRoutes);
router.use("/adhoc-reviews", adhocReviewRoutes);
router.use("/unauthorized-absence", unauthorizedAbsenceRoutes);

export default router;