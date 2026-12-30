import { Prisma, PettyCashStatus, WorkOrderType, ApprovalRole } from "../../../../prisma/generated/prisma/client";
import { BaseService } from "../../../core/BaseService";
import { PettyCashRepository } from "../repository/pettyCash.repository";
import { PettyCashReceiptRepository } from "../repository/pettyCashReceipt.repository";
import { LedgerRepository } from "../repository/ledger.repository";
import { prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import path from "path";
import os from "os";
import { randomUUID } from "crypto";
import { writeFileSync, unlinkSync, existsSync } from "fs";
import { S3Service } from "../../../services/s3.service";
import { DocumentService } from "../../templateEngine/services/document.service";
import { UserSignService } from "../../user/services/userSign.service";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { toWords } from "number-to-words";
import { formatDate } from "../../../utils/date";
import {
  WorkOrderReferencePdfGenerator,
  type WorkOrderReferencePdfConfig,
} from "../../templateEngine/pdf-templates/workOrderReferencePdfGenerator";
import type { WorkOrderReferenceExcelData, WorkOrderReferenceItemDto } from "../../templateEngine/dtos/work-order-reference.dto";
import { WorkOrderReferenceExcelGenerator } from "../../templateEngine/pdf-templates/workOrderReferenceExcelGenerator";
import { HcuWorkOrderExcelGenerator } from "../../templateEngine/pdf-templates/hcuWorkOrderExcelGenerator";
import {
  RvWorkOrderExcelGenerator,
  type RvWorkOrderItemDto,
} from "../../templateEngine/pdf-templates/rvWorkOrderExcelGenerator";

export class PettyCashService extends BaseService {
  private pettyCashRepo = new PettyCashRepository();
  private receiptRepo = new PettyCashReceiptRepository();
  private ledgerRepo = new LedgerRepository();
  private s3 = new S3Service();

  // ─── PettyCash CRUD ────────────────────────────────────────

  async getById(id: string) {
    const rawRecord = await this.pettyCashRepo.findById(id);
    const record = this.ensureExists(rawRecord, "Petty cash record not found") as any;

    const batch = record.hcuBatch ?? record.leBatch ?? record.rvBatch;
    let excludedItems: Array<{ amount: number; pettyCashRemarkType: string | null }> = [];
    if (batch?.items && Array.isArray(batch.items)) {
      excludedItems = batch.items.filter(
        (i: any) =>
          i.pettyCashRemarkType === "EXCLUDED_BEFORE_ISSUANCE" ||
          i.pettycashRemark === "EXCLUDED_BEFORE_ISSUANCE"
      );
    }
    const excludedCount = excludedItems.length;
    const excludedAmountUsd = excludedItems.reduce(
      (sum: number, i: any) => sum + (Number(i.amount) || 0),
      0
    );
    const fxRate = Number(record.appliedFxRate ?? record.fxRate?.rate ?? 0);
    const excludedAmountLkr = fxRate > 0 ? excludedAmountUsd * fxRate : null;

    const excludedBeforeIssuanceSummary = {
      count: excludedCount,
      amountUsd: excludedAmountUsd,
      amountLkr: excludedAmountLkr,
    };

    // Enrich approvalTransactions with approver name and designation (role)
    const transactions: Array<{ actedBy: string; [k: string]: unknown }> =
      record.approvalTransactions ?? [];
    if (transactions.length > 0) {
      const userIds: string[] = [...new Set(transactions.map((tx) => tx.actedBy))];
      const users = await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, name: true, role: true },
      });
      const userMap = Object.fromEntries(users.map((u) => [u.id, u]));
      return {
        ...record,
        excludedBeforeIssuanceSummary,
        approvalTransactions: transactions.map((tx) => ({
          ...tx,
          actedByUser: userMap[tx.actedBy] ?? null,
        })),
      };
    }

    return {
      ...record,
      excludedBeforeIssuanceSummary,
    };
  }

  async getByBatchId(batchId: string, workOrderType: WorkOrderType) {
    const record = await this.pettyCashRepo.findByBatchId(batchId, workOrderType);
    return this.ensureExists(record, "Petty cash record not found for this batch");
  }

  async list(query: any) {
    const { page, limit, skip } = this.getPaginationParams(query);

    const { data, total } = await this.pettyCashRepo.findAll(
      {
        status: query.status as PettyCashStatus | undefined,
        search: query.search,
      },
      { skip, limit },
    );

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getStats() {
    return this.pettyCashRepo.getStats();
  }

  private static APPROVAL_LEVELS: { level: number; role: ApprovalRole }[] = [
    { level: 1, role: "VISA_TEAM" },
    { level: 2, role: "SENIOR_MANAGER_HR" },
    { level: 3, role: "FINANCE" },
  ];

  private async generateRefNo(): Promise<string> {
    const now = new Date();
    const year = now.getFullYear().toString().slice(-2);
    const month = (now.getMonth() + 1).toString().padStart(2, "0");
    const prefix = `PC-${year}${month}`;

    const lastRecord = await prisma.pettyCash.findFirst({
      where: { pettyCashRefNo: { startsWith: prefix } },
      orderBy: { pettyCashRefNo: "desc" },
    });

    const seq = lastRecord
      ? parseInt(lastRecord.pettyCashRefNo.split("-").pop() || "0", 10) + 1
      : 1;

    return `${prefix}-${seq.toString().padStart(4, "0")}`;
  }

  async create(payload: {
    workOrderType: WorkOrderType;
    amountUsd?: number | string;
    amountLkr?: number | string;
    fxRateId?: string;
  }) {
    const pettyCashRefNo = await this.generateRefNo();

    let amountLkr: Prisma.Decimal;
    let amountUsd: Prisma.Decimal | undefined;

    if (payload.amountUsd !== undefined) {
      amountUsd = new Prisma.Decimal(payload.amountUsd);

      if (payload.fxRateId) {
        const fxRate = await prisma.fxRate.findUnique({ where: { id: payload.fxRateId } });
        amountLkr = fxRate
          ? amountUsd.mul(new Prisma.Decimal(fxRate.rate))
          : new Prisma.Decimal(0);
      } else {
        amountLkr = new Prisma.Decimal(0); // will be filled when Finance uploads the FX rate
      }
    } else if (payload.amountLkr !== undefined) {
      amountLkr = new Prisma.Decimal(payload.amountLkr);
    } else {
      throw new ErrorHandler("Either amountUsd or amountLkr must be provided", 400);
    }

    return this.pettyCashRepo.create({
      pettyCashRefNo,
      workOrderType: payload.workOrderType,
      amountLkr,
      ...(amountUsd !== undefined && { amountUsd }),
      ...(payload.fxRateId && { fxRate: { connect: { id: payload.fxRateId } } }),
      approvals: {
        create: PettyCashService.APPROVAL_LEVELS.map((a) => ({
          level: a.level,
          role: a.role,
        })),
      },
    });
  }

  async update(
    id: string,
    data: Prisma.PettyCashUpdateInput,
  ) {
    await this.getById(id);
    return this.pettyCashRepo.update(id, data);
  }

  async delete(id: string) {
    await this.getById(id);
    return this.pettyCashRepo.delete(id);
  }

  // ─── Status Transitions ───────────────────────────────────

  private static ROLE_TO_APPROVAL: Record<string, ApprovalRole> = {
    VISA_TEAM: "VISA_TEAM",
    VISA_TEAM_HEAD: "VISA_TEAM",
    SENIOR_MANAGER_HR: "SENIOR_MANAGER_HR",
    GENERAL_HR_MANAGER: "SENIOR_MANAGER_HR",
    FINANCE_TEAM: "FINANCE",
    FINANCE_HEAD: "FINANCE",
  };

  async approve(
    id: string,
    approvedBy: string,
    userRole: string,
    receivedBy?: string,
    remarks?: string,
  ) {
    let record = await this.getById(id);
    const allowedApprovalRole = PettyCashService.ROLE_TO_APPROVAL[userRole];

    // When status is REJECTED, only visa team can re-approve (resets back to PENDING)
    if (record.status === "REJECTED") {
      if (allowedApprovalRole !== "VISA_TEAM") {
        throw new ErrorHandler("Only Visa Team can re-approve a rejected record", 403);
      }
      await this.pettyCashRepo.updateStatus(id, "PENDING");
      record = await this.getById(id);
    } else if (record.status !== "PENDING") {
      throw new ErrorHandler("Only PENDING records can be approved", 400);
    }

    const nextApproval = await prisma.pettyCashApproval.findFirst({
      where: { pettyCashId: id, status: "PENDING" },
      orderBy: { level: "asc" },
    });

    if (!nextApproval) {
      throw new ErrorHandler("No pending approval levels remaining", 400);
    }

    if (!allowedApprovalRole || allowedApprovalRole !== nextApproval!.role) {
      throw new ErrorHandler(
        `This approval level requires ${nextApproval!.role} role`,
        403,
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.pettyCashApproval.update({
        where: { id: nextApproval!.id },
        data: {
          status: "APPROVED",
          approvedBy,
          approvedAt: new Date(),
          remarks: remarks || undefined,
        },
      });

      await tx.pettyCashApprovalTransaction.create({
        data: {
          pettyCashId: id,
          level: nextApproval!.level,
          role: nextApproval!.role,
          action: "APPROVED",
          actedBy: approvedBy,
          remarks: remarks || undefined,
        },
      });
    });

    // Check if all levels are now approved
    const remainingPending = await prisma.pettyCashApproval.count({
      where: { pettyCashId: id, status: "PENDING" },
    });

    if (remainingPending === 0) {
      // Finance is the final approver → auto-issue + generate trust receipt
      return this.issueAfterApproval(id, approvedBy, receivedBy);
    }

    return this.getById(id);
  }

  private async issueAfterApproval(
    id: string,
    issuedBy: string,
    receivedBy?: string,
  ) {
    const record = await this.getById(id);

    return this.executeInTransaction(async (tx) => {
      // 1. Update status to ISSUED with finance details
      const updated = await this.pettyCashRepo.updateStatus(
        id,
        "ISSUED",
        {
          issuedBy,
          issuedAt: new Date(),
          receivedBy,
          paymentMethod: "Cash",
        },
        tx,
      );

      // 2. Create ledger DEBIT_ISSUE entry
      const runningBalance = await this.ledgerRepo.getRunningBalance(tx);

      await this.ledgerRepo.create(
        {
          transactionType: "DEBIT_ISSUE",
          pettyCash: { connect: { id } },
          lkrAmount: record.amountLkr,
          debit: record.amountLkr,
          runningBalance: runningBalance.sub(record.amountLkr),
          createdBy: issuedBy,
        },
        tx,
      );

      // 3. Auto-generate Trust Receipt
      const trustReceiptNo = await this.generateTrustReceiptNo();

      await this.receiptRepo.create(
        {
          trustReceiptNo,
          pettyCash: { connect: { id } },
          receiptType: "RECEIPT",
          filePath: "",
          uploadedBy: issuedBy,
        },
        tx as any,
      );

      return updated;
    }, "pettyCash.issueAfterApproval");
  }

  async collectCash(id: string, userId: string, receivedBy?: string) {
    const record = await this.getById(id);
    if (record.status !== "ISSUED") {
      throw new ErrorHandler("Only ISSUED records can be marked as cash collected", 400);
    }

    return this.pettyCashRepo.update(id, {
      receivedBy: receivedBy || userId,
    });
  }

  async reject(id: string, rejectedBy: string, userRole: string, remarks?: string) {
    const record = await this.getById(id);
    if (record.status !== "PENDING") {
      throw new ErrorHandler("Only PENDING records can be rejected", 400);
    }

    const nextApproval = await prisma.pettyCashApproval.findFirst({
      where: { pettyCashId: id, status: "PENDING" },
      orderBy: { level: "asc" },
    });

    if (!nextApproval) {
      throw new ErrorHandler("No pending approval levels remaining", 400);
    }

    const allowedApprovalRole = PettyCashService.ROLE_TO_APPROVAL[userRole];
    if (!allowedApprovalRole || allowedApprovalRole !== nextApproval!.role) {
      throw new ErrorHandler(
        `This approval level requires ${nextApproval!.role} role`,
        403,
      );
    }

    return this.executeInTransaction(async (tx) => {
      // Store the rejection in the transaction log before resetting
      await tx.pettyCashApprovalTransaction.create({
        data: {
          pettyCashId: id,
          level: nextApproval!.level,
          role: nextApproval!.role,
          action: "REJECTED",
          actedBy: rejectedBy,
          remarks,
        },
      });

      // Reset all approval levels back to PENDING so visa team can re-approve
      await tx.pettyCashApproval.updateMany({
        where: { pettyCashId: id },
        data: {
          status: "PENDING",
          approvedBy: null,
          approvedAt: null,
          rejectedBy: null,
          rejectedAt: null,
          remarks: null,
        },
      });

      // Set petty cash status to REJECTED so it surfaces as rejected
      return this.pettyCashRepo.updateStatus(id, "REJECTED", undefined, tx);
    }, "pettyCash.reject");
  }

  async issue(id: string, issuedBy: string) {
    const record = await this.getById(id);
    if (record.status !== "APPROVED") {
      throw new ErrorHandler("Only APPROVED records can be issued", 400);
    }

    return this.executeInTransaction(async (tx) => {
      const updated = await this.pettyCashRepo.updateStatus(
        id,
        "ISSUED",
        { issuedBy, issuedAt: new Date() },
        tx,
      );

      const runningBalance = await this.ledgerRepo.getRunningBalance(tx);

      await this.ledgerRepo.create(
        {
          transactionType: "DEBIT_ISSUE",
          pettyCash: { connect: { id } },
          lkrAmount: record.amountLkr,
          debit: record.amountLkr,
          runningBalance: runningBalance.sub(record.amountLkr),
          createdBy: issuedBy,
        },
        tx,
      );

      return updated;
    }, "pettyCash.issue");
  }

  async settle(
    id: string,
    settledBy: string,
    varianceAmount?: number | string,
  ) {
    const record = await this.getById(id);
    if (record.status !== "ISSUED") {
      throw new ErrorHandler("Only ISSUED records can be settled", 400);
    }

    return this.executeInTransaction(async (tx) => {
      const updated = await this.pettyCashRepo.updateStatus(
        id,
        "SETTLED",
        {
          settledAt: new Date(),
          ...(varianceAmount !== undefined && {
            varianceAmount: new Prisma.Decimal(varianceAmount),
          }),
        },
        tx,
      );

      const runningBalance = await this.ledgerRepo.getRunningBalance(tx);
      const settlementAmount = varianceAmount
        ? record.amountLkr.sub(new Prisma.Decimal(varianceAmount))
        : record.amountLkr;

      await this.ledgerRepo.create(
        {
          transactionType: "SETTLEMENT",
          pettyCash: { connect: { id } },
          lkrAmount: settlementAmount,
          credit: 0, // amount returned doesn't affect balance since we already credited the full amount at issue time; variance is captured separately
          runningBalance: runningBalance.add(0),
          createdBy: settledBy,
        },
        tx,
      );

      return updated;
    }, "pettyCash.settle");
  }

  async updateStatusByFinance(
    id: string,
    userId: string,
    status: PettyCashStatus,
    options?: { varianceAmount?: number | string; remarks?: string },
  ) {
    const record = await this.getById(id);

    if (status === "SETTLED") {
      if (record.status !== "ISSUED") {
        throw new ErrorHandler("Only ISSUED records can be settled", 400);
      }
      // If a varianceAmount was explicitly provided, honour it.
      // Otherwise derive it from ADJUSTMENT credits so that the SETTLEMENT
      // ledger entry only credits the amount actually spent
      // (amountLkr − totalReturned), avoiding double-counting.
      const varianceAmount =
        options?.varianceAmount !== undefined
          ? options.varianceAmount
          : (await this.ledgerRepo.getReturnedAmount(id)).totalReturned.toString();
      return this.settle(id, userId, varianceAmount);
    }

    if (status === "OVERDUE") {
      if (record.status !== "ISSUED") {
        throw new ErrorHandler("Only ISSUED records can be marked as OVERDUE", 400);
      }
      return this.pettyCashRepo.updateStatus(id, "OVERDUE");
    }

    throw new ErrorHandler(`Invalid status transition to ${status}`, 400);
  }

  // ─── Receipts ─────────────────────────────────────────────

  async getReceipts(pettyCashId: string) {
    await this.getById(pettyCashId);
    return this.receiptRepo.findByPettyCashId(pettyCashId);
  }

  private async generateTrustReceiptNo(): Promise<string> {
    const prefix = "PCBPO/TR";

    const lastRecord = await prisma.pettyCashReceipt.findFirst({
      where: { trustReceiptNo: { startsWith: prefix } },
      orderBy: { trustReceiptNo: "desc" },
    });

    const seq = lastRecord
      ? parseInt(lastRecord.trustReceiptNo.split("/").pop() || "0", 10) + 1
      : 1;

    return `${prefix}/${seq.toString().padStart(4, "0")}`;
  }

  async addReceipt(payload: {
    pettyCashId: string;
    receiptType: "RECEIPT" | "ACKNOWLEDGEMENT" | "OTHER";
    filePath: string;
    uploadedBy: string;
    remarks?: string;
  }) {
    await this.getById(payload.pettyCashId);

    const trustReceiptNo = await this.generateTrustReceiptNo();

    return this.receiptRepo.create({
      trustReceiptNo,
      pettyCash: { connect: { id: payload.pettyCashId } },
      receiptType: payload.receiptType,
      filePath: payload.filePath,
      uploadedBy: payload.uploadedBy,
      remarks: payload.remarks,
    });
  }

  async deleteReceipt(receiptId: string) {
    const receipt = await this.receiptRepo.findById(receiptId);
    this.ensureExists(receipt, "Receipt not found");
    return this.receiptRepo.delete(receiptId);
  }

  // ─── Ledger ───────────────────────────────────────────────

  async getLedgerEntries(query: any) {
    const { page, limit, skip } = this.getPaginationParams(query);

    const { data, total } = await this.ledgerRepo.findAll(
      {
        transactionType: query.transactionType,
        workOrderId: query.workOrderId,
        pettyCashId: query.pettyCashId,
        fromDate: query.fromDate ? new Date(query.fromDate) : undefined,
        toDate: query.toDate ? new Date(query.toDate) : undefined,
      },
      { skip, limit },
    );

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async addLedgerEntry(payload: {
    transactionType: "CREDIT_TOPUP" | "DEBIT_ISSUE" | "SETTLEMENT" | "ADJUSTMENT";
    workOrderId?: string;
    pettyCashId?: string;
    fxRateId?: string;
    usdAmount?: number | string;
    lkrAmount: number | string;
    debit?: number | string;
    credit?: number | string;
    remarks?: string;
    createdBy: string;
  }) {
    return this.executeInTransaction(async (tx) => {
      const runningBalance = await this.ledgerRepo.getRunningBalance(tx);
      const creditVal = new Prisma.Decimal(payload.credit ?? 0);
      const debitVal = new Prisma.Decimal(payload.debit ?? 0);
      const newBalance = runningBalance.add(creditVal).sub(debitVal);

      return this.ledgerRepo.create(
        {
          transactionType: payload.transactionType,
          workOrderId: payload.workOrderId,
          ...(payload.pettyCashId && {
            pettyCash: { connect: { id: payload.pettyCashId } },
          }),
          fxRateId: payload.fxRateId,
          usdAmount: payload.usdAmount
            ? new Prisma.Decimal(payload.usdAmount)
            : undefined,
          lkrAmount: new Prisma.Decimal(payload.lkrAmount),
          debit: debitVal,
          credit: creditVal,
          runningBalance: newBalance,
          remarks: payload.remarks,
          createdBy: payload.createdBy,
        },
        tx,
      );
    }, "ledger.addEntry");
  }

  async getRunningBalance() {
    return this.ledgerRepo.getRunningBalance();
  }

  async getLedgerSummary() {
    return this.ledgerRepo.getSummary();
  }

  async addAdjustment(payload: {
    pettyCashId: string;
    lkrAmount: number | string;
    remarks?: string;
    createdBy: string;
  }) {
    await this.getById(payload.pettyCashId);

    return this.executeInTransaction(async (tx) => {
      const runningBalance = await this.ledgerRepo.getRunningBalance(tx);
      const creditVal = new Prisma.Decimal(payload.lkrAmount);
      const newBalance = runningBalance.add(creditVal);

      return this.ledgerRepo.create(
        {
          transactionType: "ADJUSTMENT",
          pettyCash: { connect: { id: payload.pettyCashId } },
          lkrAmount: creditVal,
          credit: creditVal,
          runningBalance: newBalance,
          remarks: payload.remarks,
          createdBy: payload.createdBy,
        },
        tx,
      );
    }, "pettyCash.addAdjustment");
  }

  async getReturnedAmount(pettyCashId: string) {
    await this.getById(pettyCashId);
    const { entries, totalReturned } =
      await this.ledgerRepo.getReturnedAmount(pettyCashId);
    return { pettyCashId, totalReturned, entries };
  }

  async getPendingCountByRole(role: string) {
    const approvalRole = PettyCashService.ROLE_TO_APPROVAL[role];
    if (!approvalRole) return 0;
    return this.pettyCashRepo.getPendingCountByRole(approvalRole);
  }

  // ─── Trust Receipt Generation ─────────────────────────────

  async generateAndGetTrustReceipt(pettyCashId: string) {
    const record = await this.getById(pettyCashId) as any;

    // Find the RECEIPT-type receipt record
    const receipts = await this.receiptRepo.findByPettyCashId(pettyCashId);
    const trustReceipt = receipts.find((r: any) => r.receiptType === "RECEIPT") as any;

    // If already generated, return a fresh signed URL
    console.log("Existing trust receipt record:", trustReceipt);
    if (trustReceipt?.filePath) {
      const signedUrl = await this.s3.getSignedDownloadUrl(trustReceipt.filePath);
      return { filePath: trustReceipt.filePath, signedUrl };
    }

    // Ensure all approvals are complete
    const approvals: any[] = record.approvals ?? [];
    const visaApproval = approvals.find((a: any) => a.level === 1);
    const hrApproval = approvals.find((a: any) => a.level === 2);
    const financeApproval = approvals.find((a: any) => a.level === 3);

    if (!visaApproval?.approvedBy || !hrApproval?.approvedBy || !financeApproval?.approvedBy) {
      throw new ErrorHandler("Trust receipt cannot be generated until all approval levels are complete", 400);
    }

    // Fetch approver names
    const [visaUser, hrUser, financeUser] = await Promise.all([
      prisma.user.findUnique({ where: { id: visaApproval.approvedBy }, select: { name: true } }),
      prisma.user.findUnique({ where: { id: hrApproval.approvedBy }, select: { name: true } }),
      prisma.user.findUnique({ where: { id: financeApproval.approvedBy }, select: { name: true } }),
    ]);

    // Fetch signature images from S3
    const userSignService = new UserSignService();
    const [visaSignBuffer, hrSignBuffer, financeSignBuffer] = await Promise.all([
      userSignService.getUserSignBuffer(visaApproval.approvedBy),
      userSignService.getUserSignBuffer(hrApproval.approvedBy),
      userSignService.getUserSignBuffer(financeApproval.approvedBy),
    ]);

    // All three signatures must be present
    if (!visaSignBuffer || !hrSignBuffer || !financeSignBuffer) {
      const missing: string[] = [];
      if (!visaSignBuffer) missing.push(`Visa Team Head (${visaUser?.name ?? visaApproval.approvedBy})`);
      if (!hrSignBuffer) missing.push(`Senior Manager (${hrUser?.name ?? hrApproval.approvedBy})`);
      if (!financeSignBuffer) missing.push(`Finance Head (${financeUser?.name ?? financeApproval.approvedBy})`);
      throw new ErrorHandler(`Signature(s) not uploaded for: ${missing.join(", ")}`, 400);
    }

    // Write buffers to temp files (docxtemplater image module reads from disk)
    const tempFiles: string[] = [];
    const writeTmp = (prefix: string, buf: Buffer): string => {
      const p = path.join(os.tmpdir(), `${prefix}_${randomUUID()}.png`);
      writeFileSync(p, buf);
      tempFiles.push(p);
      return p;
    };

    try {
      const visaSignPath = writeTmp("visa_sign", visaSignBuffer);
      const hrSignPath = writeTmp("hr_sign", hrSignBuffer);
      const financeSignPath = writeTmp("finance_sign", financeSignBuffer);

      // Build template fields
      const rawAmountLkr = Number(record.amountLkr);
      const amountLkr = rawAmountLkr.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      const amountInWords = toWords(Math.floor(rawAmountLkr))
        .replace(/-/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
      console.log("Generating trust receipt with fields:", {
        tr_no: trustReceipt?.trustReceiptNo ?? "",
        issue_date: formatDate(trustReceipt?.createdAt ?? new Date()),
        payee: financeUser?.name ?? "",
        amount_lkr: amountLkr,
        amount_in_word: amountInWords,
        amount_paid_to: visaUser?.name ?? "",
        handed_over_name: financeUser?.name ?? "",
        received_by_name: visaUser?.name ?? "",
        verified_by_name: hrUser?.name ?? "",
        trust_receipt_no: trustReceipt?.trustReceiptNo ?? "",
        petty_cash_ref: record.pettyCashRefNo,
      });

      const fields: Record<string, any> = {
        tr_no: trustReceipt?.trustReceiptNo ?? "",
        issue_date: formatDate(trustReceipt?.createdAt ?? new Date()),
        payee: financeUser?.name ?? "",
        amount_lkr: amountLkr,
        amount_in_word: amountInWords,
        amount_paid_to: visaUser?.name ?? "",
        handed_over_name: financeUser?.name ?? "",
        received_by_name: visaUser?.name ?? "",
        verified_by_name: hrUser?.name ?? "",
        trust_receipt_no: trustReceipt?.trustReceiptNo ?? "",
        petty_cash_ref: record.pettyCashRefNo,
      };

      const signatures: Record<string, string> = {
        handover_sign: financeSignPath,
        received_by_sign: visaSignPath,
        verified_by_sign: hrSignPath,
      };

      // Generate PDF from template
      const templatePath = path.join(__dirname, "../templates/Trust_Receipt.docx");
      const pdfBuffer = await DocumentService.generatePdfWithSignature(templatePath, fields, signatures);

      // Upload to S3: TR/{pettyCashId}/TR-receipt.pdf
      const s3Key = this.s3.generateEntityKey("TR", pettyCashId, DOCUMENT_TYPES.TRUST_RECEIPT, undefined, "pdf");
      await this.s3.uploadFile({ key: s3Key, body: pdfBuffer, contentType: "application/pdf" });

      // Persist filePath on the receipt record
      if (trustReceipt) {
        await prisma.pettyCashReceipt.update({
          where: { id: trustReceipt.id },
          data: { filePath: s3Key },
        });
      } else {
        const trustReceiptNo = await this.generateTrustReceiptNo();
        await this.receiptRepo.create({
          trustReceiptNo,
          pettyCash: { connect: { id: pettyCashId } },
          receiptType: "RECEIPT",
          filePath: s3Key,
          uploadedBy: financeApproval.approvedBy,
        });
      }

      const signedUrl = await this.s3.getSignedDownloadUrl(s3Key);
      return { filePath: s3Key, signedUrl };
    } finally {
      // Always clean up temp signature files
      for (const f of tempFiles) {
        if (existsSync(f)) unlinkSync(f);
      }
    }
  }

  // ─── Batch Candidates with Payment Slips ──────────────────

  async getBatchCandidatesWithPaymentSlips(
    pettyCashId: string,
    includeAll = false,
  ) {
    const record = (await this.getById(pettyCashId)) as any;

    const fxRate = record.fxRate?.rate ? Number(record.fxRate.rate) : null;

    const candidateSelect = (slipType: string) => ({
      select: {
        id: true,
        fullName: true,
        employeeId: true,
        nicOrPassport: true,
        entryType: true,
        documents: {
          where: { documentType: slipType, visaImmigrationId: null },
          select: { id: true, fileName: true, fileKey: true, uploadedAt: true },
        },
        visaImmigration: {
          where: { relationWithCandidate: { not: "SELF" } as const },
          select: {
            id: true,
            relationWithCandidate: true,
            passportFullName: true,
            passportNumber: true,
            passportNationality: true,
            isLeVisaIssued: true,
            documents: {
              where: { documentType: slipType },
              select: {
                id: true,
                fileName: true,
                fileKey: true,
                uploadedAt: true,
              },
            },
          },
        },
      },
    });

    let rawItems: { amount: number; candidate: any }[] = [];

    if (record.workOrderType === "LE" && record.leBatch) {
      rawItems = (await prisma.leBatchItem.findMany({
        where: { batchId: record.leBatch.id, candidate: { isDeleted: false } },
        include: {
          candidate: candidateSelect(DOCUMENT_TYPES.LE_PAYMENT_SLIP),
        },
      })) as any;
    } else if (record.workOrderType === "HCU" && record.hcuBatch) {
      rawItems = (await prisma.hcuBatchItem.findMany({
        where: { batchId: record.hcuBatch.id, candidate: { isDeleted: false } },
        include: {
          candidate: candidateSelect(DOCUMENT_TYPES.HCU_HEALTH_CHECK_RECEIPT),
        },
      })) as any;
    } else if (record.workOrderType === "RV" && record.rvBatch) {
      const rvRaw = await prisma.rvBatchItem.findMany({
        where: { batchId: record.rvBatch.id, employee: { isDeleted: false } },
        include: {
          employee: {
            select: {
              id: true,
              fullName: true,
              employeeId: true,
              nicOrPassport: true,
              entryType: true,
              contractEndDate: true,
              documents: {
                where: { documentType: DOCUMENT_TYPES.RV_PAYMENT_SLIP, visaImmigrationId: null },
                select: { id: true, fileName: true, fileKey: true, uploadedAt: true, contractEndDate: true },
              },
              visaImmigration: {
                where: { relationWithCandidate: { not: "SELF" } as const },
                select: {
                  id: true,
                  relationWithCandidate: true,
                  passportFullName: true,
                  passportNumber: true,
                  passportNationality: true,
                  isLeVisaIssued: true,
                  documents: {
                    where: { documentType: DOCUMENT_TYPES.RV_PAYMENT_SLIP },
                    select: { id: true, fileName: true, fileKey: true, uploadedAt: true, contractEndDate: true },
                  },
                },
              },
            },
          },
          candidate: candidateSelect(DOCUMENT_TYPES.RV_PAYMENT_SLIP),
        },
      });
      // Prefer employee; fall back to candidate.
      // For employees, only keep payment slips whose contractEndDate matches the employee's current contractEndDate.
      rawItems = rvRaw.map((item) => {
        if (item.employee) {
          const emp = item.employee;
          const empDate = emp.contractEndDate
            ? new Date(emp.contractEndDate).toISOString().substring(0, 10)
            : null;
          const matchingDocs = empDate
            ? emp.documents.filter(
              (doc: any) =>
                doc.contractEndDate &&
                new Date(doc.contractEndDate).toISOString().substring(0, 10) === empDate,
            )
            : [];
          const filteredVisa = emp.visaImmigration.map((vi: any) => ({
            ...vi,
            documents: empDate
              ? vi.documents.filter(
                (doc: any) =>
                  doc.contractEndDate &&
                  new Date(doc.contractEndDate).toISOString().substring(0, 10) === empDate,
              )
              : [],
          }));
          return {
            ...item,
            candidate: { ...emp, documents: matchingDocs, visaImmigration: filteredVisa } as any,
          };
        }
        return { ...item, candidate: item.candidate as any };
      }) as any;
    }

    // For LE/HCU without includeAll, exclude items without payment slips from the list.
    // For RV and includeAll cases, show all items but only sum amounts for those with slips.
    const displayItems =
      !includeAll && record.workOrderType !== "RV"
        ? rawItems.filter((item) => item.candidate.documents.length > 0)
        : rawItems;

    // RV DEPENDANT batches pay only for the dependants (each against their own
    // slip); RV EMPLOYEE batches pay only for the employee. LE/HCU pay the
    // candidate amount for the candidate and each dependant.
    const rvBatchType =
      record.workOrderType === "RV" ? record.rvBatch?.batchType : null;
    const isRvDependantBatch = rvBatchType === "DEPENDANT";
    const isRvEmployeeBatch = record.workOrderType === "RV" && !isRvDependantBatch;
    const toLkr = (usd: number) => (fxRate !== null ? usd * fxRate : null);

    const candidates = displayItems.map((item) => {
      const ownSlip = item.candidate.documents?.[0] ?? null;
      const paymentSlip = isRvDependantBatch ? null : ownSlip;
      const amountUsd = paymentSlip !== null ? item.amount : 0;
      const amountLkr = paymentSlip !== null ? toLkr(item.amount) : null;

      const visaImmigration = isRvEmployeeBatch
        ? []
        : (item.candidate.visaImmigration ?? []).map((vi: any) => {
          const depAmountUsd = isRvDependantBatch
            ? vi.documents?.length > 0 ? item.amount : 0
            : amountUsd;
          const depAmountLkr = isRvDependantBatch
            ? vi.documents?.length > 0 ? toLkr(item.amount) : null
            : amountLkr;
          return { ...vi, amountUsd: depAmountUsd, amountLkr: depAmountLkr };
        });

      const totalUsd =
        amountUsd + visaImmigration.reduce((s: number, v: any) => s + v.amountUsd, 0);

      return {
        id: item.candidate.id,
        fullName: item.candidate.fullName,
        employeeId: item.candidate.employeeId ?? null,
        nicOrPassport: item.candidate.nicOrPassport,
        entryType: item.candidate.entryType ?? null,
        amountUsd,
        amountLkr,
        paymentSlip,
        visaImmigration,
        personCount: (isRvDependantBatch ? 0 : 1) + visaImmigration.length,
        totalUsd,
        totalLkr: toLkr(totalUsd),
        pettyCashRemarkType: (item as any).pettyCashRemarkType ?? null,
      };
    });

    const slipCount = isRvDependantBatch
      ? candidates.reduce(
        (sum, c) =>
          sum + c.visaImmigration.filter((v: any) => v.documents?.length > 0).length,
        0,
      )
      : rawItems.filter((item) => item.candidate.documents.length > 0).length;

    // Only rows with an uploaded slip carry an amount, so this is the spent total.
    const totalAmountUsd = candidates.reduce((sum, c) => sum + c.totalUsd, 0);
    const totalAmountLkr = toLkr(totalAmountUsd);

    return {
      candidates,
      count: candidates.length,
      slipCount,
      totalAmountUsd,
      totalAmountLkr,
      fxRate,
    };
  }

  // ─── VP Work Order Landing Endorsement (LE only) ─────────────

  async getLandingEndorsementData(pettyCashId: string) {
    const record = (await this.getById(pettyCashId)) as any;

    if (record.workOrderType !== "LE" || !record.leBatch) {
      throw new ErrorHandler(
        "Landing endorsement data is only for LE work orders. Use HCU API for health checkup.",
        400,
      );
    }

    const batch = record.leBatch;
    const division = batch.division;
    if (!division) {
      throw new ErrorHandler(
        "Petty cash has no linked batch with division.",
        400,
      );
    }

    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const createdByUser =
      batch.createdBy && uuidRegex.test(batch.createdBy)
        ? await prisma.user.findUnique({
          where: { id: batch.createdBy },
          select: { name: true, email: true },
        })
        : null;

    const items: WorkOrderReferenceItemDto[] = [];

    if (batch.batchType === "DEPENDANT") {
      const dependants = await prisma.employeeVisaImmigration.findMany({
        where: {
          employee: { leBatchItems: { some: { batchId: batch.id } }, isDeleted: false },
          relationWithCandidate: { not: "SELF" },
        },
        include: {
          employee: {
            select: { leBatchItems: { where: { batchId: batch.id }, select: { amount: true, glCode: true, pettyCashRemarkType: true } } },
          },
        },
        orderBy: { createdAt: "asc" },
      });

      for (const dep of dependants) {
        const leItem = dep.employee?.leBatchItems?.[0];
        items.push({
          requestNumber: record.pettyCashRefNo ?? "",
          name: dep.passportFullName,
          relationWithCandidate: dep.relationWithCandidate ?? undefined,
          passportNumber: dep.passportNumber,
          amount: leItem?.amount ?? 0,
          glCode: leItem?.glCode ?? "",
          pettyCashRemarkType: leItem?.pettyCashRemarkType ?? null,
        });
      }
    } else if (record.leBatch) {
      const leItems = await prisma.leBatchItem.findMany({
        where: { batchId: record.leBatch.id, candidateId: { not: null }, candidate: { isDeleted: false } },
        include: {
          candidate: {
            select: {
              id: true,
              fullName: true,
              nicOrPassport: true,
              pcecReferenceNumber: true,
            },
          },
        },
      });

      for (const item of leItems) {
        const reqNo = item.candidate!.pcecReferenceNumber ?? record.pettyCashRefNo;
        items.push({
          requestNumber: reqNo ?? "",
          name: item.candidate!.fullName,
          passportNumber: item.candidate!.nicOrPassport ?? "",
          amount: item.amount,
          glCode: item.glCode,
          pettyCashRemarkType: item.pettyCashRemarkType ?? null,
        });
      }
    }

    return {
      refNumber: record.pettyCashRefNo,
      date: new Date().toISOString(),
      workOrderType: "LE" as const,
      contactPerson: createdByUser?.name ?? division.ownerName ?? "",
      email: createdByUser?.email ?? division.email ?? "",
      clientCode: division.productCode ?? "",
      clientDivision: division.productCode ?? "",
      phoneNumber: division.phone ?? undefined,
      currency: "USD",
      bank: undefined,
      description: "Landing Endorsement",
      customerName: division.companyName ?? "",
      customerLocation: division.address ?? division.countryName ?? "",
      items,
    };
  }

  async generateLandingEndorsementExport(pettyCashId: string) {
    const data = await this.getLandingEndorsementData(pettyCashId);

    const excelData: WorkOrderReferenceExcelData = {
      visaApplicationId: pettyCashId,
      ...data,
      fileName: `VP-Work-Order-Landing-Endorsement-${data.refNumber}-${Date.now()}.xlsx`,
    };

    const logoPath = path.join(process.cwd(), "public", "PortCityBpo.png");
    const generator = new WorkOrderReferenceExcelGenerator();
    const buffer = await generator.generateExcelBuffer(excelData, logoPath);

    return {
      buffer,
      fileName: excelData.fileName,
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
  }

  async generateLandingEndorsementPdf(pettyCashId: string) {
    const data = await this.getLandingEndorsementData(pettyCashId);

    const config: WorkOrderReferencePdfConfig = {
      title: "VP Work Order Landing Endorsement",
      leftHeader: [
        { label: "REF NO.", value: data.refNumber },
        { label: "CONTACT PERSON", value: data.contactPerson },
        { label: "EMAIL", value: data.email },
        { label: "PHONE NUMBER", value: data.phoneNumber ?? "" },
        { label: "BANK", value: data.bank ?? "" },
        { label: "CUSTOMER NAME", value: data.customerName },
        { label: "CUSTOMER LOCATION", value: data.customerLocation },
      ],
      rightHeader: [
        {
          label: "DATE",
          value: new Date(data.date).toLocaleDateString(),
        },
        { label: "CLIENT CODE", value: data.clientCode },
        { label: "CLIENT DIVISION", value: data.clientDivision },
        { label: "CURRENCY", value: data.currency },
        { label: "Description", value: data.description },
      ],
      columns: ["S#", "Request Number", "Name", "PP Num", "Amount", "GL Code"],
      rows: data.items.map((item, idx) => [
        String(idx + 1),
        item.requestNumber ?? "",
        item.name,
        item.passportNumber,
        `$${Number(item.amount).toFixed(2)}`,
        item.glCode,
      ]),
    };

    const logoPath = path.join(process.cwd(), "public", "PortCityBpo.png");
    const generator = new WorkOrderReferencePdfGenerator();
    const buffer = await generator.generateBuffer(config, logoPath);

    const fileName = `VP-Work-Order-Landing-Endorsement-${data.refNumber}.pdf`;
    return {
      buffer,
      fileName,
      mimeType: "application/pdf",
    };
  }

  // ─── VP Work Order Health Check up (HCU only) ─────────────────

  async getHcuWorkOrderData(pettyCashId: string) {
    const record = (await this.getById(pettyCashId)) as any;

    if (record.workOrderType !== "HCU" || !record.hcuBatch) {
      throw new ErrorHandler(
        "HCU work order data is only for health checkup batches. Use LE API for landing endorsement.",
        400,
      );
    }

    const batch = record.hcuBatch;
    const division = batch.division;
    if (!division) {
      throw new ErrorHandler(
        "Petty cash has no linked batch with division.",
        400,
      );
    }

    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const createdByUser =
      batch.createdBy && uuidRegex.test(batch.createdBy)
        ? await prisma.user.findUnique({
          where: { id: batch.createdBy },
          select: { name: true, email: true },
        })
        : null;

    const items: WorkOrderReferenceItemDto[] = [];
    const reqNo = record.pettyCashRefNo;

    if (batch.batchType === "DEPENDANT") {
      const dependants = await prisma.employeeVisaImmigration.findMany({
        where: {
          employee: { HcuBatchItem: { some: { batchId: batch.id } }, isDeleted: false },
          relationWithCandidate: { not: "SELF" },
        },
        include: {
          employee: {
            select: {
              HcuBatchItem: {
                where: { batchId: batch.id },
                select: { amount: true, glCode: true, pettyCashRemarkType: true },
                take: 1,
              },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      });

      for (const dep of dependants) {
        items.push({
          requestNumber: reqNo,
          name: dep.passportFullName,
          relationWithCandidate: dep.relationWithCandidate ?? undefined,
          passportNumber: dep.passportNumber,
          amount: dep.employee?.HcuBatchItem[0]?.amount ?? 0,
          glCode: dep.employee?.HcuBatchItem[0]?.glCode ?? "",
          pettyCashRemarkType: dep.employee?.HcuBatchItem[0]?.pettyCashRemarkType ?? null,
        });
      }
    } else {
      const hcuItems = await prisma.hcuBatchItem.findMany({
        where: {
          batchId: record.hcuBatch.id, OR: [
            { candidate: { isDeleted: false } },
            { employee: { isDeleted: false } },
          ],
        },
        include: {
          candidate: {
            select: {
              fullName: true,
              nicOrPassport: true,
            },
          },
          employee: {
            select: {
              fullName: true,
              employeeId: true,
            },
          },
        },
      });

      for (const item of hcuItems) {
        if (item.candidate) {
          items.push({
            requestNumber: reqNo,
            name: item.candidate.fullName,
            passportNumber: item.candidate.nicOrPassport ?? "",
            amount: item.amount,
            glCode: item.glCode,
            pettyCashRemarkType: item.pettyCashRemarkType ?? null,
          });
        } else if (item.employee) {
          items.push({
            requestNumber: reqNo,
            name: item.employee.fullName,
            passportNumber: item.employee.employeeId ?? "",
            amount: item.amount,
            glCode: item.glCode,
            pettyCashRemarkType: item.pettyCashRemarkType ?? null,
          });
        }
      }
    }

    return {
      refNumber: record.pettyCashRefNo,
      date: new Date().toISOString(),
      workOrderType: "HCU" as const,
      contactPerson: createdByUser?.name ?? division.ownerName ?? "",
      email: createdByUser?.email ?? division.email ?? "",
      clientCode: division.productCode ?? "",
      clientDivision: division.productCode ?? "",
      phoneNumber: division.phone ?? undefined,
      currency: "USD",
      bank: undefined,
      description: "Health Checkup",
      customerName: division.companyName ?? "",
      customerLocation: division.address ?? division.countryName ?? "",
      items,
    };
  }

  async generateHcuWorkOrderExport(pettyCashId: string) {
    const data = await this.getHcuWorkOrderData(pettyCashId);

    const logoPath = path.join(process.cwd(), "public", "PortCityBpo.png");
    const generator = new HcuWorkOrderExcelGenerator();
    const buffer = await generator.generateExcelBuffer(
      {
        refNumber: data.refNumber,
        date: data.date,
        contactPerson: data.contactPerson,
        email: data.email,
        clientCode: data.clientCode,
        clientDivision: data.clientDivision,
        phoneNumber: data.phoneNumber,
        currency: data.currency,
        bank: data.bank,
        description: data.description,
        customerName: data.customerName,
        customerLocation: data.customerLocation,
        items: data.items,
      },
      logoPath,
    );

    const fileName = `VP-Work-Order-Health-Checkup-${data.refNumber}-${Date.now()}.xlsx`;

    return {
      buffer,
      fileName,
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
  }

  async generateHcuWorkOrderPdf(pettyCashId: string) {
    const data = await this.getHcuWorkOrderData(pettyCashId);

    const config: WorkOrderReferencePdfConfig = {
      title: "VP Work Order - Health Check up",
      leftHeader: [
        { label: "REF NO.", value: data.refNumber },
        { label: "CONTACT PERSON", value: data.contactPerson },
        { label: "EMAIL", value: data.email },
        { label: "PHONE NUMBER", value: data.phoneNumber ?? "" },
        { label: "BANK", value: data.bank ?? "" },
        { label: "CUSTOMER NAME", value: data.customerName },
        { label: "CUSTOMER LOCATION", value: data.customerLocation },
      ],
      rightHeader: [
        {
          label: "DATE",
          value: new Date(data.date).toLocaleDateString(),
        },
        { label: "CLIENT CODE", value: data.clientCode },
        { label: "CLIENT DIVISION", value: data.clientDivision },
        { label: "CURRENCY", value: data.currency },
        { label: "Description", value: data.description },
      ],
      columns: [
        "S#",
        "Landing Endorsement WO Num",
        "Name",
        "PP Num",
        "Amount",
        "GL Code",
      ],
      rows: data.items.map((item, idx) => [
        String(idx + 1),
        item.requestNumber ?? "",
        item.name,
        item.passportNumber,
        `$${Number(item.amount).toFixed(2)}`,
        item.glCode,
      ]),
    };

    const logoPath = path.join(process.cwd(), "public", "PortCityBpo.png");
    const generator = new WorkOrderReferencePdfGenerator();
    const buffer = await generator.generateBuffer(config, logoPath);

    const fileName = `VP-Work-Order-Health-Checkup-${data.refNumber}.pdf`;
    return {
      buffer,
      fileName,
      mimeType: "application/pdf",
    };
  }

  // ─── VP Work Order Residence Visa (RV only) ──────────────────

  async getRvWorkOrderData(pettyCashId: string) {
    const record = (await this.getById(pettyCashId)) as any;

    if (record.workOrderType !== "RV" || !record.rvBatch) {
      throw new ErrorHandler(
        "RV work order data is only for residence visa batches.",
        400,
      );
    }

    const batch = record.rvBatch;
    const division = batch.division;
    if (!division) {
      throw new ErrorHandler(
        "Petty cash has no linked batch with division.",
        400,
      );
    }

    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const createdByUser =
      batch.createdBy && uuidRegex.test(batch.createdBy)
        ? await prisma.user.findUnique({
          where: { id: batch.createdBy },
          select: { name: true, email: true },
        })
        : null;

    const rvItems = await prisma.rvBatchItem.findMany({
      where: { batchId: record.rvBatch.id, employee: { isDeleted: false } },
      include: {
        employee: {
          select: {
            fullName: true,
            nicOrPassport: true,
            pcecReferenceNumber: true,
            visaImmigration: {
              select: {
                passportFullName: true,
                passportNumber: true,
                relationWithCandidate: true,
              },
            },
            candidate: {
              select: {
                leBatchItems: {
                  orderBy: { createdAt: "desc" },
                  take: 1,
                  include: { batch: { include: { pettyCash: true } } },
                },
                hcuBatchItems: {
                  orderBy: { createdAt: "desc" },
                  take: 1,
                  include: { batch: { include: { pettyCash: true } } },
                },
              },
            },
          },
        },
        candidate: {
          select: {
            id: true,
            fullName: true,
            nicOrPassport: true,
            pcecReferenceNumber: true,
            leBatchItems: {
              orderBy: { createdAt: "desc" },
              take: 1,
              include: { batch: { include: { pettyCash: true } } },
            },
            hcuBatchItems: {
              orderBy: { createdAt: "desc" },
              take: 1,
              include: { batch: { include: { pettyCash: true } } },
            },
          },
        },
      },
    });

    const items: RvWorkOrderItemDto[] = [];
    const isDependantBatch = batch.batchType === "DEPENDANT";

    for (const item of rvItems) {
      if (!item.employee && !item.candidate) { continue; }

      let leRef: string;
      let hcRef: string;
      let passportNum: string;

      if (item.employee) {
        const emp = item.employee as any;
        const selfVi = (emp.visaImmigration ?? []).find((v: any) => v.relationWithCandidate === "SELF");
        passportNum = selfVi?.passportNumber ?? emp.nicOrPassport ?? "";
        leRef =
          emp.candidate?.leBatchItems?.[0]?.batch?.pettyCash?.pettyCashRefNo ??
          emp.candidate?.leBatchItems?.[0]?.batch?.batchNo ??
          emp.pcecReferenceNumber ??
          "";
        hcRef =
          emp.candidate?.hcuBatchItems?.[0]?.batch?.pettyCash?.pettyCashRefNo ??
          emp.candidate?.hcuBatchItems?.[0]?.batch?.batchNo ??
          "";
      } else {
        const cand = item.candidate as any;
        passportNum = cand.nicOrPassport ?? "";
        leRef =
          cand.leBatchItems?.[0]?.batch?.pettyCash?.pettyCashRefNo ??
          cand.leBatchItems?.[0]?.batch?.batchNo ??
          cand.pcecReferenceNumber ??
          "";
        hcRef =
          cand.hcuBatchItems?.[0]?.batch?.pettyCash?.pettyCashRefNo ??
          cand.hcuBatchItems?.[0]?.batch?.batchNo ??
          "";
      }

      // DEPENDANT batches: one work order line per dependant, not the employee.
      if (isDependantBatch) {
        const dependants = ((item.employee as any)?.visaImmigration ?? []).filter(
          (v: any) => v.relationWithCandidate !== "SELF",
        );
        for (const dep of dependants) {
          items.push({
            landingEndorsementWoNum: leRef,
            previousWoHc: hcRef,
            name: dep.passportFullName ?? "",
            passportNumber: dep.passportNumber ?? "",
            amount: item.amount,
            glCode: item.glCode,
            pettyCashRemarkType: item.pettyCashRemarkType ?? null,
          });
        }
        continue;
      }

      items.push({
        landingEndorsementWoNum: leRef,
        previousWoHc: hcRef,
        name: (item.employee ?? item.candidate as any).fullName,
        passportNumber: passportNum,
        amount: item.amount,
        glCode: item.glCode,
        pettyCashRemarkType: item.pettyCashRemarkType ?? null,
      });

    }

    return {
      refNumber: record.pettyCashRefNo,
      date: new Date().toISOString(),
      workOrderType: "RV" as const,
      contactPerson: createdByUser?.name ?? division.ownerName ?? "",
      email: createdByUser?.email ?? division.email ?? "",
      clientCode: division.productCode ?? "",
      clientDivision: division.productCode ?? "",
      phoneNumber: division.phone ?? undefined,
      currency: "USD",
      bank: undefined,
      description: "Residence Visa",
      customerName: division.companyName ?? "",
      customerLocation: division.address ?? division.countryName ?? "",
      items,
    };
  }

  async generateRvWorkOrderExport(pettyCashId: string) {
    const data = await this.getRvWorkOrderData(pettyCashId);

    const logoPath = path.join(process.cwd(), "public", "PortCityBpo.png");
    const generator = new RvWorkOrderExcelGenerator();
    const buffer = await generator.generateExcelBuffer(
      {
        refNumber: data.refNumber,
        date: data.date,
        contactPerson: data.contactPerson,
        email: data.email,
        clientCode: data.clientCode,
        clientDivision: data.clientDivision,
        phoneNumber: data.phoneNumber,
        currency: data.currency,
        bank: data.bank,
        description: data.description,
        customerName: data.customerName,
        customerLocation: data.customerLocation,
        items: data.items,
      },
      logoPath,
    );

    const fileName = `VP-Work-Order-Residence-Visa-${data.refNumber}-${Date.now()}.xlsx`;

    return {
      buffer,
      fileName,
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
  }

  async generateRvWorkOrderPdf(pettyCashId: string) {
    const data = await this.getRvWorkOrderData(pettyCashId);

    const config: WorkOrderReferencePdfConfig = {
      title: "VP Work Order - Residence Visa",
      leftHeader: [
        { label: "REF NO.", value: data.refNumber },
        { label: "CONTACT PERSON", value: data.contactPerson },
        { label: "EMAIL", value: data.email },
        { label: "PHONE NUMBER", value: data.phoneNumber ?? "" },
        { label: "BANK", value: data.bank ?? "" },
        { label: "CUSTOMER NAME", value: data.customerName },
        { label: "CUSTOMER LOCATION", value: data.customerLocation },
      ],
      rightHeader: [
        {
          label: "DATE",
          value: new Date(data.date).toLocaleDateString(),
        },
        { label: "CLIENT CODE", value: data.clientCode },
        { label: "CLIENT DIVISION", value: data.clientDivision },
        { label: "CURRENCY", value: data.currency },
        { label: "Description", value: data.description },
      ],
      columns: [
        "S#",
        "Landing Endorsement WO Num",
        "Previous WO # HC",
        "Name",
        "PP Num",
        "Amount",
        "GL Code",
      ],
      rows: data.items.map((item, idx) => [
        String(idx + 1),
        item.landingEndorsementWoNum ?? "",
        item.previousWoHc ?? "",
        item.name,
        item.passportNumber,
        `$${Number(item.amount).toFixed(2)}`,
        item.glCode,
      ]),
    };

    const logoPath = path.join(process.cwd(), "public", "PortCityBpo.png");
    const generator = new WorkOrderReferencePdfGenerator();
    const buffer = await generator.generateBuffer(config, logoPath);

    const fileName = `VP-Work-Order-Residence-Visa-${data.refNumber}.pdf`;
    return {
      buffer,
      fileName,
      mimeType: "application/pdf",
    };
  }
}
