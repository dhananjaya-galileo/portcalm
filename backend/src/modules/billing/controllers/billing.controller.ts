import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { BillingService } from "../services/billing.service";
import { BillingEngineService } from "../services/billingEngine.service";
import type { ApprovalTrackerQuery, BulkDownloadReportsQuery, RevenueReportQuery } from "../validators/billingReport.schema";
import { BillingCategory } from "../../../../prisma/generated/prisma/client";

export class BillingController extends BaseController {
  private billingService = new BillingService();
  private billingEngineService = new BillingEngineService();

  // ─── Billing Period ────────────────────────────────────────

  createPeriod = async (req: Request, _res: Response) => {
    const period = await this.billingService.createPeriod(req.body);
    return { success: true, data: period };
  };

  listPeriods = async (req: Request, _res: Response) => {
    const result = await this.billingService.listPeriods(req.query);
    return { success: true, ...result };
  };

  getPeriodById = async (req: Request, _res: Response) => {
    const period = await this.billingService.getPeriodById(req.params.id);
    return { success: true, data: period };
  };

  updatePeriod = async (req: Request, _res: Response) => {
    const period = await this.billingService.updatePeriod(req.params.id, req.body);
    return { success: true, data: period };
  };

  deletePeriod = async (req: Request, _res: Response) => {
    await this.billingService.deletePeriod(req.params.id);
    return { success: true, message: "Billing period deleted" };
  };

  // ─── Billing Engine ────────────────────────────────────────

  /**
   * POST /billing/run
   * Body: { billingPeriodId: string }
   */
  runBilling = async (req: Request, _res: Response) => {
    const { billingPeriodId } = req.body;
    if (!billingPeriodId) {
      return { success: false, message: "billingPeriodId is required" };
    }
    const result = await this.billingEngineService.runBilling(billingPeriodId);
    return { success: true, data: result };
  };

  /**
   * POST /billing/generate
   * Body: { startDate: string, endDate: string }
   * Finds or creates a BillingPeriod for the date range, then runs the billing engine.
   */
  generateBilling = async (req: Request, _res: Response) => {
    const { startDate, endDate } = req.body;
    if (!startDate || !endDate) {
      return { success: false, message: "startDate and endDate are required" };
    }
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return { success: false, message: "Invalid date format" };
    }
    if (start >= end) {
      return { success: false, message: "startDate must be before endDate" };
    }
    const result = await this.billingEngineService.generateBillingByDateRange(start, end);
    return { success: true, data: result };
  };

  /**
   * GET /billing/summary?billingPeriodId=...
   */
  getSummary = async (req: Request, _res: Response) => {
    const billingPeriodId = req.query.billingPeriodId as string | undefined;
    const summary = await this.billingEngineService.getSummary(billingPeriodId);
    return { success: true, data: summary };
  };

  // ─── Billing Transactions ──────────────────────────────────

  /**
   * GET /billing/transactions
   */
  listTransactions = async (req: Request, res: Response) => {
    const result = await this.billingService.listTransactions(req.query, (req as any).user?.role);
    return { success: true, ...result };
  };

  getSubdivisions = async (req: Request, _res: Response) => {
    const { divisionCode } = req.query as { divisionCode?: string };
    if (!divisionCode) {
      return { success: false, message: "divisionCode is required" };
    }
    const data = await this.billingService.getSubdivisionsForDivision(divisionCode);
    return { success: true, data };
  };

  getTransactionById = async (req: Request, _res: Response) => {
    const tx = await this.billingService.getTransactionById(req.params.id);
    return { success: true, data: tx };
  };

  getTransactionsByPeriod = async (req: Request, _res: Response) => {
    const result = await this.billingService.getTransactionsByPeriod(
      req.params.billingPeriodId,
      req.query,
    );
    return { success: true, ...result };
  };

  deleteTransaction = async (req: Request, _res: Response) => {
    await this.billingService.deleteTransaction(req.params.id);
    return { success: true, message: "Billing transaction deleted" };
  };

  // ─── Billing Reports ───────────────────────────────────────

  /**
   * GET /billing/hr-revenue-summary?billingPeriodId=...
   */
  getHRRevenueSummary = async (req: Request, _res: Response) => {
    const billingPeriodId = req.query.billingPeriodId as string | undefined;
    const data = await this.billingService.getHRRevenueSummary(billingPeriodId);
    return { success: true, data };
  };

  /**
   * GET /billing/hr-revenue-report?billingMonth=YYYY-MM or ?billingPeriodId=...
   */
  getHRRevenueReport = async (req: Request, res: Response) => {
    const data = await this.billingService.getRevenueReport(BillingCategory.HR_REVENUE, req.query as unknown as RevenueReportQuery);
    return { success: true, data };
  };

  /**
   * GET /billing/visa-revenue-report?billingMonth=YYYY-MM or ?billingPeriodId=...
   */
  getVisaRevenueReport = async (req: Request, res: Response) => {
    const data = await this.billingService.getRevenueReport(BillingCategory.VISA_REVENUE, req.query as unknown as RevenueReportQuery);
    return { success: true, data };
  };

  listReports = async (req: Request, res: Response) => {
    const result = await this.billingService.listReports(req.query, (req as any).user?.role);
    return { success: true, ...result };
  };

  getApprovalTracker = async (req: Request, res: Response) => {
    const result = await this.billingService.getApprovalTracker(req.query as unknown as ApprovalTrackerQuery);
    return { success: true, ...result };
  };

  getBulkDownloadReports = async (req: Request, res: Response) => {
    const result = await this.billingService.getBulkDownloadReports(
      req.query as unknown as BulkDownloadReportsQuery,
      (req as any).user?.role,
    );
    return { success: true, ...result };
  };

  generateReports = async (req: Request, res: Response) => {
    const { billingPeriodId } = req.body;
    if (!billingPeriodId) {
      return { success: false, message: "billingPeriodId is required" };
    }
    const result = await this.billingService.generateReports(billingPeriodId, (req as any).user?.id);
    return { success: true, data: result };
  };

  regenerateReport = async (req: Request, res: Response) => {
    const user = (req as any).user;
    const data = await this.billingService.regenerateReport(req.params.id, user.id, user.role);
    return { success: true, data };
  };

  listReportVersions = async (req: Request, res: Response) => {
    const data = await this.billingService.listReportVersions(req.params.id, (req as any).user?.role);
    return { success: true, data };
  };

  getReportVersion = async (req: Request, res: Response) => {
    const data = await this.billingService.getReportVersion(req.params.id, Number(req.params.version), (req as any).user?.role);
    return { success: true, data };
  };

  sendVersionForApproval = async (req: Request, res: Response) => {
    const user = (req as any).user;
    const data = await this.billingService.sendVersionForApproval(req.params.id, req.body.reason, user.role, user.name ?? user.email);
    return { success: true, data };
  };

  approveVersion = async (req: Request, res: Response) => {
    const user = (req as any).user;
    const data = await this.billingService.decideVersionApproval(req.params.id, user.id, user.role, user.name ?? user.email, {
      approved: true,
      notes: req.body.notes,
    });
    return { success: true, data };
  };

  rejectVersion = async (req: Request, res: Response) => {
    const user = (req as any).user;
    const data = await this.billingService.decideVersionApproval(req.params.id, user.id, user.role, user.name ?? user.email, {
      approved: false,
      reason: req.body.reason,
    });
    return { success: true, data };
  };

  submitHRRevenueReport = async (req: Request, res: Response) => {
    const data = await this.billingService.submitRevenueReport(BillingCategory.HR_REVENUE, req.body.billingMonth, (req as any).user);
    return { success: true, data };
  };

  submitVisaRevenueReport = async (req: Request, res: Response) => {
    const data = await this.billingService.submitRevenueReport(BillingCategory.VISA_REVENUE, req.body.billingMonth, (req as any).user);
    return { success: true, data };
  };

  getHRRevenueBillingReport = async (req: Request, res: Response) => {
    const data = await this.billingService.getRevenueBillingReport(BillingCategory.HR_REVENUE, req.query as unknown as RevenueReportQuery);
    return { success: true, data };
  };

  getVisaRevenueBillingReport = async (req: Request, res: Response) => {
    const data = await this.billingService.getRevenueBillingReport(BillingCategory.VISA_REVENUE, req.query as unknown as RevenueReportQuery);
    return { success: true, data };
  };

  // ─── Approval actions ───────────────────────────────────────

  approveReport = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const user = (req as any).user;
    const { signatureBase64, useProfileSignature, notes } = req.body;
    const result = await this.billingService.approveReport(
      id,
      user.id,
      user.role,
      user.name ?? user.email,
      signatureBase64,
      useProfileSignature === true || useProfileSignature === "true",
      notes,
    );
    return { success: true, data: result };
  };

  rejectReport = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const user = (req as any).user;
    // Body is validated and trimmed by RejectReportSchema
    const { reason, signatureBase64, useProfileSignature } = req.body;
    const result = await this.billingService.rejectReport(
      id,
      user.id,
      user.role,
      user.name ?? user.email,
      reason,
      signatureBase64,
      useProfileSignature === true,
    );
    return { success: true, data: result };
  };

  getReportApprovals = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const result = await this.billingService.getReportApprovals(id, (req as any).user?.role);
    return { success: true, data: result };
  };

  getMyApprovals = async (req: Request, _res: Response) => {
    const user = (req as any).user;
    const result = await this.billingService.getMyApprovals(user.id, req.query);
    return Array.isArray(result) ? { success: true, data: result } : { success: true, ...result };
  };

  listPeriodsWithPendingApprovals = async (req: Request, _res: Response) => {
    const user = (req as any).user;
    const data = await this.billingService.listPeriodsWithPendingApprovals(user.role, user.id);
    return { success: true, data };
  };

  listReportsPendingForMe = async (req: Request, _res: Response) => {
    const user = (req as any).user;
    const result = await this.billingService.listReportsPendingForMe(user.id, user.role, req.query);
    return Array.isArray(result) ? { success: true, data: result } : { success: true, ...result };
  };

  // ─── Approval Flow Config ──────────────────────────────────

  getApprovalFlow = async (req: Request, _res: Response) => {
    const flowType = req.query.flowType as any;
    const data = await this.billingService.getApprovalFlow(flowType);
    return { success: true, data };
  };

  replaceApprovalFlow = async (req: Request, _res: Response) => {
    const { flowType, steps } = req.body;
    const data = await this.billingService.replaceApprovalFlow(flowType, steps);
    return { success: true, data };
  };

  createFlowStep = async (req: Request, _res: Response) => {
    const data = await this.billingService.createFlowStep(req.body);
    return { success: true, data };
  };

  updateFlowStep = async (req: Request, _res: Response) => {
    const data = await this.billingService.updateFlowStep(req.params.id, req.body);
    return { success: true, data };
  };

  deleteFlowStep = async (req: Request, _res: Response) => {
    await this.billingService.deleteFlowStep(req.params.id);
    return { success: true, message: "Flow step deleted" };
  };

  // ─── RV Billing Date Source Config ──────────────────────────

  setRvBillingDateField = async (req: Request, _res: Response) => {
    const { subdivisionCode } = req.params;
    const { rvBillingDateField, effectiveFromBillingPeriodId } = req.body;
    const user = (req as any).user;
    const data = await this.billingService.setRvBillingDateField(
      subdivisionCode,
      rvBillingDateField,
      effectiveFromBillingPeriodId,
      user.id,
    );
    return { success: true, data };
  };

  getRvBillingDateFieldHistory = async (req: Request, _res: Response) => {
    const { subdivisionCode } = req.params;
    const data = await this.billingService.getRvBillingDateFieldHistory(subdivisionCode);
    return { success: true, data };
  };
}