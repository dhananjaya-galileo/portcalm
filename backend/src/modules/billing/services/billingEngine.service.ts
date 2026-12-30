import { BillingCategory, Prisma } from "../../../../prisma/generated/prisma/client";
import { BaseService } from "../../../core/BaseService";
import { prisma } from "../../../lib/prisma";
import { Logger } from "../../../utils/logger";
import { BillingAuditService } from "./billing.audit.service";
import { computePayrollDates } from "../../../utils/date";

const logger = Logger.getInstance();
import { BillingPeriodRepository } from "../repository/billingPeriod.repository";
import { BillingTransactionRepository } from "../repository/billingTransaction.repository";
import { LandingEndorsementService } from "./rules/landingEndorsement.service";
import { ResidentVisaService } from "./rules/residentVisa.service";
import { OnboardingService } from "./rules/onboarding.service";
import { HRManagementFeeService } from "./rules/hrManagementFee.service";
import { BillingCandidate } from "./rules/landingEndorsement.service";
import { SubDivisionRvBillingConfigRepository } from "../repository/subDivisionRvBillingConfig.repository";
import { VisaPenaltyRepository } from "../../visa/repository/visaPenalty.repository";
import {
  RV_BILLING_DATE_FIELDS,
  DEFAULT_RV_BILLING_DATE_FIELD,
} from "../config/rvBillingDateFields.config";
import { toUTCDateOnly } from "../utils/rvpRemark.util";
// Report-locking feature disabled for now — not currently in use.
// import { LOCKED_REPORT_STATUSES, reportCategoryKey } from "../config/billingReportLock.config";

export interface BillingRunResult {
  billingPeriodId: string;
  billingMonth: string;
  created: number;
  skipped: number;
  errors: Array<{ candidateId: string; category: string; error: string }>;
  transactions: any[];
}

export interface BillingSummaryItem {
  category: BillingCategory;
  totalAmount: Prisma.Decimal | null;
  count: number;
}

/**
 * BillingEngineService
 *
 * Orchestrates all four billing rules for a given billing period.
 *
 * Process:
 *   FOR each active employee
 *     1. Evaluate Landing Endorsement (LEP)
 *     2. Evaluate Resident Visa (RVP)
 *     3. Evaluate Onboarding (ONB)
 *     4. Evaluate HR Management Fee (HRM)
 *   END FOR
 *
 * Duplicate prevention is handled by the unique constraint on
 * (employeeId, billingPeriodId, billingCategory). P2002 errors are caught
 * and counted as skipped.
 */
// Unified shape passed to all four billing rules
interface BillingEntity {
  id: string;
  fullName?: string | null;
  email?: string | null;
  nicOrPassport: string;
  isExpat: boolean;
  divisionCode: string;
  subdivisionCode?: string | null;
  commencementDate: Date;
  dateOfInactive: Date | null;
  // Candidate.visaImmigration (CandidateVisaImmigration) — no payment-date column, LEP/health-check only
  visaImmigration: {
    id: string;
    relationWithCandidate: string | null;
    landingEndorsementIssuedDate: Date | null;
    residenceVisaIssuedDate: Date | null;
    healthCheckAppointment: Date | null;
    // LE re-endorsement history — LEP rule checks these dates too, since the current visa's
    // landingEndorsementIssuedDate gets overwritten on re-endorsement.
    leHistories: { leIssueDate: Date }[];
  }[];
  // RVP rule looks at entity.employees.visaImmigration (SELF + dependents) — EmployeeVisaImmigration
  employees: {
    id: string;
    fullName?: string | null;
    nicOrPassport: string;
    isExpat: boolean;
    divisionCode: string;
    commencementDate: Date;
    joiningDate: Date | null;
    groupDateOfJoin: Date | null;
    isInternalTransfer: boolean;
    transferHistory: { fromSubdivisionCode: string | null; previousInactiveDate: Date | null }[];
    dateOfInactive: Date | null;
    visaImmigration: {
      id: string;
      relationWithCandidate: string | null;
      landingEndorsementIssuedDate: Date | null;
      residenceVisaIssuedDate: Date | null;
      residenceVisaPaymentDate: Date | null;
      healthCheckAppointment: Date | null;
      healthCheckPassedDate: Date | null;
      // Oldest EmployeeHealthCheckHistory record (if any) — ONB rule prefers this over
      // the current healthCheckPassedDate when history exists.
      healthCheckHistories: { healthCheckPassedDate: Date | null }[];
      // RV renewal history — RVP rule checks these dates too, since the current visa's
      // date fields get overwritten on renewal.
      previousResidenceVisas: { issuedDate: Date; visaPaymentDate: Date | null }[];
      // LE re-endorsement history — LEP rule checks these dates too, since the current visa's
      // landingEndorsementIssuedDate gets overwritten on re-endorsement.
      leHistories: { leIssueDate: Date }[];
    }[];
  } | null;
  _source: "candidate" | "employee";
  // When a candidate is linked to an employee, track the candidate ID so stale
  // candidateId-based transactions from prior runs can be cleaned up.
  linkedCandidateId?: string;
}

export class BillingEngineService extends BaseService {
  private billingPeriodRepo = new BillingPeriodRepository();
  private billingTransactionRepo = new BillingTransactionRepository();
  private billingAudit = new BillingAuditService();

  private lepService = new LandingEndorsementService();
  private rvpService = new ResidentVisaService();
  private onboardingService = new OnboardingService();
  private hrmService = new HRManagementFeeService();
  private rvBillingConfigRepo = new SubDivisionRvBillingConfigRepository();
  private visaPenaltyRepo = new VisaPenaltyRepository();

  // When penalties charged in a run are recorded as billed. Today for now — switch to the
  // billing date the super admin sets on the period once that field is available.
  private resolvePenaltyBilledAt(): Date {
    return new Date();
  }

  // Balance period penalties are reported in the period their billed date (or, while
  // unbilled, created date) falls in — so the billed date is kept inside this period
  // even when the run happens after it ended.
  private resolveBalancePeriodBilledAt(startDate: Date, endDate: Date): Date {
    const now = this.resolvePenaltyBilledAt();
    if (now < startDate) return startDate;
    if (now > endDate) return endDate;
    return now;
  }

  // Visa holders with a balance period penalty in this period (billing.service.ts shows it as
  // "Penalty Only"). `endDate` is date-only, so the whole last day is covered.
  private async loadBalancePeriodPenalties(startDate: Date, endDate: Date) {
    const to = new Date(toUTCDateOnly(endDate) + 24 * 60 * 60 * 1000);
    return this.visaPenaltyRepo.findBalancePeriodPenaltiesForPeriod(startDate, to);
  }

  // Adds an RVP row (no RV fee) for each of the entity's visa holders that has a balance
  // period penalty this period but no RV billed, so the penalty reaches the RVP report.
  private addBalancePeriodPenaltyRows(entity: BillingEntity, candidates: BillingCandidate[], penaltyVisaIds: Set<string>) {
    for (const visa of entity.employees?.visaImmigration ?? []) {
      if (!penaltyVisaIds.has(visa.id)) continue;
      // Same rule as ResidentVisaService: no relation counts as SELF
      const dependentVisaImmigrationId = (visa.relationWithCandidate ?? "SELF") === "SELF" ? "" : visa.id;
      const hasRvpRow = candidates.some(
        (bc) => bc.category === BillingCategory.RVP && bc.dependentVisaImmigrationId === dependentVisaImmigrationId,
      );
      if (!hasRvpRow) candidates.push({ category: BillingCategory.RVP, amount: 0, dependentVisaImmigrationId });
    }
  }

  // ─── Run Billing ───────────────────────────────────────────────────────────

  async runBilling(billingPeriodId: string): Promise<BillingRunResult> {
    // 1. Load and validate billing period
    const period = await this.billingPeriodRepo.findById(billingPeriodId);
    this.ensureExists(period, "Billing period not found");

    const startDate = period!.startDate;
    const endDate = period!.endDate;

    logger.info(
      `[BillingEngine] Starting run for period: ${period!.billingMonth} ` +
      `(${startDate.toISOString().slice(0, 10)} → ${endDate.toISOString().slice(0, 10)})`,
    );

    // 2-3. Load the unified entity set: every Employee (HRM/RVP/ONB source) plus
    // any Candidate with no linked Employee yet (LEP-only source).
    const entities = await this.loadBillingEntities();

    // 4. Load fee structures for all division codes in the unified set
    const divisionCodes = [...new Set(entities.map((e) => e.divisionCode))];
    const feeMap = await this.loadFeeStructures(divisionCodes);

    // 4a. Load payroll cycle start dates for HRM check 3 (payroll cycle cutoff per subdivision)
    // Derived from endDate (not the free-text billingMonth field, whose format is not guaranteed)
    const billingYear = endDate.getUTCFullYear();
    const billingMonthNum = endDate.getUTCMonth() + 1;
    const payrollCycles = await prisma.payrollCycle.findMany({
      where: { month: billingMonthNum, year: billingYear },
      select: { subdivisionCode: true, startDate: true, endDate: true },
    });
    const payrollCycleMap = new Map<string, { start: Date | null; end: Date | null }>();
    for (const pc of payrollCycles) {
      payrollCycleMap.set(pc.subdivisionCode, {
        start: pc.startDate ?? null,
        end: pc.endDate ?? null,
      });
    }

    // Fallback: for subdivisions with no PayrollCycle record this month,
    // compute startDate from the SubDivisions template (cycleStartDay/cycleEndDay).
    // Also include internal-transfer "from" subdivision codes so their payroll cycle
    // (needed for HRM's previous-subdivision attribution check) is available too.
    const allSubdivisionCodes = [
      ...new Set([
        ...entities.map((e) => e.subdivisionCode),
        ...entities.flatMap((e) => e.employees?.transferHistory.map((t) => t.fromSubdivisionCode) ?? []),
      ].filter(Boolean)),
    ] as string[];

    // RV billing date source is resolved per subdivision, anchored on this period's endDate —
    // so re-running/previewing a past period always resolves the field that was actually in
    // effect back then, even if a subdivision has since switched.
    const rvDateFieldMap = await this.rvBillingConfigRepo.findEffectiveForPeriod(allSubdivisionCodes, endDate);

    // Report-locking feature disabled for now — not currently in use.
    // const lockedReports = await prisma.billingReport.findMany({
    //   where: { billingPeriodId, status: { in: LOCKED_REPORT_STATUSES } },
    //   select: { subdivisionCode: true, billingCategory: true },
    // });
    // const lockedCategoryKeys = new Set(
    //   lockedReports.map((r) => reportCategoryKey(r.subdivisionCode, r.billingCategory)),
    // );
    // if (lockedCategoryKeys.size > 0) {
    //   logger.info(`[BillingEngine] ${lockedCategoryKeys.size} (subdivision, category) combo(s) are APPROVED and locked for this run — skipping recompute for those.`);
    // }

    const missingCodes = allSubdivisionCodes.filter((code) => !payrollCycleMap.has(code));
    if (missingCodes.length > 0) {
      const subdivisions = await prisma.subDivisions.findMany({
        where: { lobCode: { in: missingCodes }, cycleStartDay: { not: null }, cycleEndDay: { not: null } },
        select: { lobCode: true, cycleStartDay: true, cycleEndDay: true },
      });
      for (const sd of subdivisions) {
        const { startDate: computedStart, endDate: computedEnd } = computePayrollDates(billingMonthNum, billingYear, sd.cycleStartDay, sd.cycleEndDay);
        payrollCycleMap.set(sd.lobCode, { start: computedStart, end: computedEnd });
        logger.info(`[BillingEngine] Payroll cycle fallback: ${sd.lobCode} → computedStart=${computedStart.toISOString().slice(0, 10)} | computedEnd=${computedEnd.toISOString().slice(0, 10)}`);
      }
    }

    // 4b. Build settled employee ID set for HRM check 4 (final salary already processed)
    // Source A: EmployeeDiscontinuation.isFinalSalarySettled = true
    const settledDiscontinuations = await prisma.employeeDiscontinuation.findMany({
      where: { isFinalSalarySettled: true },
      select: { employeeId: true },
    });
    // Source B: inactive employees already paid in a previous PAID payroll cycle
    const paidPriorPayrolls = await prisma.payroll.findMany({
      where: {
        employee: { dateOfInactive: { not: null } },
        cycle: { status: "PAID", endDate: { lt: startDate } },
      },
      select: { employeeId: true },
    });
    const settledEmployeeIds = new Set<string>([
      ...settledDiscontinuations.map((d) => d.employeeId),
      ...paidPriorPayrolls.map((p) => p.employeeId),
    ]);

    // 5. Evaluate rules for each entity and insert transactions
    const result: BillingRunResult = {
      billingPeriodId,
      billingMonth: period!.billingMonth,
      created: 0,
      skipped: 0,
      errors: [],
      transactions: [],
    };

    // Visa records (EmployeeVisaImmigration ids) that got an RVP row this run — their
    // ACTIVE penalties are charged once all entities are processed.
    const rvpBilledVisaIds = new Set<string>();

    const balancePeriodPenalties = await this.loadBalancePeriodPenalties(startDate, endDate);
    const balancePeriodVisaIds = new Set(balancePeriodPenalties.map((p) => p.visaImmigrationId));

    const processEntity = async (entity: BillingEntity): Promise<void> => {
      const feeStructure = feeMap[entity.divisionCode] ?? null;
      const payrollCycle = entity.subdivisionCode
        ? (payrollCycleMap.get(entity.subdivisionCode) ?? null)
        : null;
      const payrollCycleStart = payrollCycle?.start ?? null;
      const payrollCycleEnd = payrollCycle?.end ?? null;
      const isFinalSalarySettled = settledEmployeeIds.has(entity.id);
      const rvDateField = rvDateFieldMap.get(entity.subdivisionCode ?? "") ?? DEFAULT_RV_BILLING_DATE_FIELD;
      const entitySubdivisionCode = entity.subdivisionCode ?? "";

      const rawBillingCandidates: BillingCandidate[] = [
        ...this.lepService.evaluate(entity, startDate, endDate, feeStructure),
        ...this.rvpService.evaluate(entity, startDate, endDate, feeStructure, rvDateField),
        ...this.onboardingService.evaluate(entity, startDate, endDate, feeStructure),
        ...this.hrmService.evaluate(entity, startDate, endDate, feeStructure, payrollCycleStart, isFinalSalarySettled, payrollCycleEnd, payrollCycleMap),
      ];
      this.addBalancePeriodPenaltyRows(entity, rawBillingCandidates, balancePeriodVisaIds);

      // Report-locking feature disabled for now — not currently in use.
      // const billingCandidates = rawBillingCandidates.filter(
      //   (bc) => !lockedCategoryKeys.has(reportCategoryKey(entitySubdivisionCode, bc.category)),
      // );
      const billingCandidates = rawBillingCandidates;

      // Group by (category, dependentVisaImmigrationId) — one BillingTransaction row per
      // person per category, so a dependent can be billed (and shown on reports)
      // independently of whether the entity's own SELF visa qualifies this period.
      interface PersonGroup { category: BillingCategory; dependentVisaImmigrationId: string; amount: number; subdivisionCode: string | null }
      const personGroups = new Map<string, PersonGroup>();
      for (const bc of billingCandidates) {
        const key = `${bc.category}::${bc.dependentVisaImmigrationId}`;
        const existing = personGroups.get(key);
        // A rule can override which subdivision this row bills against (e.g. HRM's
        // internal-transfer attribution); otherwise fall back to the entity's own.
        const subdivisionCode = bc.subdivisionCode !== undefined ? bc.subdivisionCode : (entity.subdivisionCode ?? null);
        if (existing) existing.amount += bc.amount;
        else personGroups.set(key, { category: bc.category, dependentVisaImmigrationId: bc.dependentVisaImmigrationId, amount: bc.amount, subdivisionCode });
      }

      // Category-level totals — used only for the audit log summary below.
      const categoryTotals = new Map<BillingCategory, number>();
      for (const bc of billingCandidates) {
        categoryTotals.set(bc.category, (categoryTotals.get(bc.category) ?? 0) + bc.amount);
      }

      for (const { category, dependentVisaImmigrationId, amount, subdivisionCode } of personGroups.values()) {
        try {
          const decimalAmount = new Prisma.Decimal(amount);

          if (entity._source === "candidate") {
            await prisma.billingTransaction.upsert({
              where: {
                candidateId_dependentVisaImmigrationId_billingPeriodId_billingCategory: {
                  candidateId: entity.id,
                  dependentVisaImmigrationId,
                  billingPeriodId,
                  billingCategory: category,
                },
              },
              create: {
                billingCategory: category,
                amount: decimalAmount,
                divisionCode: entity.divisionCode,
                subdivisionCode,
                candidateId: entity.id,
                dependentVisaImmigrationId,
                billingPeriodId,
              },
              update: {
                amount: decimalAmount,
                divisionCode: entity.divisionCode,
                subdivisionCode,
              },
            });
          } else {
            await prisma.billingTransaction.upsert({
              where: {
                employeeId_dependentVisaImmigrationId_billingPeriodId_billingCategory: {
                  employeeId: entity.id,
                  dependentVisaImmigrationId,
                  billingPeriodId,
                  billingCategory: category,
                },
              },
              create: {
                billingCategory: category,
                amount: decimalAmount,
                divisionCode: entity.divisionCode,
                subdivisionCode,
                employeeId: entity.id,
                dependentVisaImmigrationId,
                billingPeriodId,
              },
              update: {
                amount: decimalAmount,
                divisionCode: entity.divisionCode,
                subdivisionCode,
              },
            });
          }

          if (category === BillingCategory.RVP) {
            // "" = the SELF row (same rule as ResidentVisaService: no relation counts as SELF)
            const visaIds = dependentVisaImmigrationId
              ? [dependentVisaImmigrationId]
              : (entity.employees?.visaImmigration ?? [])
                .filter((v) => (v.relationWithCandidate ?? "SELF") === "SELF")
                .map((v) => v.id);
            visaIds.forEach((id) => rvpBilledVisaIds.add(id));
          }

          result.created++;
        } catch (err: any) {
          result.errors.push({
            candidateId: entity.id,
            category,
            error: err?.message ?? "Unknown error",
          });
          logger.error(`[BillingEngine] Error: ${entity.id} | ${category} | dependent=${dependentVisaImmigrationId || "SELF"}`, err);
        }
      }

      // Log one audit entry per entity showing all categories billed this run
      if (categoryTotals.size > 0) {
        const visaRecords = entity.visaImmigration ?? [];
        const empVisaRecords = entity.employees?.visaImmigration ?? [];
        this.billingAudit.engineEntityBilled({
          billingPeriodId,
          candidateId: entity._source === "candidate" ? entity.id : (entity.linkedCandidateId ?? null),
          employeeId: entity._source === "employee" ? entity.id : null,
          fullName: entity.fullName ?? null,
          email: entity.email ?? null,
          nicOrPassport: entity.nicOrPassport,
          divisionCode: entity.divisionCode,
          subdivisionCode: entity.subdivisionCode ?? null,
          categories: [...categoryTotals.entries()].map(([category, amount]) => ({ category, amount })),
          billingDates: {
            commencementDate: entity.commencementDate,
            leIssuedDates: visaRecords
              .filter((v) => v.landingEndorsementIssuedDate)
              .map((v) => ({ relation: v.relationWithCandidate ?? "SELF", date: v.landingEndorsementIssuedDate })),
            rvIssuedDates: empVisaRecords
              .map((v) => {
                const date = RV_BILLING_DATE_FIELDS[rvDateField]?.(v) ?? null;
                return date ? { relation: v.relationWithCandidate ?? "SELF", date, dateFieldUsed: rvDateField } : null;
              })
              .filter((r): r is NonNullable<typeof r> => r !== null),
            healthCheckAppointment: visaRecords[0]?.healthCheckAppointment ?? null,
          },
        });
      }

      // Remove stale transactions — for (category, dependent) pairs this entity no longer
      // qualifies for (e.g. commencementDate/dateOfInactive changed, or a dependent's own
      // visa date moved out of range since the previous billing run).
      const validKeys = new Set(personGroups.keys());
      const pruneStale = async (where: { candidateId?: string; employeeId?: string }) => {
        const existingRows = await prisma.billingTransaction.findMany({
          where: { ...where, billingPeriodId },
          select: { id: true, billingCategory: true, dependentVisaImmigrationId: true },
        });
        const staleIds = existingRows
          // Report-locking feature disabled for now — not currently in use.
          // .filter((r) => !lockedCategoryKeys.has(reportCategoryKey(entitySubdivisionCode, r.billingCategory)))
          .filter((r) => !validKeys.has(`${r.billingCategory}::${r.dependentVisaImmigrationId}`))
          .map((r) => r.id);
        if (staleIds.length > 0) {
          await prisma.billingTransaction.deleteMany({ where: { id: { in: staleIds } } });
        }
      };

      if (entity._source === "candidate") {
        await pruneStale({ candidateId: entity.id });
      } else {
        await pruneStale({ employeeId: entity.id });
        // Also clean up any old transactions created when this entity was still
        // processed as a candidate (before the employee record was linked). `validKeys`
        // was computed for the employeeId-side run, so it cannot be reused here — every
        // (category, dependent) key this entity qualifies for now already exists as an
        // employeeId row (just written above), so any candidateId row sharing that same
        // key is a confirmed duplicate of it. Rows with no employeeId counterpart (e.g.
        // a manually added one-off transaction) are left untouched.
        if (entity.linkedCandidateId) {
          const employeeSideRows = await prisma.billingTransaction.findMany({
            where: { employeeId: entity.id, billingPeriodId },
            select: { billingCategory: true, dependentVisaImmigrationId: true },
          });
          const employeeSideKeys = new Set(
            employeeSideRows.map((r) => `${r.billingCategory}::${r.dependentVisaImmigrationId}`),
          );
          const candidateSideRows = await prisma.billingTransaction.findMany({
            where: { candidateId: entity.linkedCandidateId, billingPeriodId },
            select: { id: true, billingCategory: true, dependentVisaImmigrationId: true },
          });
          const duplicateIds = candidateSideRows
            // Report-locking feature disabled for now — not currently in use.
            // .filter((r) => !lockedCategoryKeys.has(reportCategoryKey(entitySubdivisionCode, r.billingCategory)))
            .filter((r) => employeeSideKeys.has(`${r.billingCategory}::${r.dependentVisaImmigrationId}`))
            .map((r) => r.id);
          if (duplicateIds.length > 0) {
            await prisma.billingTransaction.deleteMany({ where: { id: { in: duplicateIds } } });
          }
        }
      }
    };

    // Process entities concurrently in chunks to avoid overwhelming the DB connection pool
    const CHUNK_SIZE = 20;
    for (let i = 0; i < entities.length; i += CHUNK_SIZE) {
      await Promise.all(entities.slice(i, i + CHUNK_SIZE).map(processEntity));
    }

    // 6. Charge the ACTIVE, unbilled penalties of everyone billed for RVP this run. Already
    // CHARGED penalties are kept as they are on regeneration. This period's balance period
    // penalties go first so their billed date stays inside the period.
    const chargedBalancePeriod = await this.visaPenaltyRepo.chargePenaltiesByIds(
      balancePeriodPenalties
        .filter((p) => p.status === "ACTIVE" && rvpBilledVisaIds.has(p.visaImmigrationId))
        .map((p) => p.id),
      this.resolveBalancePeriodBilledAt(startDate, endDate),
    );
    const chargedPenalties = chargedBalancePeriod + await this.visaPenaltyRepo.chargeActivePenaltiesForVisas(
      [...rvpBilledVisaIds],
      this.resolvePenaltyBilledAt(),
    );
    if (chargedPenalties > 0) {
      logger.info(`[BillingEngine] Charged ${chargedPenalties} visa penalt${chargedPenalties === 1 ? "y" : "ies"}`);
    }

    logger.info(
      `[BillingEngine] Done — created: ${result.created}, skipped: ${result.skipped}, errors: ${result.errors.length}`,
    );

    this.billingAudit.engineRun(result);

    return result;
  }

  // ─── Preview Billing (dry-run, no DB writes) ──────────────────────────────

  /**
   * Calculates what billing WOULD be generated for the given date range.
   * Does NOT create BillingPeriod or BillingTransaction records.
   * Returns a grouped summary by (divisionCode × billingCategory).
   */
  async previewBilling(startDate: Date, endDate: Date) {
    const billingMonth = `${endDate.getUTCFullYear()}-${String(endDate.getUTCMonth() + 1).padStart(2, "0")}`;

    // Load entities (same logic as runBilling)
    const entities = await this.loadBillingEntities();

    const divisionCodes = [...new Set(entities.map((e) => e.divisionCode))];
    const feeMap = await this.loadFeeStructures(divisionCodes);

    // Load payroll cycle start dates for HRM check 3
    const previewYear = endDate.getUTCFullYear();
    const previewMonth = endDate.getUTCMonth() + 1;
    const previewPayrollCycles = await prisma.payrollCycle.findMany({
      where: { month: previewMonth, year: previewYear },
      select: { subdivisionCode: true, startDate: true, endDate: true },
    });
    const previewPayrollCycleMap = new Map<string, { start: Date | null; end: Date | null }>();
    for (const pc of previewPayrollCycles) {
      previewPayrollCycleMap.set(pc.subdivisionCode, {
        start: pc.startDate ?? null,
        end: pc.endDate ?? null,
      });
    }

    // Fallback: compute startDate from SubDivisions template for missing subdivisions
    // Also include internal-transfer "from" subdivision codes so their payroll cycle
    // (needed for HRM's previous-subdivision attribution check) is available too.
    const previewAllSubdivisionCodes = [
      ...new Set([
        ...entities.map((e) => e.subdivisionCode),
        ...entities.flatMap((e) => e.employees?.transferHistory.map((t) => t.fromSubdivisionCode) ?? []),
      ].filter(Boolean)),
    ] as string[];
    const previewRvDateFieldMap = await this.rvBillingConfigRepo.findEffectiveForPeriod(previewAllSubdivisionCodes, endDate);
    const previewMissingCodes = previewAllSubdivisionCodes.filter((code) => !previewPayrollCycleMap.has(code));
    if (previewMissingCodes.length > 0) {
      const previewSubdivisions = await prisma.subDivisions.findMany({
        where: { lobCode: { in: previewMissingCodes }, cycleStartDay: { not: null }, cycleEndDay: { not: null } },
        select: { lobCode: true, cycleStartDay: true, cycleEndDay: true },
      });
      for (const sd of previewSubdivisions) {
        const { startDate: computedStart, endDate: computedEnd } = computePayrollDates(previewMonth, previewYear, sd.cycleStartDay, sd.cycleEndDay);
        previewPayrollCycleMap.set(sd.lobCode, { start: computedStart, end: computedEnd });
      }
    }

    // Load settled employee IDs for HRM check 4
    const previewSettledDiscontinuations = await prisma.employeeDiscontinuation.findMany({
      where: { isFinalSalarySettled: true },
      select: { employeeId: true },
    });
    const previewPaidPriorPayrolls = await prisma.payroll.findMany({
      where: {
        employee: { dateOfInactive: { not: null } },
        cycle: { status: "PAID", endDate: { lt: startDate } },
      },
      select: { employeeId: true },
    });
    const previewSettledEmployeeIds = new Set<string>([
      ...previewSettledDiscontinuations.map((d) => d.employeeId),
      ...previewPaidPriorPayrolls.map((p) => p.employeeId),
    ]);

    const previewBalancePeriodVisaIds = new Set(
      (await this.loadBalancePeriodPenalties(startDate, endDate)).map((p) => p.visaImmigrationId),
    );

    // Aggregate by (divisionCode × billingCategory) — no DB writes
    type GroupKey = string;
    const groups: Record<GroupKey, { divisionCode: string; billingCategory: string; entityCount: number; totalAmount: number }> = {};

    for (const entity of entities) {
      const feeStructure = feeMap[entity.divisionCode] ?? null;
      const previewPayrollCycle = entity.subdivisionCode
        ? (previewPayrollCycleMap.get(entity.subdivisionCode) ?? null)
        : null;
      const payrollCycleStart = previewPayrollCycle?.start ?? null;
      const payrollCycleEnd = previewPayrollCycle?.end ?? null;
      const isFinalSalarySettled = previewSettledEmployeeIds.has(entity.id);
      const rvDateField = previewRvDateFieldMap.get(entity.subdivisionCode ?? "") ?? DEFAULT_RV_BILLING_DATE_FIELD;
      const rawItems: BillingCandidate[] = [
        ...this.lepService.evaluate(entity, startDate, endDate, feeStructure),
        ...this.rvpService.evaluate(entity, startDate, endDate, feeStructure, rvDateField),
        ...this.onboardingService.evaluate(entity, startDate, endDate, feeStructure),
        ...this.hrmService.evaluate(entity, startDate, endDate, feeStructure, payrollCycleStart, isFinalSalarySettled, payrollCycleEnd, previewPayrollCycleMap),
      ];
      this.addBalancePeriodPenaltyRows(entity, rawItems, previewBalancePeriodVisaIds);
      // Group by category per entity — LEP/RVP may have SELF + dependents
      const categoryTotals = new Map<string, number>();
      for (const item of rawItems) {
        categoryTotals.set(item.category, (categoryTotals.get(item.category) ?? 0) + item.amount);
      }
      for (const [category, totalAmount] of categoryTotals.entries()) {
        const key = `${entity.divisionCode}||${category}`;
        if (!groups[key]) {
          groups[key] = { divisionCode: entity.divisionCode, billingCategory: category, entityCount: 0, totalAmount: 0 };
        }
        groups[key].entityCount++;
        groups[key].totalAmount += totalAmount;
      }
    }

    const rows = Object.values(groups).sort((a, b) =>
      a.divisionCode.localeCompare(b.divisionCode) || a.billingCategory.localeCompare(b.billingCategory),
    );

    const grandTotal = rows.reduce((sum, r) => sum + r.totalAmount, 0);
    const totalEntities = new Set(
      entities.filter((e) => {
        const feeStructure = feeMap[e.divisionCode] ?? null;
        const previewCycle = e.subdivisionCode
          ? (previewPayrollCycleMap.get(e.subdivisionCode) ?? null)
          : null;
        const cycleStart = previewCycle?.start ?? null;
        const cycleEnd = previewCycle?.end ?? null;
        const settled = previewSettledEmployeeIds.has(e.id);
        const rvDateField = previewRvDateFieldMap.get(e.subdivisionCode ?? "") ?? DEFAULT_RV_BILLING_DATE_FIELD;
        const items = [
          ...this.lepService.evaluate(e, startDate, endDate, feeStructure),
          ...this.rvpService.evaluate(e, startDate, endDate, feeStructure, rvDateField),
          ...this.onboardingService.evaluate(e, startDate, endDate, feeStructure),
          ...this.hrmService.evaluate(e, startDate, endDate, feeStructure, cycleStart, settled, cycleEnd, previewPayrollCycleMap),
        ];
        this.addBalancePeriodPenaltyRows(e, items, previewBalancePeriodVisaIds);
        return items.length > 0;
      }),
    ).size;

    return { billingMonth, startDate, endDate, totalEntities, grandTotal, rows };
  }

  // ─── Generate Billing by Date Range ───────────────────────────────────────

  /**
   * Finds or creates a BillingPeriod for the given date range, then runs billing.
   * billingMonth is auto-derived from startDate as "YYYY-MM".
   */
  async generateBillingByDateRange(
    startDate: Date,
    endDate: Date,
  ): Promise<BillingRunResult & { billingPeriodCreated: boolean }> {
    const billingMonth = `${endDate.getUTCFullYear()}-${String(endDate.getUTCMonth() + 1).padStart(2, "0")}`;

    // Find existing period matching the exact date range, or create one
    let period = await prisma.billingPeriod.findFirst({
      where: { startDate, endDate },
    });

    let billingPeriodCreated = false;
    if (!period) {
      period = await prisma.billingPeriod.create({
        data: { startDate, endDate, billingMonth },
      });
      billingPeriodCreated = true;
    }

    const result = await this.runBilling(period.id);

    this.billingAudit.engineGenerateByDate({
      billingPeriodId: period.id,
      billingMonth: result.billingMonth,
      billingPeriodCreated,
      startDate,
      endDate,
      transactionsCreated: result.created,
      transactionsSkipped: result.skipped,
      errorCount: result.errors.length,
    });

    return { ...result, billingPeriodCreated };
  }

  // ─── Summary ───────────────────────────────────────────────────────────────

  async getSummary(billingPeriodId?: string): Promise<BillingSummaryItem[]> {
    const where: Prisma.BillingTransactionWhereInput = billingPeriodId
      ? { billingPeriodId }
      : {};

    const grouped = await prisma.billingTransaction.groupBy({
      by: ["billingCategory"],
      where,
      _sum: { amount: true },
      _count: { id: true },
    });

    return grouped.map((g) => ({
      category: g.billingCategory,
      totalAmount: g._sum.amount,
      count: g._count.id,
    }));
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  /**
   * Loads the unified billing entity set.
   *
   * RVP/ONB/HRM only ever evaluate a linked Employee record (they bail out immediately
   * if `entity.employees` is null), so they're sourced directly from every Employee row —
   * linked or standalone. This avoids the old Candidate/Employee dedup-by-nicOrPassport
   * step, which silently dropped a standalone Employee whenever its nicOrPassport happened
   * to match a Candidate's, even if the two rows were never actually linked.
   *
   * LEP can additionally fire for a Candidate that hasn't been converted into an Employee
   * yet, so Candidates with no linked Employee are included as separate, employee-less
   * entities.
   */
  private async loadBillingEntities(): Promise<BillingEntity[]> {
    const [employees, unlinkedCandidates] = await Promise.all([
      prisma.employee.findMany({
        where: { isDeleted: false },
        select: {
          id: true,
          fullName: true,
          email: true,
          nicOrPassport: true,
          isExpat: true,
          divisionCode: true,
          subdivisionCode: true,
          commencementDate: true,
          joiningDate: true,
          groupDateOfJoin: true,
          dateOfInactive: true,
          candidateId: true,
          // Multiple transfer rows can exist per employee; the oldest one holds the
          // authoritative original groupDateOfJoin. HRM attribution walks them oldest-first
          // and bills to the first "from" subdivision whose cycle ended by previousInactiveDate.
          internalTransfers: {
            select: { groupDateOfJoin: true, fromSubdivisionCode: true, previousInactiveDate: true },
            orderBy: { createdAt: "asc" },
          },
          visaImmigration: {
            select: {
              id: true,
              relationWithCandidate: true,
              landingEndorsementIssuedDate: true,
              residenceVisaIssuedDate: true,
              residenceVisaPaymentDate: true,
              healthCheckAppointment: true,
              healthCheckPassedDate: true,
              // Oldest historical health-check-passed date, when one was recorded.
              healthCheckHistories: {
                where: { healthCheckPassedDate: { not: null } },
                select: { healthCheckPassedDate: true },
                orderBy: { healthCheckPassedDate: "asc" },
                take: 1,
              },
              previousResidenceVisas: {
                select: { issuedDate: true, visaPaymentDate: true },
              },
              leHistories: {
                select: { leIssueDate: true },
              },
            },
            orderBy: { createdAt: "desc" },
          },
        },
      }),
      prisma.candidate.findMany({
        where: { isDeleted: false, employees: null },
        select: {
          id: true,
          fullName: true,
          email: true,
          nicOrPassport: true,
          isExpat: true,
          divisionCode: true,
          subdivisionCode: true,
          commencementDate: true,
          visaImmigration: {
            select: {
              id: true,
              relationWithCandidate: true,
              landingEndorsementIssuedDate: true,
              residenceVisaIssuedDate: true,
              healthCheckAppointment: true,
              leHistories: {
                select: { leIssueDate: true },
              },
            },
            orderBy: { createdAt: "desc" },
          },
        },
      }),
    ]);

    logger.info(
      `[BillingEngine] Loaded ${employees.length} employees, ${unlinkedCandidates.length} unlinked candidates`,
    );

    const entities: BillingEntity[] = employees.map((emp) => {
      const { internalTransfers, ...empRest } = emp;
      const oldestTransfer = internalTransfers[0];
      return {
        id: emp.id,
        fullName: emp.fullName ?? null,
        email: emp.email ?? null,
        nicOrPassport: emp.nicOrPassport,
        isExpat: emp.isExpat,
        divisionCode: emp.divisionCode,
        subdivisionCode: emp.subdivisionCode ?? null,
        commencementDate: emp.commencementDate,
        dateOfInactive: emp.dateOfInactive ?? null,
        visaImmigration: emp.visaImmigration,
        employees: {
          ...empRest,
          groupDateOfJoin: oldestTransfer?.groupDateOfJoin ?? emp.groupDateOfJoin,
          isInternalTransfer: internalTransfers.length > 0,
          transferHistory: internalTransfers.map((t) => ({
            fromSubdivisionCode: t.fromSubdivisionCode ?? null,
            previousInactiveDate: t.previousInactiveDate ?? null,
          })),
        },
        _source: "employee" as const,
        linkedCandidateId: emp.candidateId ?? undefined,
      };
    });

    for (const c of unlinkedCandidates) {
      entities.push({
        id: c.id,
        fullName: c.fullName ?? null,
        email: c.email ?? null,
        nicOrPassport: c.nicOrPassport,
        isExpat: c.isExpat,
        divisionCode: c.divisionCode,
        subdivisionCode: c.subdivisionCode ?? null,
        commencementDate: c.commencementDate,
        dateOfInactive: null,
        visaImmigration: c.visaImmigration,
        employees: null,
        _source: "candidate",
        linkedCandidateId: undefined,
      });
    }

    return entities;
  }

  /**
   * Loads DivisionsFeeStructure for all divisions keyed by divisionCode (productCode).
   */
  private async loadFeeStructures(
    divisionCodes: string[],
  ): Promise<Record<string, any>> {
    const feeStructures = await prisma.divisionsFeeStructure.findMany({
      where: {
        division: {
          productCode: { in: divisionCodes },
        },
      },
      include: {
        division: {
          select: { productCode: true },
        },
      },
    });

    const map: Record<string, any> = {};
    for (const fs of feeStructures) {
      map[fs.division.productCode] = {
        localEmployeeFees: fs.localEmployeeFees,
        expatEmployeeFees: fs.expatEmployeeFees,
      };
    }

    return map;
  }
}