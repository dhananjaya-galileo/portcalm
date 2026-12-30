import { BillingCategory } from "../../../../prisma/generated/prisma/client";
import { requestContext } from "../../../context/requestContext";
import { ENV } from "../../../config/env";
import { billingAuditLogQueueService } from "../../../services/queues/billingAuditLogQueue.service";
import { billingAuditOutboxService } from "./billingAuditOutbox.service";
import { Logger } from "../../../utils/logger";

const logger = Logger.getInstance();

interface SaveParams {
  action: string;
  entity: string;
  entityId?: string | null;
  billingPeriodId?: string | null;
  divisionCode?: string | null;
  subdivisionCode?: string | null;
  billingCategory?: string | null;
  entityEmail?: string | null;
  candidateId?: string | null;
  employeeId?: string | null;
  amount?: number | string | null;
  before?: unknown;
  after?: unknown;
}

export class BillingAuditService {
  private save(params: SaveParams) {
    const store = requestContext.getStore();
    const base = {
      userId: store?.user?.id ?? null,
      userEmail: store?.user?.email ?? null,
      role: store?.user?.role ?? null,
      action: params.action,
      entity: params.entity,
      entityId: params.entityId ?? null,
      billingPeriodId: params.billingPeriodId ?? null,
      divisionCode: params.divisionCode ?? null,
      subdivisionCode: params.subdivisionCode ?? null,
      billingCategory: params.billingCategory ?? null,
      entityEmail: params.entityEmail ?? null,
      candidateId: params.candidateId ?? null,
      employeeId: params.employeeId ?? null,
      before: (params.before as any) ?? undefined,
      after: (params.after as any) ?? undefined,
      ipAddress: store?.ip ?? null,
      requestPath: store?.path ?? null,
      method: store?.method ?? null,
      // Captured now (the real event time) — the write itself happens later,
      // on the queue worker, and must not be stamped with whenever that runs.
      createdAt: new Date(),
    };

    const storage = ENV.AUDIT_LOG_STORAGE;
    const payload =
      storage === "mongo"
        ? { ...base, amount: params.amount != null ? Number(params.amount) : null }
        : { ...base, amount: params.amount != null ? String(params.amount) : null };

    billingAuditLogQueueService
      .enqueue({ storage, payload })
      .catch(async (err: unknown) => {
        // payload (before/after can hold NIC/passport/bank fields) deliberately
        // excluded from the log — only identifiers go to log output.
        const ids = {
          entity: payload.entity,
          action: payload.action,
          billingPeriodId: payload.billingPeriodId,
        };
        try {
          // Keep the entry in the main database; the billing audit worker sends it on later.
          await billingAuditOutboxService.record({ storage, payload });
          logger.warn("[BillingAudit] Failed to enqueue audit entry — saved to the outbox", { ...ids, error: err });
        } catch (outboxErr: unknown) {
          logger.error("[BillingAudit] Failed to enqueue audit entry and to save it to the outbox — entry lost", {
            ...ids,
            error: err,
            outboxError: outboxErr,
          });
        }
      });
  }

  // ─── Engine Events ──────────────────────────────────────────────────────────

  /**
   * Logged after runBilling() completes.
   * Captures the engine result summary — created/skipped/error counts.
   * Individual per-entity logs are captured separately via engineEntityBilled().
   */
  engineRun(result: {
    billingPeriodId: string;
    billingMonth: string;
    created: number;
    skipped: number;
    errors: Array<{ candidateId: string; category: string; error: string }>;
  }) {
    this.save({
      action: "ENGINE_RUN",
      entity: "BillingPeriod",
      entityId: result.billingPeriodId,
      billingPeriodId: result.billingPeriodId,
      after: {
        billingMonth: result.billingMonth,
        transactionsCreated: result.created,
        transactionsSkipped: result.skipped,
        errorCount: result.errors.length,
        errors: result.errors.length > 0 ? result.errors : undefined,
      },
    });
  }

  /**
   * Logged after generateBillingByDateRange() completes.
   * Captures the date-range trigger including whether a new BillingPeriod was auto-created.
   */
  engineGenerateByDate(params: {
    billingPeriodId: string;
    billingMonth: string;
    billingPeriodCreated: boolean;
    startDate: Date;
    endDate: Date;
    transactionsCreated: number;
    transactionsSkipped: number;
    errorCount: number;
  }) {
    this.save({
      action: "ENGINE_GENERATE_BY_DATE",
      entity: "BillingPeriod",
      entityId: params.billingPeriodId,
      billingPeriodId: params.billingPeriodId,
      after: {
        billingMonth: params.billingMonth,
        startDate: params.startDate,
        endDate: params.endDate,
        billingPeriodCreated: params.billingPeriodCreated,
        transactionsCreated: params.transactionsCreated,
        transactionsSkipped: params.transactionsSkipped,
        errorCount: params.errorCount,
      },
    });
  }

  /**
   * Logged once per employee/candidate processed during ENGINE_RUN.
   * Stores candidateId or employeeId so the full billing history
   * of a specific employee can be queried from BillingAuditLog.
   */
  engineEntityBilled(params: {
    billingPeriodId: string;
    candidateId?: string | null;
    employeeId?: string | null;
    fullName?: string | null;
    email?: string | null;
    nicOrPassport?: string | null;
    divisionCode: string;
    subdivisionCode?: string | null;
    categories: Array<{ category: BillingCategory; amount: number }>;
    billingDates?: {
      commencementDate?: Date | null;
      leIssuedDates?: Array<{ relation: string; date: Date | null }>;
      rvIssuedDates?: Array<{ relation: string; date: Date | null }>;
      healthCheckAppointment?: Date | null;
    };
  }) {
    this.save({
      action: "ENGINE_ENTITY_BILLED",
      entity: "BillingTransaction",
      entityId: params.candidateId ?? params.employeeId ?? null,
      billingPeriodId: params.billingPeriodId,
      divisionCode: params.divisionCode,
      subdivisionCode: params.subdivisionCode ?? null,
      billingCategory: params.categories.map((c) => c.category).join(",") || null,
      entityEmail: params.email ?? null,
      candidateId: params.candidateId ?? null,
      employeeId: params.employeeId ?? null,
      after: {
        billingPeriodId: params.billingPeriodId,
        divisionCode: params.divisionCode,
        candidateId: params.candidateId ?? null,
        employeeId: params.employeeId ?? null,
        fullName: params.fullName ?? null,
        email: params.email ?? null,
        nicOrPassport: params.nicOrPassport ?? null,
        billingDates: {
          commencementDate: params.billingDates?.commencementDate ?? null,
          leIssuedDates: params.billingDates?.leIssuedDates ?? [],
          rvIssuedDates: params.billingDates?.rvIssuedDates ?? [],
          healthCheckAppointment: params.billingDates?.healthCheckAppointment ?? null,
        },
        categories: params.categories.map((c) => c.category),
      },
    });
  }

  // ─── Manual Transaction Events ──────────────────────────────────────────────

  /**
   * Logged after a single BillingTransaction is manually created.
   */
  transactionCreated(tx: {
    id: string;
    candidateId?: string | null;
    employeeId?: string | null;
    billingPeriodId: string;
    divisionCode: string;
    billingCategory: BillingCategory;
    amount: any;
    entityEmail?: string | null;
  }) {
    this.save({
      action: "TRANSACTION_CREATED",
      entity: "BillingTransaction",
      entityId: tx.id,
      billingPeriodId: tx.billingPeriodId,
      divisionCode: tx.divisionCode,
      billingCategory: tx.billingCategory,
      candidateId: tx.candidateId ?? null,
      employeeId: tx.employeeId ?? null,
      entityEmail: tx.entityEmail ?? null,
      amount: tx.amount,
      after: tx,
    });
  }

  /**
   * Logged after a single BillingTransaction is manually updated.
   * before = state fetched before the update; after = updated record.
   */
  transactionUpdated(
    before: {
      id: string;
      candidateId?: string | null;
      employeeId?: string | null;
      billingPeriodId: string;
      divisionCode: string;
      billingCategory: BillingCategory;
      amount: any;
    },
    after: {
      id: string;
      candidateId?: string | null;
      employeeId?: string | null;
      billingPeriodId: string;
      divisionCode: string;
      billingCategory: BillingCategory;
      amount: any;
      entityEmail?: string | null;
    },
  ) {
    this.save({
      action: "TRANSACTION_UPDATED",
      entity: "BillingTransaction",
      entityId: after.id,
      billingPeriodId: after.billingPeriodId,
      divisionCode: after.divisionCode,
      billingCategory: after.billingCategory,
      candidateId: after.candidateId ?? null,
      employeeId: after.employeeId ?? null,
      entityEmail: after.entityEmail ?? null,
      amount: after.amount,
      before,
      after,
    });
  }

  /**
   * Logged after a BillingTransaction is manually deleted.
   * before = state fetched before deletion.
   */
  transactionDeleted(before: {
    id: string;
    candidateId?: string | null;
    employeeId?: string | null;
    billingPeriodId: string;
    divisionCode: string;
    billingCategory: BillingCategory;
    amount: any;
    entityEmail?: string | null;
  }) {
    this.save({
      action: "TRANSACTION_DELETED",
      entity: "BillingTransaction",
      entityId: before.id,
      billingPeriodId: before.billingPeriodId,
      divisionCode: before.divisionCode,
      billingCategory: before.billingCategory,
      candidateId: before.candidateId ?? null,
      employeeId: before.employeeId ?? null,
      entityEmail: before.entityEmail ?? null,
      amount: before.amount,
      before,
    });
  }

  // ─── Report Events ──────────────────────────────────────────────────────────

  /**
   * Logged after generateReports() completes.
   */
  reportsGenerated(params: {
    billingPeriodId: string;
    created: number;
    updated: number;
    reports?: Array<{ divisionCode: string; billingCategory: string; status: "created" | "updated"; totalAmount: number; employeeCount: number; subdivisionCodes: string[] }>;
    skippedLocked?: number;
  }) {
    this.save({
      action: "GENERATE_REPORTS",
      entity: "BillingReport",
      entityId: params.billingPeriodId,
      billingPeriodId: params.billingPeriodId,
      after: {
        reportsCreated: params.created,
        reportsUpdated: params.updated,
        reports: params.reports ?? [],
        reportsSkippedLocked: params.skippedLocked ?? 0,
      },
    });
  }

  /**
   * Logged once per report group inside generateReports() — captures the full
   * report content (client info, employee/dependent rows, totals) shown on the
   * report page at generation time, so it can be reopened later from the audit
   * log exactly as it looked (see the REPORT_SNAPSHOT case in the super-admin
   * audit-logs UI). NIC/passport values are deliberately left out of the stored
   * rows; the UI resolves them on demand from the referenced transaction.
   */
  reportSnapshotGenerated(params: {
    billingReportId: string;
    billingPeriodId: string;
    divisionCode: string;
    subdivisionCode: string;
    billingCategory: string;
    clientInfo: { companyName: string; productCode: string };
    period: { billingMonth: string; startDate: Date; endDate: Date };
    totalAmount: number;
    employeeRows: Array<Record<string, unknown>>;
    dependentRows: Array<Record<string, unknown>>;
  }) {
    this.save({
      action: "REPORT_SNAPSHOT",
      entity: "BillingReport",
      entityId: params.billingReportId,
      billingPeriodId: params.billingPeriodId,
      divisionCode: params.divisionCode,
      subdivisionCode: params.subdivisionCode,
      billingCategory: params.billingCategory,
      amount: params.totalAmount,
      after: {
        clientInfo: params.clientInfo,
        period: params.period,
        totalAmount: params.totalAmount,
        employeeCount: params.employeeRows.length,
        dependentCount: params.dependentRows.length,
        employeeRows: params.employeeRows,
        dependentRows: params.dependentRows,
      },
    });
  }

  /**
   * Logged after bulkCreateTransactions() completes.
   */
  bulkCreateTransactions(params: {
    billingPeriodId: string;
    transactionCount: number;
  }) {
    this.save({
      action: "BULK_CREATE",
      entity: "BillingTransaction",
      entityId: params.billingPeriodId,
      billingPeriodId: params.billingPeriodId,
      after: {
        transactionCount: params.transactionCount,
      },
    });
  }
}
