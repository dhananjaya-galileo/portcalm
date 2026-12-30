import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import { PettyCashService } from "../services/pettyCash.service";

export class PettyCashController extends BaseController {
  private service = new PettyCashService();

  getPendingList = async (req: Request, _res: Response) => {
    const data = await this.service.list({ ...req.query, status: "PENDING" });
    return data;
  };

  /** List all petty cash with optional status filter, pagination, search */
  getList = async (req: Request, _res: Response) => {
    const data = await this.service.list(req.query);
    return data;
  };

  getStats = async (_req: Request, _res: Response) => {
    const data = await this.service.getStats();
    return data;
  };

  getById = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const data = await this.service.getById(id);
    return data;
  };

  approve = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { id: userId, role } = (req as UserRequest).user;
    const { receivedBy, remarks } = req.body;
    const data = await this.service.approve(id, userId, role, receivedBy, remarks);
    return data;
  };

  collectCash = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { id: userId } = (req as UserRequest).user;
    const { receivedBy } = req.body;
    const data = await this.service.collectCash(id, userId, receivedBy);
    return data;
  };

  reject = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { id: userId, role } = (req as UserRequest).user;
    const { remarks } = req.body;
    const data = await this.service.reject(id, userId, role, remarks);
    return data;
  };

  addBalance = async (req: Request, _res: Response) => {
    const { id: userId } = (req as UserRequest).user;
    const { lkrAmount, usdAmount, fxRateId, remarks } = req.body;
    const data = await this.service.addLedgerEntry({
      transactionType: "CREDIT_TOPUP",
      lkrAmount,
      usdAmount,
      fxRateId,
      credit: lkrAmount,
      remarks,
      createdBy: userId,
    });
    return data;
  };

  getBalance = async (_req: Request, _res: Response) => {
    const balance = await this.service.getRunningBalance();
    return { balance };
  };

  getLedgerSummary = async (_req: Request, _res: Response) => {
    const data = await this.service.getLedgerSummary();
    return data;
  };

  getLedgerEntries = async (req: Request, _res: Response) => {
    const data = await this.service.getLedgerEntries(req.query);
    return data;
  };

  updateStatus = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { id: userId } = (req as UserRequest).user;
    const { status, varianceAmount, remarks } = req.body;
    const data = await this.service.updateStatusByFinance(id, userId, status, { varianceAmount, remarks });
    return data;
  };

  getReceipts = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const data = await this.service.getReceipts(id);
    return data;
  };

  getBatchCandidates = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const includeAll =
      req.query.includeAll === "true" || req.query.includeAll === "1";
    const data = await this.service.getBatchCandidatesWithPaymentSlips(
      id,
      includeAll,
    );
    return data;
  };

  getTrustReceipt = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const data = await this.service.generateAndGetTrustReceipt(id);
    return data;
  };

  getReturnedAmount = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const data = await this.service.getReturnedAmount(id);
    return data;
  };

  addAdjustment = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const { id: userId } = (req as UserRequest).user;
    const { lkrAmount, remarks } = req.body;
    const data = await this.service.addAdjustment({
      pettyCashId: id,
      lkrAmount,
      remarks,
      createdBy: userId,
    });
    return data;
  };

  /** GET VP Work Order Landing Endorsement data (for display) */
  getLandingEndorsementData = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const data = await this.service.getLandingEndorsementData(id);
    return data;
  };

  /** GET VP Work Order Landing Endorsement Excel export */
  getLandingEndorsementExport = async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await this.service.generateLandingEndorsementExport(id);
    res.setHeader("Content-Type", result.mimeType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.fileName}"`,
    );
    res.setHeader("Content-Length", result.buffer.length);
    res.send(result.buffer);
  };

  /** GET VP Work Order Landing Endorsement PDF export */
  getLandingEndorsementPdf = async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await this.service.generateLandingEndorsementPdf(id);
    res.setHeader("Content-Type", result.mimeType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.fileName}"`,
    );
    res.setHeader("Content-Length", result.buffer.length);
    res.send(result.buffer);
  };

  /** GET VP Work Order Health Check up data (HCU only) */
  getHcuWorkOrderData = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const data = await this.service.getHcuWorkOrderData(id);
    return data;
  };

  /** GET VP Work Order Health Check up Excel export (HCU only) */
  getHcuWorkOrderExport = async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await this.service.generateHcuWorkOrderExport(id);
    res.setHeader("Content-Type", result.mimeType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.fileName}"`,
    );
    res.setHeader("Content-Length", result.buffer.length);
    res.send(result.buffer);
  };

  /** GET VP Work Order Health Check up PDF export (HCU only) */
  getHcuWorkOrderPdf = async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await this.service.generateHcuWorkOrderPdf(id);
    res.setHeader("Content-Type", result.mimeType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.fileName}"`,
    );
    res.setHeader("Content-Length", result.buffer.length);
    res.send(result.buffer);
  };

  /** GET VP Work Order Residence Visa data (RV only) */
  getRvWorkOrderData = async (req: Request, _res: Response) => {
    const { id } = req.params;
    const data = await this.service.getRvWorkOrderData(id);
    return data;
  };

  /** GET VP Work Order Residence Visa Excel export (RV only) */
  getRvWorkOrderExport = async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await this.service.generateRvWorkOrderExport(id);
    res.setHeader("Content-Type", result.mimeType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.fileName}"`,
    );
    res.setHeader("Content-Length", result.buffer.length);
    res.send(result.buffer);
  };

  /** GET VP Work Order Residence Visa PDF export (RV only) */
  getRvWorkOrderPdf = async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await this.service.generateRvWorkOrderPdf(id);
    res.setHeader("Content-Type", result.mimeType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.fileName}"`,
    );
    res.setHeader("Content-Length", result.buffer.length);
    res.send(result.buffer);
  };
}
