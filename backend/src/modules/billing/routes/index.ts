import { Router } from "express";
import billingPeriodRoutes from "./billingPeriod.routes";
import billingEngineRoutes from "./billingEngine.routes";
import billingTransactionRoutes from "./billingTransaction.routes";
import billingReportRoutes from "./billingReport.routes";
import billingAuditLogRoutes from "./billingAuditLog.routes";
import billingApprovalFlowRoutes from "./billingApprovalFlow.routes";
import subDivisionRvBillingConfigRoutes from "./subDivisionRvBillingConfig.routes";

const router = Router();

// POST /billing/run  — run billing engine
// GET  /billing/summary — revenue summary grouped by category
router.use("/", billingEngineRoutes);

// GET/DELETE /billing/transactions[/:id]
router.use("/transactions", billingTransactionRoutes);

// CRUD /billing/periods[/:id]
router.use("/periods", billingPeriodRoutes);

// GET /billing/reports — list billing reports
// POST /billing/reports/generate — generate reports from transactions
router.use("/reports", billingReportRoutes);

// GET/PUT /billing/approval-flow — super admin approval flow config
// POST/PATCH/DELETE /billing/approval-flow/steps
router.use("/approval-flow", billingApprovalFlowRoutes);

// GET /billing/audit-logs — billing audit trail
router.use("/audit-logs", billingAuditLogRoutes);

// PATCH /billing/subdivisions/:subdivisionCode/rv-billing-config — visa team RV date source config
// GET   /billing/subdivisions/:subdivisionCode/rv-billing-config/history
router.use("/subdivisions", subDivisionRvBillingConfigRoutes);

export default router;
