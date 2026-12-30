import {
  Prisma,
  BillingCategory,
  BillingApprovalFlowType,
  BillingReportStatus,
  BillingVersionApprovalStatus,
} from "../../../../prisma/generated/prisma/client";
import { BaseService } from "../../../core/BaseService";
import { BillingPeriodRepository } from "../repository/billingPeriod.repository";
import { BillingTransactionRepository } from "../repository/billingTransaction.repository";
import { BillingApprovalRepository } from "../repository/billingApproval.repository";
import { BillingApprovalFlowRepository } from "../repository/billingApprovalFlow.repository";
import { BillingReportRepository } from "../repository/billingReport.repository";
import { BillingReportVersionRepository } from "../repository/billingReportVersion.repository";
import type { ApprovalTrackerQuery, BulkDownloadReportsQuery, PendingForMeQuery, MyApprovalsQuery, RevenueReportQuery } from "../validators/billingReport.schema";
import { SubDivisionRvBillingConfigRepository } from "../repository/subDivisionRvBillingConfig.repository";
import { VisaPenaltyRepository } from "../../visa/repository/visaPenalty.repository";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { prisma } from "../../../lib/prisma";
import { BillingAuditService } from "./billing.audit.service";
import { Role } from "../../../config/roles";
import { UserSignService } from "../../user/services/userSign.service";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { UserRepository } from "../../user/repositories/user.repository";
import { PayrollRepository } from "../../payroll/repositories/payroll.repository";
import { RvBillingDateFieldKey, DEFAULT_RV_BILLING_DATE_FIELD } from "../config/rvBillingDateFields.config";
import { scopeBillingCategories } from "../config/billingCategoryScope.config";
import { ensureHRRevenueOwner } from "../utils/hrRevenueOwner.util";
import { getEffectiveApprovalRoles, isAcceptOnlyStep, VERSION_APPROVER_ROLES, VERSIONED_BILLING_CATEGORIES } from "../config/billingApprovalRoles.config";
import { BillingApprovalNotificationService } from "./billingApprovalNotification.service";
import { Logger } from "../../../utils/logger";
import {
  billingMonthOfFixedWindow,
  buildApprovalTracker,
  buildTrackerReportScopes,
  filterApprovalTracker,
  getFixedBillingWindow,
  resolveSubdivisionPayPeriods,
  uniqueDateRanges,
} from "../utils/billingApprovalTracker.util";
import { findBilledRvRecord } from "../utils/rvBilledRecord.util";
import { findBilledLeDate } from "../utils/leBilledDate.util";
import { getRvpRemark, formatReportDate, getVisaDuration, getReportDojDate, toUTCDateOnly } from "../utils/rvpRemark.util";
import {
  addVisaRevenueCounts,
  emptyVisaRevenueCounts,
  hasVisaRevenue,
  isEntryVisaArrival,
  rvValidityYears,
  visaRevenueYearKey,
  type VisaRevenueCounts,
} from "../utils/visaRevenue.util";
import {
  allVersionRows,
  billingEntityKey,
  findMissingRows,
  formatVersionDate,
  hasSameRows,
  hashBillingRow,
  type BillingMissingRow,
  type BillingVersionRow,
} from "../utils/billingReportVersion.util";

const logger = Logger.getInstance();

const CATEGORY_TO_FLOW_TYPE: Record<BillingCategory, BillingApprovalFlowType> = {
  [BillingCategory.LEP]: BillingApprovalFlowType.LEP,
  [BillingCategory.RVP]: BillingApprovalFlowType.RVP,
  [BillingCategory.ONB]: BillingApprovalFlowType.ONB,
  [BillingCategory.HRM]: BillingApprovalFlowType.HRM,
  [BillingCategory.HR_REVENUE]: BillingApprovalFlowType.HR_REVENUE,
  [BillingCategory.VISA_REVENUE]: BillingApprovalFlowType.VISA_REVENUE,
};

export type RevenueReportCategory = typeof BillingCategory.HR_REVENUE | typeof BillingCategory.VISA_REVENUE;

// Billing categories each aggregate revenue report is built from
const REVENUE_REPORT_SOURCE_CATEGORIES: Record<RevenueReportCategory, BillingCategory[]> = {
  [BillingCategory.HR_REVENUE]: [BillingCategory.ONB, BillingCategory.HRM],
  [BillingCategory.VISA_REVENUE]: [BillingCategory.LEP, BillingCategory.RVP],
};

const REVENUE_REPORT_NAMES: Record<RevenueReportCategory, string> = {
  [BillingCategory.HR_REVENUE]: "HR Revenue",
  [BillingCategory.VISA_REVENUE]: "Visa Revenue",
};

const SOURCE_STATUS_LABELS: Record<BillingReportStatus, string> = {
  [BillingReportStatus.DRAFT]: "Draft",
  [BillingReportStatus.SUBMITTED]: "Submitted",
  [BillingReportStatus.IN_PROGRESS]: "In Progress",
  [BillingReportStatus.APPROVED]: "Approved",
  [BillingReportStatus.REJECTED]: "Rejected",
};

// The sub-division a transaction was billed against, which is the one its report is filed under
function billedSubdivisionCode(tx: {
  subdivisionCode: string | null;
  candidate?: { subdivisionCode: string | null } | null;
  employee?: { subdivisionCode: string | null } | null;
}) {
  return tx.subdivisionCode ?? tx.candidate?.subdivisionCode ?? tx.employee?.subdivisionCode ?? "";
}

type RevenueTransaction = Awaited<ReturnType<BillingTransactionRepository["findForRevenueReport"]>>[number];
type VisaRevenueTransaction = Awaited<ReturnType<BillingTransactionRepository["findForVisaRevenueReport"]>>[number];

// One revenue report row per (division, sub-division)
const revenueGroupKey = (tx: Parameters<typeof billedSubdivisionCode>[0] & { divisionCode: string }) =>
  `${tx.divisionCode}||${billedSubdivisionCode(tx)}`;

// Whose salary a transaction counts: the employee record, or the candidate until they have one
function billedPerson(tx: RevenueTransaction) {
  return tx.employee ?? tx.candidate?.employees ?? tx.candidate;
}

const revenueReportKey = (r: { billingPeriodId: string; divisionCode: string; subdivisionCode: string; billingCategory: BillingCategory }) =>
  `${r.billingPeriodId}||${r.divisionCode}||${r.subdivisionCode}||${r.billingCategory}`;

export class BillingService extends BaseService {
  private billingPeriodRepo = new BillingPeriodRepository();
  private billingTransactionRepo = new BillingTransactionRepository();
  private billingApprovalRepo = new BillingApprovalRepository();
  private billingApprovalFlowRepo = new BillingApprovalFlowRepository();
  private billingReportRepo = new BillingReportRepository();
  private billingReportVersionRepo = new BillingReportVersionRepository();
  private rvBillingConfigRepo = new SubDivisionRvBillingConfigRepository();
  private visaPenaltyRepo = new VisaPenaltyRepository();
  private billingAudit = new BillingAuditService();
  private userSignService = new UserSignService();
  private divisionsRepo = new DivisionsRepository();
  private userRepo = new UserRepository();
  private payrollRepo = new PayrollRepository();
  private approvalNotifier = new BillingApprovalNotificationService();

  // ─── Billing Period ────────────────────────────────────────

  async getPeriodById(id: string) {
    const record = await this.billingPeriodRepo.findById(id);
    return this.ensureExists(record, "Billing period not found");
  }

  async listPeriods(query: any) {
    const { page, limit, skip } = this.getPaginationParams(query);

    const { data, total } = await this.billingPeriodRepo.findAll(
      {
        billingMonth: query.billingMonth,
        search: query.search,
        startDate: query.startDate,
        endDate: query.endDate,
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

  async createPeriod(payload: {
    startDate: Date | string;
    endDate: Date | string;
    billingMonth: string;
  }) {
    const duplicate = await prisma.billingPeriod.findFirst({
      where: {
        startDate: new Date(payload.startDate),
        endDate: new Date(payload.endDate),
      },
    });
    if (duplicate) {
      throw new ErrorHandler(
        `A billing period with the same start and end date already exists`,
        409,
      );
    }
    return this.billingPeriodRepo.create({
      startDate: new Date(payload.startDate),
      endDate: new Date(payload.endDate),
      billingMonth: payload.billingMonth,
    });
  }

  async updatePeriod(
    id: string,
    data: { startDate?: Date | string; endDate?: Date | string; billingMonth?: string },
  ) {
    await this.getPeriodById(id);
    const updateData: Prisma.BillingPeriodUpdateInput = {
      ...data,
      ...(data.startDate && { startDate: new Date(data.startDate) }),
      ...(data.endDate && { endDate: new Date(data.endDate) }),
    };
    return this.billingPeriodRepo.update(id, updateData);
  }

  async deletePeriod(id: string) {
    await this.getPeriodById(id);
    return this.billingPeriodRepo.delete(id);
  }

  // ─── Billing Transactions ──────────────────────────────────

  async getTransactionById(id: string) {
    const record = await this.billingTransactionRepo.findById(id);
    return this.ensureExists(record, "Billing transaction not found");
  }

  async getSubdivisionsForDivision(divisionCode: string): Promise<{ lobCode: string; lobName: string }[]> {
    const subdivisions = await this.divisionsRepo.getSubDivisionsByDivisionProductCode(divisionCode);
    return subdivisions.map(({ lobCode, lobName }) => ({ lobCode, lobName }));
  }

  // A transaction with a non-empty dependentVisaImmigrationId represents a single
  // dependent's own charge — find that visa record in the already-included
  // candidate/employee.visaImmigration array and hand back the same shape the
  // frontend's RVP/LEP report builders already expect for a visa entry, so no
  // separate dependent-row mapping logic is needed on the client.
  private resolveDependent(tx: any): {
    passportFullName: string;
    passportNumber: string;
    landingEndorsementIssuedDate: Date | null;
    landingEndorsementReissuedDate: Date | null;
    residenceVisaApplicationType: string | null;
    residenceVisaValidityPeriod: string | null;
  } | null {
    if (!tx.dependentVisaImmigrationId) return null;
    const visas: any[] = tx.candidate?.visaImmigration ?? tx.employee?.visaImmigration ?? [];
    const visa = visas.find((v) => v.id === tx.dependentVisaImmigrationId);
    if (!visa) return null;
    return {
      passportFullName: visa.passportFullName ?? "",
      passportNumber: visa.passportNumber ?? "",
      landingEndorsementIssuedDate: visa.landingEndorsementIssuedDate ?? null,
      landingEndorsementReissuedDate: visa.landingEndorsementReissuedDate ?? null,
      residenceVisaApplicationType: visa.residenceVisaApplicationType ?? null,
      residenceVisaValidityPeriod: visa.residenceVisaValidityPeriod ?? null,
    };
  }

  // Adds `dependent` (see resolveDependent) and, for RVP rows, `billedRv` — the RV record
  // (current visa or renewal-history row) the charge was raised for, resolved with the same
  // rule and subdivision date-field config the billing engine used, so the report's
  // Remark / Visa Duration describe the RV that was actually billed.
  private async enrichTransactions(txs: any[]): Promise<any[]> {
    const rvpTxs = txs.filter((tx) => tx.billingCategory === BillingCategory.RVP && tx.billingPeriod);
    const rvDateFieldOf = await this.findRvDateFields(rvpTxs);

    const rvpVisaOf = (tx: any): any => {
      const visas: any[] = tx.employee?.visaImmigration ?? tx.candidate?.visaImmigration ?? [];
      return tx.dependentVisaImmigrationId
        ? visas.find((v) => v.id === tx.dependentVisaImmigrationId)
        : visas.find((v) => v.relationWithCandidate === "SELF") ?? visas[0];
    };
    const penaltiesByVisa = await this.findChargedPenaltiesByVisa(rvpTxs.map((tx) => ({ tx, visa: rvpVisaOf(tx) })));

    return txs.map((tx) => {
      let billedRv = null;
      let penalties: { penaltyType: string; penaltyAmount: number }[] = [];
      if (tx.billingCategory === BillingCategory.RVP && tx.billingPeriod) {
        const visa = rvpVisaOf(tx);
        billedRv = findBilledRvRecord(visa, tx.billingPeriod.startDate, tx.billingPeriod.endDate, rvDateFieldOf(tx));

        // Only penalties charged within this transaction's billing period show in its remark
        const start = toUTCDateOnly(tx.billingPeriod.startDate);
        const end = toUTCDateOnly(tx.billingPeriod.endDate);
        penalties = (penaltiesByVisa.get(visa?.id) ?? [])
          .filter((p) => p.billedAt && toUTCDateOnly(p.billedAt) >= start && toUTCDateOnly(p.billedAt) <= end)
          .map((p) => ({ penaltyType: p.penaltyType, penaltyAmount: p.penaltyAmount }));
      }
      // LEP: the LE date that was charged (current or re-endorsement history), not just the latest
      const billedLeDate =
        tx.billingCategory === BillingCategory.LEP && tx.billingPeriod
          ? findBilledLeDate(rvpVisaOf(tx), tx.billingPeriod.startDate, tx.billingPeriod.endDate)
          : null;
      return { ...tx, dependent: this.resolveDependent(tx), billedRv, penalties, billedLeDate };
    });
  }

  // The RV date field (issue or payment date) each RVP row was billed on: its sub-division's
  // config as of its billing period's end date, the same config the billing engine used.
  // One config lookup per billing period.
  private async findRvDateFields(
    rvpTxs: { billingPeriodId: string; billingPeriod: { endDate: Date } }[],
  ): Promise<(tx: any) => RvBillingDateFieldKey> {
    const codesByPeriod = new Map<string, { endDate: Date; codes: Set<string> }>();
    for (const tx of rvpTxs) {
      const entry = codesByPeriod.get(tx.billingPeriodId) ?? { endDate: tx.billingPeriod.endDate, codes: new Set<string>() };
      entry.codes.add(billedSubdivisionCode(tx as any));
      codesByPeriod.set(tx.billingPeriodId, entry);
    }
    const dateFieldMaps = new Map<string, Map<string, RvBillingDateFieldKey>>();
    await Promise.all(
      [...codesByPeriod].map(async ([periodId, { endDate, codes }]) => {
        dateFieldMaps.set(periodId, await this.rvBillingConfigRepo.findEffectiveForPeriod([...codes], endDate));
      }),
    );
    return (tx) => dateFieldMaps.get(tx.billingPeriodId)?.get(billedSubdivisionCode(tx)) ?? DEFAULT_RV_BILLING_DATE_FIELD;
  }

  // CHARGED penalties of the RVP rows' visa holders, billed anywhere within the rows' periods
  // (filtered per row's own period by the caller).
  private async findChargedPenaltiesByVisa(rows: { tx: any; visa: any }[]) {
    const byVisa = new Map<string, Awaited<ReturnType<VisaPenaltyRepository["findChargedPenaltiesForVisas"]>>>();
    const visaIds = [...new Set(rows.map((r) => r.visa?.id).filter(Boolean))] as string[];
    if (visaIds.length === 0) return byVisa;

    const starts = rows.map((r) => new Date(r.tx.billingPeriod.startDate).getTime());
    const ends = rows.map((r) => new Date(r.tx.billingPeriod.endDate).getTime());
    const from = new Date(Math.min(...starts));
    // billedAt carries a time of day, so cover the whole last day
    const to = new Date(Math.max(...ends) + 24 * 60 * 60 * 1000);

    const penalties = await this.visaPenaltyRepo.findChargedPenaltiesForVisas(visaIds, from, to);
    for (const p of penalties) {
      byVisa.set(p.visaImmigrationId, [...(byVisa.get(p.visaImmigrationId) ?? []), p]);
    }
    return byVisa;
  }

  // Builds one report row per employee/dependent transaction for the REPORT_SNAPSHOT
  // audit entry — mirrors client/src/utils/rvpExportRows.ts so the saved snapshot matches
  // what the live report page renders. NIC/passport are intentionally omitted; the UI
  // resolves them on demand via GET /billing/transactions/:id using `transactionId`.
  private buildEmployeeSnapshotRow(tx: any, no: number, periodStart: Date, periodEnd: Date, category: string) {
    const entity = tx.candidate ?? tx.employee;
    const selfVisa =
      entity?.visaImmigration?.find((v: any) => v.relationWithCandidate === "SELF") ??
      entity?.visaImmigration?.[0];
    const leDate = tx.billedLeDate ?? selfVisa?.landingEndorsementReissuedDate ?? selfVisa?.landingEndorsementIssuedDate;
    return {
      transactionId: tx.id,
      no,
      epf: entity?.employeeNo ?? "",
      name: entity?.fullName ?? "",
      doj: formatReportDate(getReportDojDate(category, entity, selfVisa)),
      leIssuedDate: leDate ? formatReportDate(leDate) : "",
      expatOrLocal: entity?.isExpat ? "Expat" : "Local",
      remark: getRvpRemark(selfVisa, periodStart, periodEnd, tx.billedRv, tx.penalties),
      visaDuration: getVisaDuration(tx.billedRv, selfVisa, tx.penalties),
    };
  }

  private buildDependentSnapshotRow(tx: any, no: number, periodStart: Date, periodEnd: Date) {
    const visa = tx.dependent;
    const leDate = tx.billedLeDate ?? visa?.landingEndorsementReissuedDate ?? visa?.landingEndorsementIssuedDate;
    return {
      transactionId: tx.id,
      no,
      epf: "Dependent",
      name: visa?.passportFullName ?? "",
      doj: "Dependent",
      leIssuedDate: leDate ? formatReportDate(leDate) : "",
      remark: getRvpRemark(visa ?? undefined, periodStart, periodEnd, tx.billedRv, tx.penalties),
      visaDuration: getVisaDuration(tx.billedRv, visa, tx.penalties),
    };
  }

  async listTransactions(query: any, userRole?: string) {
    const scopedCategories = scopeBillingCategories(userRole, query.billingCategory);
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Number(query.limit) || 20, 500);
    const skip = (page - 1) * limit;

    const isExpat =
      query.isExpat === "true" ? true :
        query.isExpat === "false" ? false :
          undefined;

    const isDependent =
      query.isDependent === "true" ? true :
        query.isDependent === "false" ? false :
          undefined;

    const baseFilters = {
      candidateId: query.candidateId,
      billingPeriodId: query.billingPeriodId,
      billingCategory: scopedCategories ?? (query.billingCategory as BillingCategory | undefined),
      divisionCode: query.divisionCode,
      subdivisionCode: query.subdivisionCode,
      isExpat,
      isDependent,
    };

    const [{ data, total }, { total: localCount }, { total: expatCount }] = await Promise.all([
      this.billingTransactionRepo.findAll(baseFilters, { skip, limit }),
      this.billingTransactionRepo.findAll({ ...baseFilters, isExpat: false }, undefined),
      this.billingTransactionRepo.findAll({ ...baseFilters, isExpat: true }, undefined),
    ]);

    return {
      data: await this.enrichTransactions(data),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        localCount,
        expatCount,
      },
    };
  }

  async getTransactionsByPeriod(billingPeriodId: string, query: any) {
    await this.getPeriodById(billingPeriodId);
    return this.listTransactions({ ...query, billingPeriodId });
  }

  async createTransaction(payload: {
    candidateId: string;
    billingPeriodId: string;
    billingCategory: BillingCategory;
    amount: number | string;
    divisionCode: string;
  }) {
    await this.getPeriodById(payload.billingPeriodId);

    const tx = await this.billingTransactionRepo.create({
      billingCategory: payload.billingCategory,
      amount: new Prisma.Decimal(payload.amount),
      divisionCode: payload.divisionCode,
      candidate: { connect: { id: payload.candidateId } },
      billingPeriod: { connect: { id: payload.billingPeriodId } },
    });

    const entityEmail = (tx as any).candidate?.email ?? (tx as any).employee?.email ?? null;
    this.billingAudit.transactionCreated({ ...tx, entityEmail });
    return tx;
  }

  async updateTransaction(
    id: string,
    data: Prisma.BillingTransactionUpdateInput,
  ) {
    const before = await this.getTransactionById(id);
    const after = await this.billingTransactionRepo.update(id, data);
    const entityEmail = (after as any).candidate?.email ?? (after as any).employee?.email ?? null;
    this.billingAudit.transactionUpdated(before, { ...after, entityEmail });
    return after;
  }

  async deleteTransaction(id: string) {
    const before = await this.getTransactionById(id);
    const result = await this.billingTransactionRepo.delete(id);
    const entityEmail = (before as any).candidate?.email ?? (before as any).employee?.email ?? null;
    this.billingAudit.transactionDeleted({ ...before, entityEmail });
    return result;
  }

  // ─── Billing Reports ───────────────────────────────────────

  async getApprovalTracker(query: ApprovalTrackerQuery) {
    const { billingMonth, billingCategory, divisionCode, signOffState, finalStatus } = query;
    const { page, limit, skip } = this.getPaginationParams(query);
    const [divisions, reports] = await Promise.all([
      this.divisionsRepo.getDivisionsWithSubdivisions({ activeSubdivisionsOnly: true }),
      this.findTrackerReports(billingMonth),
    ]);

    // Status and sign-off are rolled up across a division's reports, so filtering happens on the
    // built rows rather than in the query; only the requested page is sent to the client.
    const rows = buildApprovalTracker(divisions, reports);
    const filtered = filterApprovalTracker(rows, { billingCategory, divisionCode, signOffState, finalStatus });

    return {
      data: filtered.slice(skip, skip + limit),
      divisionCodes: rows.map((row) => row.divisionCode),
      pagination: { page, limit, total: filtered.length, totalPages: Math.ceil(filtered.length / limit) },
    };
  }

  // Everything the client needs to render a page of the month's reports, so a bulk download costs
  // one request per page rather than several per report (the gateway rate-limits per client).
  async getBulkDownloadReports(query: BulkDownloadReportsQuery, userRole?: string) {
    const { page, limit, skip } = this.getPaginationParams(query);
    const [divisions, reports] = await Promise.all([
      this.divisionsRepo.getDivisionsWithSubdivisions(),
      this.findTrackerReports(query.billingMonth),
    ]);

    const sorted = [...reports].sort(
      (a, b) =>
        a.divisionCode.localeCompare(b.divisionCode) ||
        a.subdivisionCode.localeCompare(b.subdivisionCode) ||
        a.billingCategory.localeCompare(b.billingCategory),
    );
    const divisionByCode = new Map(divisions.map((d) => [d.productCode, d]));

    // One report at a time: each can run several queries, and a page shouldn't drain the connection pool.
    const data = [];
    for (const report of sorted.slice(skip, skip + limit)) {
      const division = divisionByCode.get(report.divisionCode);
      const saved = await this.billingReportVersionRepo.find(report.id, report.currentVersion);
      const hasDependents = report.billingCategory === BillingCategory.LEP || report.billingCategory === BillingCategory.RVP;
      data.push({
        id: report.id,
        divisionCode: report.divisionCode,
        subdivisionCode: report.subdivisionCode,
        billingCategory: report.billingCategory,
        status: report.status,
        billingPeriod: report.billingPeriod,
        companyName: division?.companyName ?? null,
        subdivisionName: division?.subDivisions.find((s) => s.lobCode === report.subdivisionCode)?.lobName ?? null,
        approvals: await this.billingApprovalRepo.findByReportId(report.id),
        savedVersion: saved ? await this.toVersionDetail(saved) : null,
        // Reports from before versioning have nothing saved, so they export their live transactions.
        transactions: saved ? [] : await this.listAllReportTransactions(report, false, userRole),
        dependentTransactions: saved || !hasDependents ? [] : await this.listAllReportTransactions(report, true, userRole),
      });
    }

    return {
      data,
      pagination: { page, limit, total: sorted.length, totalPages: Math.ceil(sorted.length / limit) },
    };
  }

  private async listAllReportTransactions(
    report: { billingPeriodId: string; divisionCode: string; subdivisionCode: string; billingCategory: BillingCategory },
    isDependent: boolean,
    userRole?: string,
  ) {
    const rows = [];
    let totalPages = 1;
    for (let page = 1; page <= totalPages; page++) {
      const result = await this.listTransactions(
        {
          billingPeriodId: report.billingPeriodId,
          billingCategory: report.billingCategory,
          divisionCode: report.divisionCode,
          subdivisionCode: report.subdivisionCode || undefined,
          isDependent: String(isDependent),
          page,
          limit: 500,
        },
        userRole,
      );
      rows.push(...result.data);
      totalPages = result.pagination.totalPages;
    }
    return rows;
  }

  private async findTrackerReports(billingMonth: string) {
    const [year, month] = billingMonth.split("-").map(Number);
    const [cycles, schedules] = await Promise.all([
      this.payrollRepo.findCyclePayPeriodsForMonth(month, year),
      this.payrollRepo.findSubdivisionsWithSchedule(),
    ]);
    const fixedWindow = getFixedBillingWindow(month, year);
    const payPeriods = resolveSubdivisionPayPeriods(month, year, cycles, schedules);
    const periods = await this.billingPeriodRepo.findByDateRanges(uniqueDateRanges([fixedWindow, ...payPeriods.values()]));
    return this.billingReportRepo.findForApprovalTracker(buildTrackerReportScopes(fixedWindow, payPeriods, periods));
  }

  async listReports(query: any, userRole?: string) {
    const { page, limit, skip } = this.getPaginationParams(query);
    const scopedCategories = scopeBillingCategories(userRole, query.billingCategory);

    const where: Prisma.BillingReportWhereInput = {};
    if (query.billingPeriodId) where.billingPeriodId = query.billingPeriodId;
    if (query.divisionCode) where.divisionCode = query.divisionCode;
    if (query.subdivisionCode !== undefined) (where as any).subdivisionCode = query.subdivisionCode;
    if (query.status) where.status = query.status as BillingReportStatus;
    if (scopedCategories) {
      where.billingCategory = { in: scopedCategories };
    } else if (query.billingCategory) {
      const cats = (query.billingCategory as string).split(",").map((c) => c.trim()).filter(Boolean);
      where.billingCategory = cats.length === 1 ? (cats[0] as BillingCategory) : { in: cats as BillingCategory[] };
    }

    const [data, total] = await Promise.all([
      prisma.billingReport.findMany({
        where,
        include: {
          billingPeriod: { select: { billingMonth: true, startDate: true, endDate: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.billingReport.count({ where }),
    ]);

    // Count distinct employees from transactions for the filtered period
    let distinctEmployeeCount = 0;
    if (query.billingPeriodId) {
      const txWhere: Prisma.BillingTransactionWhereInput = { billingPeriodId: query.billingPeriodId };
      if (query.divisionCode) txWhere.divisionCode = query.divisionCode;
      if (query.billingCategory) {
        const txCats = (query.billingCategory as string).split(",").map((c) => c.trim()).filter(Boolean);
        txWhere.billingCategory = txCats.length === 1 ? (txCats[0] as BillingCategory) : { in: txCats as BillingCategory[] };
      }
      const [distinctCandidates, distinctEmployees] = await Promise.all([
        prisma.billingTransaction.findMany({
          where: { ...txWhere, candidateId: { not: null } },
          select: { candidateId: true },
          distinct: ["candidateId"],
        }),
        prisma.billingTransaction.findMany({
          where: { ...txWhere, employeeId: { not: null } },
          select: { employeeId: true },
          distinct: ["employeeId"],
        }),
      ]);
      distinctEmployeeCount = distinctCandidates.length + distinctEmployees.length;
    }

    return {
      data,
      distinctEmployeeCount,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async generateReports(billingPeriodId: string, userId?: string) {
    const period = await this.getPeriodById(billingPeriodId);

    // Fetch all transactions with candidate/employee subdivision codes.
    // Most transactions don't snapshot their own subdivisionCode, so we fall back to
    // the live Candidate/Employee value; we group in application code either way
    // instead of using prisma groupBy.
    const transactions = await prisma.billingTransaction.findMany({
      where: {
        billingPeriodId,
        OR: [
          { candidate: { isDeleted: false } },
          { employee: { isDeleted: false } },
        ],
      },
      select: {
        divisionCode: true,
        billingCategory: true,
        amount: true,
        dependentVisaImmigrationId: true,
        subdivisionCode: true,
        candidate: { select: { subdivisionCode: true } },
        employee: { select: { subdivisionCode: true } },
      },
    });

    if (transactions.length === 0) {
      return { created: 0, skipped: 0, message: "No transactions found for this period" };
    }

    type GroupKey = string;
    const groups = new Map<GroupKey, {
      divisionCode: string;
      subdivisionCode: string;
      billingCategory: BillingCategory;
      totalAmount: Prisma.Decimal;
      count: number;
    }>();

    for (const tx of transactions) {
      const subdivisionCode = billedSubdivisionCode(tx);
      const key = `${tx.divisionCode}||${subdivisionCode}||${tx.billingCategory}`;
      const existing = groups.get(key);
      // employeeCount reflects real people billed, not billing rows — a dependent's own
      // row shouldn't inflate the headcount shown on the report.
      const isEmployeeRow = !tx.dependentVisaImmigrationId;
      if (existing) {
        existing.totalAmount = existing.totalAmount.add(tx.amount);
        if (isEmployeeRow) existing.count++;
      } else {
        groups.set(key, {
          divisionCode: tx.divisionCode,
          subdivisionCode,
          billingCategory: tx.billingCategory as BillingCategory,
          totalAmount: new Prisma.Decimal(tx.amount),
          count: isEmployeeRow ? 1 : 0,
        });
      }
    }

    const now = new Date();
    let created = 0;
    let skipped = 0;
    const reportItems: Array<{ divisionCode: string; subdivisionCodes: string[]; billingCategory: string; status: "created" | "updated"; totalAmount: number; employeeCount: number }> = [];

    // Create-only: an existing report changes only through its own Regenerate (regenerateReport)
    for (const group of groups.values()) {
      const existingReport = await this.billingReportRepo.findByKey({
        billingPeriodId,
        divisionCode: group.divisionCode,
        subdivisionCode: group.subdivisionCode,
        billingCategory: group.billingCategory,
      });
      if (existingReport) {
        skipped++;
        continue;
      }

      const reportRow = await this.billingReportRepo.create({
        billingPeriodId,
        divisionCode: group.divisionCode,
        subdivisionCode: group.subdivisionCode,
        billingCategory: group.billingCategory,
        status: BillingReportStatus.SUBMITTED,
        totalAmount: group.totalAmount,
        employeeCount: group.count,
        submittedAt: now,
        submittedBy: "SYSTEM",
      });

      created++;
      reportItems.push({
        divisionCode: group.divisionCode,
        subdivisionCodes: [group.subdivisionCode],
        billingCategory: group.billingCategory,
        status: "created",
        totalAmount: Number(group.totalAmount),
        employeeCount: group.count,
      });

      const content = await this.buildReportContent(reportRow, period);
      await this.billingReportVersionRepo.create({
        reportId: reportRow.id,
        version: 1,
        employeeRows: content.employeeRows as unknown as Prisma.InputJsonValue,
        dependentRows: content.dependentRows as unknown as Prisma.InputJsonValue,
        totalAmount: content.totalAmount,
        employeeCount: content.employeeCount,
        createdById: userId,
      });
      await this.saveReportSnapshot(reportRow, period, content);
    }

    this.billingAudit.reportsGenerated({ billingPeriodId, created, updated: 0, reports: reportItems, skippedLocked: 0 });

    return { created, updated: 0, skipped };
  }

  // ─── Billing Report Versions ───────────────────────────────────────────────

  // The report's current rows and totals, built from its live billing transactions
  private async buildReportContent(
    report: { billingPeriodId: string; divisionCode: string; subdivisionCode: string; billingCategory: BillingCategory },
    period: { startDate: Date; endDate: Date },
  ) {
    const filters = {
      billingPeriodId: report.billingPeriodId,
      divisionCode: report.divisionCode,
      subdivisionCode: report.subdivisionCode,
      billingCategory: report.billingCategory,
    };
    const [employeeTxs, dependentTxs] = await Promise.all([
      this.billingTransactionRepo.findAll({ ...filters, isDependent: false }),
      this.billingTransactionRepo.findAll({ ...filters, isDependent: true }),
    ]);
    // The repository skips the subdivision filter for "", so match the grouping in generateReports() here
    const inThisReport = (tx: any) =>
      (tx.subdivisionCode ?? tx.candidate?.subdivisionCode ?? tx.employee?.subdivisionCode ?? "") === report.subdivisionCode;
    const [employeeTransactions, dependentTransactions] = await Promise.all([
      this.enrichTransactions(employeeTxs.data.filter(inThisReport)),
      this.enrichTransactions(dependentTxs.data.filter(inThisReport)),
    ]);

    const category = report.billingCategory;
    const toVersionRow = (
      tx: any,
      snapshot: { transactionId: string; [field: string]: unknown },
      values: { nicOrPassport: string; doj: string; leDate: Date | string | null | undefined },
    ): BillingVersionRow => {
      const { transactionId: _transactionId, ...display } = snapshot;
      const row = {
        ...display,
        doj: values.doj,
        leIssuedDate: formatVersionDate(values.leDate, category),
        entityKey: billingEntityKey(tx),
        candidateId: tx.candidateId ?? null,
        employeeId: tx.employeeId ?? null,
        dependentVisaImmigrationId: tx.dependentVisaImmigrationId ?? "",
      } as Omit<BillingVersionRow, "rowHash">;
      return { ...row, rowHash: hashBillingRow({ ...row, nicOrPassport: values.nicOrPassport }, category) };
    };

    const snapshotEmployeeRows = employeeTransactions.map((tx: any, idx: number) =>
      this.buildEmployeeSnapshotRow(tx, idx + 1, period.startDate, period.endDate, category),
    );
    const snapshotDependentRows = dependentTransactions.map((tx: any, idx: number) =>
      this.buildDependentSnapshotRow(tx, idx + 1, period.startDate, period.endDate),
    );

    const employeeRows = employeeTransactions.map((tx: any, idx: number) => {
      const entity = tx.candidate ?? tx.employee;
      const selfVisa =
        entity?.visaImmigration?.find((v: any) => v.relationWithCandidate === "SELF") ?? entity?.visaImmigration?.[0];
      return toVersionRow(tx, snapshotEmployeeRows[idx], {
        nicOrPassport: entity?.nicOrPassport ?? "",
        doj: formatVersionDate(getReportDojDate(category, entity, selfVisa), category),
        leDate: tx.billedLeDate ?? selfVisa?.landingEndorsementReissuedDate ?? selfVisa?.landingEndorsementIssuedDate,
      });
    });
    const dependentRows = dependentTransactions.map((tx: any, idx: number) =>
      toVersionRow(tx, snapshotDependentRows[idx], {
        nicOrPassport: tx.dependent?.passportNumber ?? "",
        doj: "Dependent",
        leDate: tx.billedLeDate ?? tx.dependent?.landingEndorsementReissuedDate ?? tx.dependent?.landingEndorsementIssuedDate,
      }),
    );

    const totalAmount = [...employeeTransactions, ...dependentTransactions].reduce(
      (sum: Prisma.Decimal, tx: any) => sum.add(tx.amount),
      new Prisma.Decimal(0),
    );
    return {
      employeeRows,
      dependentRows,
      snapshotEmployeeRows,
      snapshotDependentRows,
      totalAmount,
      employeeCount: employeeRows.length,
    };
  }

  // Saves the full report content to the billing audit log, so it can be reopened later exactly as it looked here
  private async saveReportSnapshot(
    report: { id: string; billingPeriodId: string; divisionCode: string; subdivisionCode: string; billingCategory: BillingCategory },
    period: { billingMonth: string; startDate: Date; endDate: Date },
    content: Awaited<ReturnType<BillingService["buildReportContent"]>>,
  ) {
    const division = await this.divisionsRepo.getDivisionByCode(report.divisionCode);
    this.billingAudit.reportSnapshotGenerated({
      billingReportId: report.id,
      billingPeriodId: report.billingPeriodId,
      divisionCode: report.divisionCode,
      subdivisionCode: report.subdivisionCode,
      billingCategory: report.billingCategory,
      clientInfo: { companyName: division?.companyName ?? report.divisionCode, productCode: report.divisionCode },
      period: { billingMonth: period.billingMonth, startDate: period.startDate, endDate: period.endDate },
      totalAmount: Number(content.totalAmount),
      employeeRows: content.snapshotEmployeeRows,
      dependentRows: content.snapshotDependentRows,
    });
  }

  // Reports from before versioning have no saved rows yet — capture them as V1 the first
  // time they are acted on, so the next regenerate has something to compare against.
  private async ensureBaselineVersion(report: any, userId: string) {
    if (!VERSIONED_BILLING_CATEGORIES.includes(report.billingCategory)) return;
    const existing = await this.billingReportVersionRepo.find(report.id, report.currentVersion);
    if (existing) return existing;
    const period = await this.getPeriodById(report.billingPeriodId);
    const content = await this.buildReportContent(report, period);
    return this.billingReportVersionRepo.create({
      reportId: report.id,
      version: report.currentVersion,
      employeeRows: content.employeeRows as unknown as Prisma.InputJsonValue,
      dependentRows: content.dependentRows as unknown as Prisma.InputJsonValue,
      totalAmount: content.totalAmount,
      employeeCount: content.employeeCount,
      createdById: userId,
    });
  }

  private async findVersionedReport(reportId: string) {
    const report = await this.billingReportRepo.findById(reportId);
    if (!report) throw new ErrorHandler("Billing report not found", 404);
    if (!VERSIONED_BILLING_CATEGORIES.includes(report.billingCategory)) {
      throw new ErrorHandler("This report does not use versions", 400);
    }
    return report;
  }

  private async getFirstStep(report: { billingCategory: BillingCategory }) {
    const steps = await this.billingApprovalFlowRepo.findAll(CATEGORY_TO_FLOW_TYPE[report.billingCategory]);
    if (steps.length === 0) throw new ErrorHandler(`No approval flow configured for ${report.billingCategory} reports. Ask the super admin to set it up.`, 400);
    return steps[0] as any;
  }

  private ensureFirstStepUser(firstStep: { allowedRoles: string[]; flowType: string }, userRole: string) {
    const isAllowed =
      getEffectiveApprovalRoles(userRole, firstStep.flowType).some((r) => firstStep.allowedRoles.includes(r)) || userRole === Role.SUPER_ADMIN;
    if (!isAllowed) throw new ErrorHandler(`Only ${firstStep.allowedRoles.join(" or ")} can do this`, 403);
  }

  /**
   * Rebuilds one report while it is with the first step. Before any rejection this only
   * refreshes V1. After a rejection the first change creates the next version; later changes
   * overwrite it until the higher authority has approved it, when a change creates another.
   */
  async regenerateReport(reportId: string, userId: string, userRole: string) {
    const report = await this.findVersionedReport(reportId);
    const firstStep = await this.getFirstStep(report);
    this.ensureFirstStepUser(firstStep, userRole);

    if (report.status === BillingReportStatus.APPROVED) {
      throw new ErrorHandler("An approved report is locked and cannot be regenerated", 400);
    }
    if (report.status !== BillingReportStatus.SUBMITTED && report.status !== BillingReportStatus.REJECTED) {
      throw new ErrorHandler("This report is in approval and cannot be regenerated", 400);
    }
    if (report.versionApprovalStatus === BillingVersionApprovalStatus.PENDING) {
      throw new ErrorHandler("This report is waiting for higher approval and cannot be regenerated", 400);
    }

    const current = await this.ensureBaselineVersion(report, userId);
    const period = await this.getPeriodById(report.billingPeriodId);
    const content = await this.buildReportContent(report, period);
    const newRows = [...content.employeeRows, ...content.dependentRows];
    const rowData = {
      employeeRows: content.employeeRows as unknown as Prisma.InputJsonValue,
      dependentRows: content.dependentRows as unknown as Prisma.InputJsonValue,
      totalAmount: content.totalAmount,
      employeeCount: content.employeeCount,
    };
    const reportTotals = { totalAmount: content.totalAmount, employeeCount: content.employeeCount };

    if (hasSameRows(allVersionRows(current!), newRows)) {
      return { outcome: "UNCHANGED" as const, report };
    }

    // Not rejected yet: numbering only starts after a rejection
    if (report.status === BillingReportStatus.SUBMITTED) {
      const updated = await this.executeInTransaction(async (tx) => {
        await this.billingReportVersionRepo.update(reportId, report.currentVersion, rowData, tx);
        return this.billingReportRepo.update(reportId, reportTotals, tx);
      }, "billing.regenerateReport");
      await this.saveReportSnapshot(report, period, content);
      return { outcome: "UPDATED" as const, report: updated };
    }

    const rejectedVersion = report.rejectedAtVersion ?? report.currentVersion;

    // Back to exactly the rejected data: no new version, and submitting resumes at the rejecting stage
    if (report.currentVersion > rejectedVersion) {
      const rejected = await this.billingReportVersionRepo.find(reportId, rejectedVersion);
      if (rejected && hasSameRows(allVersionRows(rejected), newRows)) {
        const updated = await this.executeInTransaction(async (tx) => {
          await this.billingReportVersionRepo.deleteUnreferencedAbove(reportId, rejectedVersion, tx);
          return this.billingReportRepo.update(
            reportId,
            {
              currentVersion: rejectedVersion,
              versionApprovalStatus: BillingVersionApprovalStatus.NONE,
              totalAmount: rejected.totalAmount,
              employeeCount: rejected.employeeCount,
            },
            tx,
          );
        }, "billing.regenerateReport");
        return { outcome: "REVERTED" as const, report: updated };
      }
    }

    const overwriteCurrent =
      report.currentVersion > rejectedVersion &&
      report.versionApprovalStatus !== BillingVersionApprovalStatus.APPROVED;
    const previousVersion = overwriteCurrent ? current!.previousVersion ?? rejectedVersion : report.currentVersion;
    const previous = overwriteCurrent
      ? await this.billingReportVersionRepo.find(reportId, previousVersion)
      : current!;
    const missing = previous ? findMissingRows(allVersionRows(previous), newRows) : [];
    const missingRows = missing as unknown as Prisma.InputJsonValue;
    const versionApprovalStatus =
      missing.length > 0 ? BillingVersionApprovalStatus.REQUIRED : BillingVersionApprovalStatus.NONE;

    const updated = await this.executeInTransaction(async (tx) => {
      let version = report.currentVersion;
      if (overwriteCurrent) {
        await this.billingReportVersionRepo.update(reportId, version, { ...rowData, missingRows }, tx);
      } else {
        // Never reuse a number: a kept version may sit above the current one
        version = (await this.billingReportVersionRepo.findHighestVersion(reportId, tx)) + 1;
        await this.billingReportVersionRepo.create(
          { reportId, version, previousVersion, ...rowData, missingRows, createdById: userId },
          tx,
        );
      }
      return this.billingReportRepo.update(
        reportId,
        { currentVersion: version, versionApprovalStatus, ...reportTotals },
        tx,
      );
    }, "billing.regenerateReport");

    await this.saveReportSnapshot(report, period, content);
    return {
      outcome: overwriteCurrent ? ("UPDATED" as const) : ("NEW_VERSION" as const),
      report: updated,
      missing,
    };
  }

  async listReportVersions(reportId: string, userRole?: string) {
    const report = await this.findVersionedReport(reportId);
    this.ensureCategoryInScope(report, userRole);
    const versions = await this.billingReportVersionRepo.listSummaries(reportId);
    return { currentVersion: report.currentVersion, versions };
  }

  async getReportVersion(reportId: string, version: number, userRole?: string) {
    const report = await this.findVersionedReport(reportId);
    this.ensureCategoryInScope(report, userRole);
    const saved = await this.billingReportVersionRepo.find(reportId, version);
    if (!saved) throw new ErrorHandler("Report version not found", 404);
    return this.toVersionDetail(saved);
  }

  private async toVersionDetail(saved: NonNullable<Awaited<ReturnType<BillingReportVersionRepository["find"]>>>) {
    const employeeRows = saved.employeeRows as unknown as BillingVersionRow[];
    const dependentRows = saved.dependentRows as unknown as BillingVersionRow[];
    const live = await this.billingReportVersionRepo.findLiveNicOrPassport({
      candidateIds: employeeRows.flatMap((r) => (r.candidateId ? [r.candidateId] : [])),
      employeeIds: employeeRows.flatMap((r) => (r.employeeId ? [r.employeeId] : [])),
      candidateVisaIds: dependentRows.flatMap((r) => (r.candidateId ? [r.dependentVisaImmigrationId] : [])),
      employeeVisaIds: dependentRows.flatMap((r) => (r.employeeId ? [r.dependentVisaImmigrationId] : [])),
    });
    // The hash is internal to change detection
    const forDisplay = ({ rowHash: _rowHash, ...row }: BillingVersionRow, nicOrPassport: string | undefined) => ({
      ...row,
      nicOrPassport: nicOrPassport ?? "",
    });

    return {
      version: saved.version,
      previousVersion: saved.previousVersion,
      missingRows: (saved.missingRows as unknown as BillingMissingRow[] | null) ?? [],
      totalAmount: saved.totalAmount,
      employeeCount: saved.employeeCount,
      createdAt: saved.createdAt,
      updatedAt: saved.updatedAt,
      employeeRows: employeeRows.map((r) =>
        forDisplay(r, r.candidateId ? live.candidates.get(r.candidateId) : live.employees.get(r.employeeId ?? "")),
      ),
      dependentRows: dependentRows.map((r) =>
        forDisplay(
          r,
          r.candidateId ? live.candidateVisas.get(r.dependentVisaImmigrationId) : live.employeeVisas.get(r.dependentVisaImmigrationId),
        ),
      ),
    };
  }

  private ensureCategoryInScope(report: { billingCategory: BillingCategory }, userRole?: string) {
    const scopedCategories = scopeBillingCategories(userRole, undefined);
    if (scopedCategories && !scopedCategories.includes(report.billingCategory)) {
      throw new ErrorHandler("Billing report not found", 404);
    }
  }

  // ─── New-version approval (higher authority) ───────────────────────────────

  async sendVersionForApproval(reportId: string, reason: string, userRole: string, userName: string) {
    const report = await this.findVersionedReport(reportId);
    const firstStep = await this.getFirstStep(report);
    this.ensureFirstStepUser(firstStep, userRole);

    const canSend =
      report.versionApprovalStatus === BillingVersionApprovalStatus.REQUIRED ||
      report.versionApprovalStatus === BillingVersionApprovalStatus.REJECTED;
    if (report.status !== BillingReportStatus.REJECTED || !canSend) {
      throw new ErrorHandler("This report does not need to be sent for approval", 400);
    }

    const saved = await this.billingReportVersionRepo.find(reportId, report.currentVersion);
    const missing = ((saved?.missingRows as unknown as BillingMissingRow[] | null) ?? []).map((m) => ({ ...m, reason }));

    const updated = await this.executeInTransaction(async (tx) => {
      await this.billingReportVersionRepo.update(
        reportId,
        report.currentVersion,
        { missingRows: missing as unknown as Prisma.InputJsonValue },
        tx,
      );
      return this.billingReportRepo.update(reportId, { versionApprovalStatus: BillingVersionApprovalStatus.PENDING }, tx);
    }, "billing.sendVersionForApproval");

    // Fire-and-forget: a mail/queue failure must not fail an action that already committed
    this.approvalNotifier
      .notifyVersionApprovalRequested({
        report,
        missing,
        reason,
        actorName: userName,
        actedAt: new Date(),
      })
      .catch((err) => logger.error(`[billing.sendVersionForApproval] Email failed for report ${reportId}`, err));

    return updated;
  }

  async decideVersionApproval(
    reportId: string,
    userId: string,
    userRole: string,
    userName: string,
    decision: { approved: true; notes?: string } | { approved: false; reason: string },
  ) {
    const report = await this.findVersionedReport(reportId);
    const approverRoles = VERSION_APPROVER_ROLES[report.billingCategory] ?? [];
    if (!approverRoles.includes(userRole) && userRole !== Role.SUPER_ADMIN) {
      throw new ErrorHandler(`Only ${approverRoles.join(" or ")} can decide on this version`, 403);
    }
    if (report.versionApprovalStatus !== BillingVersionApprovalStatus.PENDING) {
      throw new ErrorHandler("This report is not waiting for approval", 400);
    }

    const updated = await this.executeInTransaction(async (tx) => {
      await this.billingApprovalRepo.create(
        {
          reportId,
          stepOrder: 0,
          stepLabel: "New version approval",
          action: decision.approved ? "APPROVED" : "REJECTED",
          approvedById: userId,
          approverName: userName,
          approverRole: userRole,
          notes: decision.approved ? decision.notes : decision.reason,
          version: report.currentVersion,
          isVersionApproval: true,
        },
        tx,
      );
      return this.billingReportRepo.update(
        reportId,
        {
          versionApprovalStatus: decision.approved
            ? BillingVersionApprovalStatus.APPROVED
            : BillingVersionApprovalStatus.REJECTED,
        },
        tx,
      );
    }, "billing.decideVersionApproval");

    const firstStep = await this.getFirstStep(report);
    const saved = await this.billingReportVersionRepo.find(reportId, report.currentVersion);
    this.approvalNotifier
      .notifyVersionDecision({
        report,
        firstStep,
        missing: (saved?.missingRows as unknown as BillingMissingRow[] | null) ?? [],
        approved: decision.approved,
        reason: decision.approved ? undefined : decision.reason,
        actorName: userName,
        actedAt: new Date(),
      })
      .catch((err) => logger.error(`[billing.decideVersionApproval] Email failed for report ${reportId}`, err));

    return updated;
  }

  // ─── HR Revenue Summary ───────────────────────────────────────────────────

  /**
   * Returns a 6-row HR Revenue Summary for the given billing period.
   * Rows: LEP (Expat), RVP (Expat), ONB (Local), ONB (Expat), HRM (Local), HRM (Expat).
   */
  async getHRRevenueSummary(billingPeriodId?: string) {
    const where: Prisma.BillingTransactionWhereInput = billingPeriodId
      ? { billingPeriodId }
      : {};

    const transactions = await prisma.billingTransaction.findMany({
      where: {
        ...where,
        OR: [
          { candidate: { isDeleted: false } },
          { employee: { isDeleted: false } },
        ],
      },
      select: {
        billingCategory: true,
        amount: true,
        dependentVisaImmigrationId: true,
        candidate: { select: { isExpat: true } },
        employee: { select: { isExpat: true } },
      },
    });

    const LINES = [
      { label: "Landing Endorsement", type: "Expat", category: BillingCategory.LEP, isExpat: true },
      { label: "Resident Visa", type: "Expat", category: BillingCategory.RVP, isExpat: true },
      { label: "Onboarding", type: "Local", category: BillingCategory.ONB, isExpat: false },
      { label: "Onboarding", type: "Expat", category: BillingCategory.ONB, isExpat: true },
      { label: "HR Management", type: "Local", category: BillingCategory.HRM, isExpat: false },
      { label: "HR Management", type: "Expat", category: BillingCategory.HRM, isExpat: true },
    ];

    const rows = LINES.map((line) => {
      const matching = transactions.filter((t) => {
        const isExpat = t.candidate?.isExpat ?? t.employee?.isExpat ?? false;
        return t.billingCategory === line.category && isExpat === line.isExpat;
      });
      const totalRevenue = matching.reduce((sum, t) => sum + Number(t.amount), 0);
      // Headcount/feePerEmployee reflect real employees, not billing rows — a dependent's
      // own row is real revenue (counted above) but not a person to average per-head.
      const employeeCount = matching.filter((t) => !t.dependentVisaImmigrationId).length;
      const feePerEmployee = employeeCount > 0
        ? Math.round((totalRevenue / employeeCount) * 100) / 100
        : 0;

      return {
        category: line.label,
        type: line.type,
        employeeCount,
        feePerEmployee,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
      };
    });

    const grandTotal = Math.round(rows.reduce((sum, r) => sum + r.totalRevenue, 0) * 100) / 100;

    return { rows, grandTotal };
  }

  // ─── HR Revenue Report (per-division table) ──────────────────────────────

  /**
   * Returns per-division headcount rows for the HR or Visa Revenue Report.
   * A billing month reads the reports the approval tracker lists for that month. A billing period
   * resolves to its month when it is that month's fixed window; a report filed under any other
   * date range reads only its own period.
   */
  async getRevenueReport(category: RevenueReportCategory, { billingMonth, billingPeriodId }: RevenueReportQuery) {
    const period = billingPeriodId ? await this.getPeriodById(billingPeriodId) : undefined;
    const month = billingMonth ?? (period ? billingMonthOfFixedWindow(period) : null);
    const reportPeriod = month ?? period?.billingMonth ?? "All periods";

    if (category === BillingCategory.VISA_REVENUE) {
      const transactions = await this.findRevenueTransactions(category, month, period?.id, (categories, periodIds) =>
        this.billingTransactionRepo.findForVisaRevenueReport(categories, periodIds),
      );
      return this.buildRevenueReport(transactions, reportPeriod, false, await this.countVisaRevenue(transactions));
    }

    const transactions = await this.findRevenueTransactions(category, month, period?.id, (categories, periodIds) =>
      this.billingTransactionRepo.findForRevenueReport(categories, periodIds),
    );
    // Salaries belong to the HR report only; Visa report roles must not receive them.
    return this.buildRevenueReport(transactions, reportPeriod, true);
  }

  // A month reads the transactions behind that month's generated reports: report rows don't hold
  // the Local/Expat or visa splits. Otherwise the period's transactions, or every period's.
  private async findRevenueTransactions<T extends RevenueTransaction>(
    category: RevenueReportCategory,
    billingMonth: string | null,
    billingPeriodId: string | undefined,
    fetch: (categories: BillingCategory[], billingPeriodIds?: string[]) => Promise<T[]>,
  ): Promise<T[]> {
    const sourceCategories = REVENUE_REPORT_SOURCE_CATEGORIES[category];
    if (!billingMonth) return fetch(sourceCategories, billingPeriodId ? [billingPeriodId] : undefined);

    const reports = (await this.findTrackerReports(billingMonth)).filter((r) => sourceCategories.includes(r.billingCategory));
    const reportKeys = new Set(reports.map(revenueReportKey));
    const transactions = await fetch(sourceCategories, [...new Set(reports.map((r) => r.billingPeriodId))]);
    return transactions.filter((tx) => reportKeys.has(revenueReportKey({ ...tx, subdivisionCode: billedSubdivisionCode(tx) })));
  }

  /**
   * Visa Revenue Report headcounts per (division, sub-division), dependants included:
   * - Resident Visa / RRV: RVP rows whose billed RV record is a first issuance / an extension,
   *   by validity, counting only 1, 2 or 3 year visas. Rows billing only a penalty have no
   *   billed RV record, so they count under Penalty alone.
   * - Penalty: people charged any penalty (RV, RRV, balance period) in the row's period, once each.
   * - LE / EV: LEP rows by the employee's entry type; a dependant follows the employee.
   */
  private async countVisaRevenue(transactions: VisaRevenueTransaction[]) {
    const rvpTxs = transactions.filter((tx) => tx.billingCategory === BillingCategory.RVP && tx.billingPeriod);
    const rvDateFieldOf = await this.findRvDateFields(rvpTxs);

    // RVP is billed off the Employee's visas (rules/residentVisa.service.ts)
    const visaOf = (tx: VisaRevenueTransaction) => {
      const visas = tx.employee?.visaImmigration ?? tx.candidate?.employees?.visaImmigration ?? [];
      return tx.dependentVisaImmigrationId
        ? visas.find((v) => v.id === tx.dependentVisaImmigrationId)
        : visas.find((v) => (v.relationWithCandidate ?? "SELF") === "SELF") ?? visas[0];
    };
    const penaltiesByVisa = await this.findChargedPenaltiesByVisa(rvpTxs.map((tx) => ({ tx, visa: visaOf(tx) })));

    const counts = new Map<string, VisaRevenueCounts>();
    const penalisedVisaIds = new Map<string, Set<string>>();

    for (const tx of transactions) {
      const key = revenueGroupKey(tx);
      const c = counts.get(key) ?? emptyVisaRevenueCounts();
      counts.set(key, c);

      if (tx.billingCategory === BillingCategory.LEP) {
        const entryType = tx.employee?.entryType ?? tx.candidate?.employees?.entryType ?? tx.candidate?.entryType;
        if (isEntryVisaArrival(entryType)) c.entryVisa++;
        else c.landingEndorsement++;
        continue;
      }

      if (tx.billingCategory !== BillingCategory.RVP || !tx.billingPeriod) continue;
      const visa = visaOf(tx);
      const { startDate, endDate } = tx.billingPeriod;

      const billedRv = findBilledRvRecord(visa, startDate, endDate, rvDateFieldOf(tx));
      const years = rvValidityYears(billedRv?.residenceVisaValidityPeriod);
      if (billedRv && years) {
        const byYear = billedRv.residenceVisaApplicationType === "EXTENSION" ? c.rrv : c.residentVisa;
        byYear[visaRevenueYearKey(years)]++;
        c.residentVisaTotal++;
      }

      const start = toUTCDateOnly(startDate);
      const end = toUTCDateOnly(endDate);
      const penalised = (penaltiesByVisa.get(visa?.id ?? "") ?? []).some(
        (p) => p.billedAt && toUTCDateOnly(p.billedAt) >= start && toUTCDateOnly(p.billedAt) <= end,
      );
      if (penalised && visa) {
        const ids = penalisedVisaIds.get(key) ?? new Set<string>();
        ids.add(visa.id);
        penalisedVisaIds.set(key, ids);
        c.penalty = ids.size;
      }
    }
    return counts;
  }

  private async buildRevenueReport(
    transactions: RevenueTransaction[],
    reportPeriod: string,
    includeSalaries: boolean,
    // Visa Revenue Report only; rows with no visa headcount are left out
    visaCounts?: Map<string, VisaRevenueCounts>,
  ) {
    const divisionCodes = [...new Set(transactions.map((t) => t.divisionCode))];
    const subdivisionCodes = [...new Set(transactions.map(billedSubdivisionCode).filter(Boolean))];

    const [divisions, subdivisions] = await Promise.all([
      prisma.divisions.findMany({
        where: { productCode: { in: divisionCodes } },
        select: { productCode: true, companyName: true },
      }),
      prisma.subDivisions.findMany({
        where: { lobCode: { in: subdivisionCodes } },
        select: { lobCode: true, lobName: true },
      }),
    ]);

    const divisionMap = Object.fromEntries(divisions.map((d) => [d.productCode, d.companyName]));
    const subdivisionMap = Object.fromEntries(subdivisions.map((s) => [s.lobCode, s.lobName]));

    // Group by (divisionCode, subdivisionCode)
    type GroupKey = string;
    const groups: Record<GroupKey, {
      divisionCode: string;
      subdivisionCode: string | null;
      salaries: number;
      salariedPersonIds: Set<string>;
      onbLocal: number; onbExpat: number;
      hrmLocal: number; hrmExpat: number;
      visa: VisaRevenueCounts;
    }> = {};

    for (const tx of transactions) {
      const entity = tx.candidate ?? tx.employee;
      if (!entity) continue;

      const subdivisionCode = billedSubdivisionCode(tx);
      const key = revenueGroupKey(tx);
      if (!groups[key]) {
        groups[key] = {
          divisionCode: tx.divisionCode,
          subdivisionCode: subdivisionCode || null,
          salaries: 0,
          salariedPersonIds: new Set(),
          onbLocal: 0, onbExpat: 0,
          hrmLocal: 0, hrmExpat: 0,
          visa: visaCounts?.get(key) ?? emptyVisaRevenueCounts(),
        };
      }
      const g = groups[key];

      // One person can be billed under both ONB and HRM, but their salary counts once per row.
      const person = billedPerson(tx);
      if (includeSalaries && person && !g.salariedPersonIds.has(person.id)) {
        g.salariedPersonIds.add(person.id);
        g.salaries += Number(person.basicSalary) || 0;
      }

      const isExpat = entity.isExpat;
      if (tx.billingCategory === BillingCategory.ONB) isExpat ? g.onbExpat++ : g.onbLocal++;
      if (tx.billingCategory === BillingCategory.HRM) isExpat ? g.hrmExpat++ : g.hrmLocal++;
    }

    const rows = Object.values(groups)
      .filter((g) => !visaCounts || hasVisaRevenue(g.visa))
      .map((g) => ({
        divisionCode: g.divisionCode,
        subdivisionCode: g.subdivisionCode ?? "—",
        clientName: divisionMap[g.divisionCode] ?? g.divisionCode,
        subdivisionName: g.subdivisionCode ? (subdivisionMap[g.subdivisionCode] ?? g.subdivisionCode) : "—",
        salaries: Math.round(g.salaries * 100) / 100,
        onboarding: { local: g.onbLocal, expat: g.onbExpat },
        hrm: { local: g.hrmLocal, expat: g.hrmExpat },
        visa: g.visa,
      }));

    // Sort by divisionCode then subdivisionCode
    rows.sort((a, b) => a.divisionCode.localeCompare(b.divisionCode) || a.subdivisionCode.localeCompare(b.subdivisionCode));

    const totals = rows.reduce(
      (acc, r) => ({
        salaries: Math.round((acc.salaries + r.salaries) * 100) / 100,
        onboarding: { local: acc.onboarding.local + r.onboarding.local, expat: acc.onboarding.expat + r.onboarding.expat },
        hrm: { local: acc.hrm.local + r.hrm.local, expat: acc.hrm.expat + r.hrm.expat },
        visa: addVisaRevenueCounts(acc.visa, r.visa),
      }),
      { salaries: 0, onboarding: { local: 0, expat: 0 }, hrm: { local: 0, expat: 0 }, visa: emptyVisaRevenueCounts() },
    );

    const now = new Date();
    return {
      reportMeta: {
        runDate: now.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }),
        runTime: now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
        reportPeriod,
      },
      rows,
      totals,
    };
  }

  // ─── HR Revenue Report Approval Submission ────────────────────────────────

  /**
   * Creates (or returns the existing) aggregate BillingReport for this billing month, filed under
   * the month's fixed-window period.
   * The report starts at the first step the submitter's role can act on, so a Visa Head
   * generating a Visa Revenue report goes straight to their own review step instead of
   * waiting on the HR Data Analyst step before it. Roles outside the flow start at step one.
   */
  async submitRevenueReport(category: RevenueReportCategory, billingMonth: string, user: { id: string; role: string }) {
    const steps = await this.billingApprovalFlowRepo.findAll(CATEGORY_TO_FLOW_TYPE[category]);
    if (steps.length === 0) throw new ErrorHandler(`No approval flow configured for ${category} reports. Ask the super admin to set it up.`, 400);
    if (category === BillingCategory.HR_REVENUE) ensureHRRevenueOwner(steps, user.role);

    const { fixedWindow, period } = await this.findFixedWindowPeriod(billingMonth);
    const aggregateKey = { divisionCode: category, subdivisionCode: "", billingCategory: category };
    const existing = period && (await this.billingReportRepo.findByKey({ billingPeriodId: period.id, ...aggregateKey }));
    if (existing) {
      // A rejected report goes back through its approval flow, not a fresh submit
      if (existing.status !== BillingReportStatus.REJECTED) {
        throw new ErrorHandler(
          existing.status === BillingReportStatus.APPROVED
            ? `The ${REVENUE_REPORT_NAMES[category]} report for ${billingMonth} is already approved`
            : `The ${REVENUE_REPORT_NAMES[category]} report for ${billingMonth} is already submitted and awaiting approval`,
          400,
        );
      }
      return this.withSubmitter(existing);
    }

    await this.ensureSourceReportsApproved(category, billingMonth);

    const transactions = await this.findRevenueTransactions(category, billingMonth, undefined, (categories, periodIds) =>
      this.billingTransactionRepo.findForRevenueReport(categories, periodIds),
    );
    if (transactions.length === 0) throw new ErrorHandler(`No generated reports found for ${billingMonth}`, 400);

    // HRM-only months have no fixed-window period yet
    const billingPeriodId = period?.id ?? (await this.billingPeriodRepo.create({ ...fixedWindow, billingMonth })).id;
    const entryIndex = steps.findIndex((s) => s.allowedRoles.includes(user.role));
    const startsPastFirstStep = entryIndex > 0;

    const report = await this.billingReportRepo.create({
      billingPeriodId,
      ...aggregateKey,
      status: startsPastFirstStep ? BillingReportStatus.IN_PROGRESS : BillingReportStatus.SUBMITTED,
      currentStepOrder: startsPastFirstStep ? steps[entryIndex].order : null,
      totalAmount: new Prisma.Decimal(0),
      employeeCount: transactions.filter((tx) => !tx.dependentVisaImmigrationId).length,
      submittedAt: new Date(),
      submittedBy: user.id,
    });
    return this.withSubmitter(report);
  }

  /**
   * Returns the existing aggregate BillingReport for a month or period (the most recent one
   * if neither is given), or null.
   */
  async getRevenueBillingReport(category: RevenueReportCategory, { billingMonth, billingPeriodId }: RevenueReportQuery) {
    const periodId = billingMonth ? (await this.findFixedWindowPeriod(billingMonth)).period?.id : billingPeriodId;
    if (billingMonth && !periodId) return null;
    const report = await this.billingReportRepo.findAggregateWithPeriod(category, periodId);
    return report && this.withSubmitter(report);
  }

  // A revenue report may only be submitted once every source report it reads for the month
  // (ONB + HRM for HR Revenue, LEP + RVP for Visa Revenue) is fully approved
  private async ensureSourceReportsApproved(category: RevenueReportCategory, billingMonth: string) {
    const sourceCategories = REVENUE_REPORT_SOURCE_CATEGORIES[category];
    const notApproved = (await this.findTrackerReports(billingMonth)).filter(
      (r) => sourceCategories.includes(r.billingCategory) && r.status !== BillingReportStatus.APPROVED,
    );
    if (notApproved.length === 0) return;

    const MAX_LISTED = 5;
    const listed = notApproved
      .slice(0, MAX_LISTED)
      .map((r) => `${r.billingCategory} – ${[r.divisionCode, r.subdivisionCode].filter(Boolean).join(" / ")} (${SOURCE_STATUS_LABELS[r.status]})`);
    const more = notApproved.length > MAX_LISTED ? `, and ${notApproved.length - MAX_LISTED} more` : "";
    throw new ErrorHandler(
      `Cannot submit: all ${sourceCategories.join(" and ")} reports for ${billingMonth} must be approved first. ` +
        `Not approved yet: ${listed.join(", ")}${more}`,
      400,
    );
  }

  // Adds the submitter's name and role, shown as "Prepared by" on the revenue reports
  private async withSubmitter<T extends { submittedBy: string | null }>(report: T) {
    const submitter = report.submittedBy ? await this.userRepo.findById(report.submittedBy) : null;
    return { ...report, submittedByName: submitter?.name ?? null, submittedByRole: submitter?.role ?? null };
  }

  private async findFixedWindowPeriod(billingMonth: string) {
    const [year, month] = billingMonth.split("-").map(Number);
    const fixedWindow = getFixedBillingWindow(month, year);
    const [period] = await this.billingPeriodRepo.findByDateRanges([fixedWindow]);
    return { fixedWindow, period };
  }

  // ─── Billing Report Approvals ──────────────────────────────────────────────

  private async resolveSignature(
    signatureBase64?: string,
    useProfileSignature?: boolean,
    userId?: string,
  ): Promise<string | undefined> {
    if (signatureBase64) return signatureBase64;
    if (useProfileSignature && userId) {
      const buf = await this.userSignService.getUserSignBuffer(userId);
      if (buf) return `data:image/png;base64,${buf.toString("base64")}`;
    }
    return undefined;
  }

  private async resolveCurrentStep(report: any) {
    const flowType = CATEGORY_TO_FLOW_TYPE[report.billingCategory as BillingCategory];
    if (!flowType) throw new ErrorHandler(`No approval flow type mapped for category: ${report.billingCategory}`, 400);

    const steps = await this.billingApprovalFlowRepo.findAll(flowType);
    if (steps.length === 0) throw new ErrorHandler(`No approval flow configured for ${report.billingCategory} reports. Ask the super admin to set it up.`, 400);

    if (report.status === BillingReportStatus.APPROVED) throw new ErrorHandler("Report is already fully approved", 400);
    const isWithFirstStep =
      report.status === BillingReportStatus.SUBMITTED || report.status === BillingReportStatus.REJECTED;
    if (!isWithFirstStep && report.status !== "IN_PROGRESS") {
      throw new ErrorHandler("Report is not ready for approval", 400);
    }

    const currentStep = isWithFirstStep
      ? steps[0]
      : steps.find((s: any) => s.order === report.currentStepOrder);

    if (!currentStep) throw new ErrorHandler("Current approval step not found in flow configuration", 400);

    const nextStep = report.status === BillingReportStatus.REJECTED
      ? this.resolveResumeStep(report, steps)
      : steps.find((s: any) => s.order > currentStep.order) ?? null;
    return { steps, currentStep, nextStep };
  }

  // After a rejection: a new version restarts at the second step, the same version
  // resumes at the stage that rejected it.
  private resolveResumeStep(report: any, steps: any[]) {
    const secondStep = steps[1] ?? null;
    if (report.currentVersion > (report.rejectedAtVersion ?? report.currentVersion)) return secondStep;
    return steps.find((s: any) => s.order === report.rejectedAtStepOrder) ?? secondStep;
  }

  private ensureNoVersionApprovalBlock(report: any) {
    switch (report.versionApprovalStatus) {
      case BillingVersionApprovalStatus.PENDING:
        throw new ErrorHandler("This report is waiting for approval from a higher authority", 400);
      case BillingVersionApprovalStatus.REQUIRED:
      case BillingVersionApprovalStatus.REJECTED:
        throw new ErrorHandler("This report needs approval from a higher authority", 400);
    }
  }

  async approveReport(
    reportId: string,
    userId: string,
    userRole: string,
    userName: string,
    signatureBase64?: string,
    useProfileSignature?: boolean,
    notes?: string,
  ) {
    const report = await (prisma as any).billingReport.findUnique({ where: { id: reportId } });
    if (!report) throw new ErrorHandler("Billing report not found", 404);

    const { steps, currentStep, nextStep } = await this.resolveCurrentStep(report);

    const isAllowed =
      getEffectiveApprovalRoles(userRole, report.billingCategory).some((r) => (currentStep.allowedRoles as string[]).includes(r)) ||
      userRole === Role.SUPER_ADMIN;
    if (!isAllowed) {
      const roles = (currentStep.allowedRoles as string[]).join(" or ");
      throw new ErrorHandler(`Only ${roles} can approve at this stage`, 403);
    }

    const isResubmission = report.status === BillingReportStatus.REJECTED;
    if (isResubmission) this.ensureNoVersionApprovalBlock(report);
    await this.ensureBaselineVersion(report, userId);

    const signatureData = await this.resolveSignature(signatureBase64, useProfileSignature, userId);
    const nextStatus = nextStep ? "IN_PROGRESS" : BillingReportStatus.APPROVED;

    await this.executeInTransaction(async (tx) => {
      await this.billingApprovalRepo.create(
        {
          reportId,
          stepOrder: currentStep.order,
          stepLabel: currentStep.label,
          action: "APPROVED",
          approvedById: userId,
          approverName: userName,
          approverRole: userRole,
          signatureData,
          notes,
          version: report.currentVersion,
        },
        tx,
      );
      await (tx as any).billingReport.update({
        where: { id: reportId },
        data: {
          status: nextStatus,
          currentStepOrder: nextStep ? nextStep.order : null,
          ...(isResubmission && {
            rejectionReason: null,
            rejectedAtStepOrder: null,
            rejectedAtVersion: null,
            versionApprovalStatus: BillingVersionApprovalStatus.NONE,
          }),
        },
      });
    }, "billing.approveReport");

    // Fire-and-forget: a mail/queue failure must not fail an approval that already committed
    this.approvalNotifier
      .notifyApproved({ report, steps, currentStep, nextStep, actorId: userId, actorName: userName, actedAt: new Date() })
      .catch((err) => logger.error(`[billing.approveReport] Approval email failed for report ${reportId}`, err));

    return (prisma as any).billingReport.findUnique({
      where: { id: reportId },
      include: { approvals: { orderBy: { approvedAt: "asc" } } },
    });
  }

  async rejectReport(
    reportId: string,
    userId: string,
    userRole: string,
    userName: string,
    reason: string,
    signatureBase64?: string,
    useProfileSignature?: boolean,
  ) {
    const report = await (prisma as any).billingReport.findUnique({ where: { id: reportId } });
    if (!report) throw new ErrorHandler("Billing report not found", 404);

    const { steps, currentStep } = await this.resolveCurrentStep(report);

    const isAllowed =
      getEffectiveApprovalRoles(userRole, report.billingCategory).some((r) => (currentStep.allowedRoles as string[]).includes(r)) ||
      userRole === Role.SUPER_ADMIN;
    if (!isAllowed) {
      const roles = (currentStep.allowedRoles as string[]).join(" or ");
      throw new ErrorHandler(`Only ${roles} can reject at this stage`, 403);
    }

    // The first step is the submitter (e.g. Analyst) — it can only submit, never reject
    const currentStepIndex = steps.findIndex((s: any) => s.order === currentStep.order);
    if (currentStepIndex <= 0) throw new ErrorHandler("The first step in the approval flow cannot reject a report", 400);
    if (isAcceptOnlyStep(report.billingCategory, currentStep.allowedRoles as string[])) {
      throw new ErrorHandler("This report can only be accepted at the Finance stage", 400);
    }
    // A rejection at any later stage sends the report all the way back to the submitter for rework
    const firstStep = steps[0];

    const isVersioned = VERSIONED_BILLING_CATEGORIES.includes(report.billingCategory);
    await this.ensureBaselineVersion(report, userId);

    const signatureData = await this.resolveSignature(signatureBase64, useProfileSignature, userId);

    await this.executeInTransaction(async (tx) => {
      await this.billingApprovalRepo.create(
        {
          reportId,
          stepOrder: currentStep.order,
          stepLabel: currentStep.label,
          version: report.currentVersion,
          action: "REJECTED",
          approvedById: userId,
          approverName: userName,
          approverRole: userRole,
          signatureData,
          notes: reason,
        },
        tx,
      );

      await (tx as any).billingReport.update({
        where: { id: reportId },
        data: {
          status: isVersioned ? BillingReportStatus.REJECTED : "IN_PROGRESS",
          currentStepOrder: firstStep.order,
          rejectionReason: reason,
          ...(isVersioned && {
            rejectedAtStepOrder: currentStep.order,
            rejectedAtVersion: report.currentVersion,
            versionApprovalStatus: BillingVersionApprovalStatus.NONE,
          }),
        },
      });
    }, "billing.rejectReport");

    // Fire-and-forget: a mail/queue failure must not fail a rejection that already committed
    const highestVersion = await this.billingReportVersionRepo.findHighestVersion(reportId);
    this.approvalNotifier
      .notifyRejected({
        report,
        firstStep,
        stageLabel: currentStep.label,
        nextVersion: Math.max(highestVersion, report.currentVersion) + 1,
        reason,
        actorName: userName,
        actedAt: new Date(),
      })
      .catch((err) => logger.error(`[billing.rejectReport] Rejection email failed for report ${reportId}`, err));

    return (prisma as any).billingReport.findUnique({
      where: { id: reportId },
      include: { approvals: { orderBy: { approvedAt: "asc" } } },
    });
  }

  async getReportApprovals(reportId: string, userRole?: string) {
    const report = await (prisma as any).billingReport.findUnique({ where: { id: reportId } });
    if (!report) throw new ErrorHandler("Billing report not found", 404);
    const scopedCategories = scopeBillingCategories(userRole, undefined);
    if (scopedCategories && !scopedCategories.includes(report.billingCategory)) {
      throw new ErrorHandler("Billing report not found", 404);
    }
    const approvals = await this.billingApprovalRepo.findByReportId(reportId);
    return { report, approvals };
  }

  async getMyApprovals(userId: string, query: MyApprovalsQuery = {}) {
    if (!query.page) return this.billingApprovalRepo.findByUserId(userId);

    const { page, limit, skip } = this.getPaginationParams(query);
    const [data, total] = await Promise.all([
      this.billingApprovalRepo.findByUserId(userId, { skip, limit }),
      this.billingApprovalRepo.countByUserId(userId),
    ]);
    return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  /**
   * Builds the (billingCategory, currentStepOrder) OR-conditions for steps the given
   * role (plus any approval overrides) may act on. A freshly generated report's
   * currentStepOrder is null until the first approval/rejection — resolveCurrentStep()
   * treats that as "sitting at the flow's first step", so the first-step condition here
   * also matches null to keep this listing consistent with what approveReport()/rejectReport() allow.
   */
  private async buildPendingStepConditions(userRole: string) {
    const activeSteps = await prisma.billingApprovalFlowStep.findMany({
      where: { isActive: true },
      select: { flowType: true, order: true, label: true, allowedRoles: true },
    });
    const steps = activeSteps.filter((s) =>
      getEffectiveApprovalRoles(userRole, s.flowType).some((r) => s.allowedRoles.includes(r)),
    );

    const empty = {
      stepConditions: [] as any[],
      stepLabelByKey: new Map<string, string>(),
      firstOrderByFlowType: new Map<string, number>(),
    };
    if (steps.length === 0) return empty;

    const validCategories = Object.values(BillingCategory) as string[];
    const relevantFlowTypes = [...new Set(steps.map((s) => s.flowType))];

    const allStepsForFlows = await prisma.billingApprovalFlowStep.findMany({
      where: { isActive: true, flowType: { in: relevantFlowTypes } },
      select: { flowType: true, order: true },
      orderBy: { order: "asc" },
    });
    const firstOrderByFlowType = new Map<string, number>();
    for (const s of allStepsForFlows) {
      if (!firstOrderByFlowType.has(s.flowType)) firstOrderByFlowType.set(s.flowType, s.order);
    }

    const stepLabelByKey = new Map<string, string>();
    const stepConditions = steps
      .filter((s) => validCategories.includes(s.flowType))
      .map((s) => {
        stepLabelByKey.set(`${s.flowType}:${s.order}`, s.label);
        const isFirstStep = firstOrderByFlowType.get(s.flowType) === s.order;
        return {
          billingCategory: s.flowType as BillingCategory,
          ...(isFirstStep
            ? { OR: [{ currentStepOrder: s.order }, { currentStepOrder: null }] }
            : { currentStepOrder: s.order }),
        };
      });

    return { stepConditions, stepLabelByKey, firstOrderByFlowType };
  }

  async listReportsPendingForMe(userId: string, userRole: string, query: PendingForMeQuery = {}) {
    const paginate = !!query.page;
    const { page, limit, skip } = this.getPaginationParams(query);
    const emptyResult = () =>
      paginate ? { data: [], pagination: { page, limit, total: 0, totalPages: 0 } } : [];

    const { stepConditions, stepLabelByKey, firstOrderByFlowType } = await this.buildPendingStepConditions(userRole);
    // The higher authority's queue is company-wide, and isn't "returned for correction" work
    const versionApprovalCondition = query.returned === true ? null : this.versionApprovalCondition(userRole);
    if (stepConditions.length === 0 && !versionApprovalCondition) return emptyResult();

    let divisionCodeFilter: string | undefined;
    let subdivisionCodeFilter: string | undefined;
    if (userRole === Role.DIVISION_HEAD) {
      const subdivision = await prisma.subDivisions.findFirst({
        where: { divisionHeadId: userId },
        select: { lobCode: true, division: { select: { productCode: true } } },
      });
      if (!subdivision?.division?.productCode) return emptyResult();
      divisionCodeFilter = subdivision.division.productCode;
      subdivisionCodeFilter = subdivision.lobCode;
    } else if (userRole === Role.DIVISION_ER) {
      const subdivision = await prisma.subDivisions.findFirst({
        where: { divisionErId: userId },
        select: { lobCode: true, division: { select: { productCode: true } } },
      });
      if (!subdivision?.division?.productCode) return emptyResult();
      divisionCodeFilter = subdivision.division.productCode;
      subdivisionCodeFilter = subdivision.lobCode;
    }

    // A rejection sends the report back to the flow's first step with a rejectionReason —
    // that combination is what "returned for correction" means.
    let returnedFilter: Record<string, unknown> = {};
    if (query.returned !== undefined) {
      const returnedConditions = [...firstOrderByFlowType.entries()]
        .filter(([flowType]) => (Object.values(BillingCategory) as string[]).includes(flowType))
        .map(([flowType, order]) => ({ billingCategory: flowType as BillingCategory, currentStepOrder: order }));
      const isReturned = {
        OR: [
          { status: BillingReportStatus.REJECTED },
          {
            status: BillingReportStatus.IN_PROGRESS,
            rejectionReason: { not: null },
            OR: returnedConditions,
          },
        ],
      };
      if (query.returned && returnedConditions.length === 0) return emptyResult();
      returnedFilter = query.returned
        ? { AND: [isReturned] }
        : returnedConditions.length > 0 ? { NOT: isReturned } : {};
    }

    const { data: reports, total } = await this.billingReportRepo.findPendingWithPeriod(
      {
        ...(divisionCodeFilter ? { divisionCode: divisionCodeFilter } : {}),
        ...(subdivisionCodeFilter ? { subdivisionCode: subdivisionCodeFilter } : {}),
        ...(query.categories?.length ? { billingCategory: { in: query.categories } } : {}),
        OR: [
          ...(stepConditions.length > 0
            ? [{
                status: { in: [BillingReportStatus.SUBMITTED, BillingReportStatus.IN_PROGRESS, BillingReportStatus.REJECTED] },
                OR: stepConditions,
                ...returnedFilter,
              }]
            : []),
          ...(versionApprovalCondition ? [versionApprovalCondition] : []),
        ],
      },
      paginate ? { skip, limit } : undefined,
    );

    const flowTypeByCategory = CATEGORY_TO_FLOW_TYPE as Record<string, string>;
    const data = reports.map((r) => {
      const flowType = flowTypeByCategory[r.billingCategory];
      const effectiveOrder = r.currentStepOrder ?? firstOrderByFlowType.get(flowType) ?? null;
      const isVersionApprovalForMe =
        r.versionApprovalStatus === BillingVersionApprovalStatus.PENDING &&
        (VERSION_APPROVER_ROLES[r.billingCategory] ?? []).includes(userRole);
      return {
        ...r,
        currentStepLabel: isVersionApprovalForMe
          ? "New version approval"
          : effectiveOrder !== null ? stepLabelByKey.get(`${flowType}:${effectiveOrder}`) ?? null : null,
      };
    });

    if (!paginate) return data;
    return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  // Reports waiting for this role's decision on a new version, or null if it decides on none
  private versionApprovalCondition(userRole: string) {
    const categories = VERSIONED_BILLING_CATEGORIES.filter((c) => VERSION_APPROVER_ROLES[c].includes(userRole));
    if (categories.length === 0) return null;
    return {
      versionApprovalStatus: BillingVersionApprovalStatus.PENDING,
      billingCategory: { in: categories as BillingCategory[] },
    };
  }

  async listPeriodsWithPendingApprovals(userRole: string, userId: string) {
    const { stepConditions } = await this.buildPendingStepConditions(userRole);
    const versionApprovalCondition = this.versionApprovalCondition(userRole);
    if (stepConditions.length === 0 && !versionApprovalCondition) return [];

    // Division heads and ERs only see periods that have reports for their specific subdivision
    let divisionCodeFilter: string | undefined;
    let subdivisionCodeFilter: string | undefined;
    if (userRole === Role.DIVISION_HEAD) {
      const subdivision = await prisma.subDivisions.findFirst({
        where: { divisionHeadId: userId },
        select: { lobCode: true, division: { select: { productCode: true } } },
      });
      if (!subdivision?.division?.productCode) return [];
      divisionCodeFilter = subdivision.division.productCode;
      subdivisionCodeFilter = subdivision.lobCode;
    } else if (userRole === Role.DIVISION_ER) {
      const subdivision = await prisma.subDivisions.findFirst({
        where: { divisionErId: userId },
        select: { lobCode: true, division: { select: { productCode: true } } },
      });
      if (!subdivision?.division?.productCode) return [];
      divisionCodeFilter = subdivision.division.productCode;
      subdivisionCodeFilter = subdivision.lobCode;
    }

    return prisma.billingPeriod.findMany({
      where: {
        reports: {
          some: {
            ...(divisionCodeFilter ? { divisionCode: divisionCodeFilter } : {}),
            ...(subdivisionCodeFilter ? { subdivisionCode: subdivisionCodeFilter } : {}),
            OR: [
              ...(stepConditions.length > 0
                ? [{
                    status: { in: [BillingReportStatus.SUBMITTED, BillingReportStatus.IN_PROGRESS, BillingReportStatus.REJECTED] },
                    OR: stepConditions,
                  }]
                : []),
              ...(versionApprovalCondition ? [versionApprovalCondition] : []),
            ],
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  // ─── Approval Flow Config (super admin) ────────────────────────────────────

  async getApprovalFlow(flowType?: BillingApprovalFlowType) {
    if (flowType) return this.billingApprovalFlowRepo.findAllIncludingInactive(flowType);
    return this.billingApprovalFlowRepo.findAllFlows();
  }

  async replaceApprovalFlow(
    flowType: BillingApprovalFlowType,
    steps: { order: number; label: string; allowedRoles: string[] }[],
  ) {
    if (steps.length === 0) throw new ErrorHandler("Flow must have at least one step", 400);
    const orders = steps.map((s) => s.order);
    if (new Set(orders).size !== orders.length) throw new ErrorHandler("Step orders must be unique", 400);
    await this.billingApprovalFlowRepo.replaceFlow(flowType, steps);
    return this.billingApprovalFlowRepo.findAllIncludingInactive(flowType);
  }

  async createFlowStep(data: { flowType: BillingApprovalFlowType; order: number; label: string; allowedRoles: string[] }) {
    const existing = await this.billingApprovalFlowRepo.findByOrder(data.flowType, data.order);
    if (existing) throw new ErrorHandler(`A step with order ${data.order} already exists for ${data.flowType} flow`, 409);
    return this.billingApprovalFlowRepo.create(data);
  }

  async updateFlowStep(id: string, data: { order?: number; label?: string; allowedRoles?: string[]; isActive?: boolean }) {
    const step = await this.billingApprovalFlowRepo.findById(id);
    if (!step) throw new ErrorHandler("Flow step not found", 404);
    if (data.order !== undefined && data.order !== step.order) {
      const conflict = await this.billingApprovalFlowRepo.findByOrder((step as any).flowType, data.order);
      if (conflict) throw new ErrorHandler(`A step with order ${data.order} already exists in this flow`, 409);
    }
    return this.billingApprovalFlowRepo.update(id, data);
  }

  async deleteFlowStep(id: string) {
    const step = await this.billingApprovalFlowRepo.findById(id);
    if (!step) throw new ErrorHandler("Flow step not found", 404);
    await this.billingApprovalFlowRepo.delete(id);
  }

  // ─── RV Billing Date Source Config (visa team) ─────────────────────────────

  async setRvBillingDateField(
    subdivisionCode: string,
    rvBillingDateField: RvBillingDateFieldKey,
    effectiveFromBillingPeriodId: string,
    changedBy: string,
  ) {
    const lobExists = await this.divisionsRepo.lobCodeExists(subdivisionCode);
    if (!lobExists) throw new ErrorHandler("Subdivision not found", 404);

    const period = await this.billingPeriodRepo.findById(effectiveFromBillingPeriodId);
    this.ensureExists(period, "Billing period not found");

    return this.rvBillingConfigRepo.setEffectiveFrom(
      subdivisionCode,
      rvBillingDateField,
      period!.startDate,
      changedBy,
    );
  }

  async getRvBillingDateFieldHistory(subdivisionCode: string) {
    return this.rvBillingConfigRepo.getHistory(subdivisionCode);
  }

  async bulkCreateTransactions(
    billingPeriodId: string,
    transactions: {
      candidateId: string;
      billingCategory: BillingCategory;
      amount: number | string;
      divisionCode: string;
    }[],
  ) {
    await this.getPeriodById(billingPeriodId);

    const result = await this.executeInTransaction(async (tx) => {
      return Promise.all(
        transactions.map((t) =>
          this.billingTransactionRepo.create(
            {
              billingCategory: t.billingCategory,
              amount: new Prisma.Decimal(t.amount),
              divisionCode: t.divisionCode,
              candidate: { connect: { id: t.candidateId } },
              billingPeriod: { connect: { id: billingPeriodId } },
            },
            tx,
          ),
        ),
      );
    }, "billing.bulkCreateTransactions");

    this.billingAudit.bulkCreateTransactions({
      billingPeriodId,
      transactionCount: result.length,
    });

    return result;
  }
}