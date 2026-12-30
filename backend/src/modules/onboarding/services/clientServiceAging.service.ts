import { BaseService } from "../../../core/BaseService";
import { ClientServiceService } from "./clientService.service";
import { ClientServiceOtherRequestsService } from "./clientServiceOtherRequests.service";
import { ClientServiceDivisionLevelService } from "./clientServiceDivisionLevel.service";
import { ClientServiceAgingQuery } from "../validators/clientService.schema";
import { REPORT_TIMEZONE, toDayKey } from "../utils/healthCheckReport";
import { HEALTH_CHECK_STAGE_LABELS } from "../utils/healthCheckReport";
import {
  VISA_APPLICATION_STAGE_LABELS,
  VisaApplicationStage,
} from "../utils/visaApplicationPipeline";
import { RV_APPLICATION_STAGE_LABELS } from "../utils/rvApplicationReport";
import { RENEWAL_STAGE_LABELS } from "../utils/renewalReport";
import { VISA_CANCELLATION_STAGE_LABELS } from "../utils/visaCancellationReport";
import { REQUEST_STAGE_LABELS } from "../utils/requestPipeline";
import {
  EXIT_STAGE_LABELS,
  LOCAL_ONBOARDING_STAGE_LABELS,
  OFFER_STAGE_LABELS,
  OTHER_REQUEST_STAGE_LABELS,
  OtherRequestTab,
} from "../utils/otherRequestsReport";
import { BILLING_STAGE_LABELS } from "../utils/divisionLevelReport";
import { ClientServiceRepository } from "../repositories/clientService.repository";
import { nationalityFilterValues } from "../../../utils/nationalityAliases";
import { buildStageReport } from "../utils/stageReport";
import { ExportableStageRow, exportStageReport } from "../utils/stageReportExport";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Age buckets: daily / weekly / monthly / older. */
export const AGING_BUCKETS = ["AGE_0_1", "AGE_2_7", "AGE_8_30", "AGE_OVER_30"] as const;

export const AGING_SOURCES = [
  "VISA_APPLICATIONS",
  "HEALTH_CHECKS",
  "RV_APPLICATIONS",
  "RENEWALS",
  "VISA_CANCELLATION",
  "LE_REAPPLY",
  "LOCAL_ONBOARDING",
  "RESTAMP",
  "EXITS",
  "OFFERS",
  "OTHER_REQUESTS",
  "BILLING",
] as const;
export type AgingSource = (typeof AGING_SOURCES)[number];

export const AGING_LABELS: Record<string, string> = {
  AGE_0_1: "Today (0–1 day)",
  AGE_2_7: "This Week (2–7 days)",
  AGE_8_30: "This Month (8–30 days)",
  AGE_OVER_30: "Over a Month (30+ days)",
  VISA_APPLICATIONS: "New Visa Applications",
  HEALTH_CHECKS: "Health Checks",
  RV_APPLICATIONS: "RV Applications",
  RENEWALS: "RV Renewals",
  VISA_CANCELLATION: "Visa Cancellation",
  LE_REAPPLY: "LE Reapply",
  LOCAL_ONBOARDING: "Local Onboarding",
  RESTAMP: "Re-stamp",
  EXITS: "Resignation / Termination",
  OFFERS: "Offers Awaiting Response",
  OTHER_REQUESTS: "Letters / Transfers",
  BILLING: "Billing Sign-off",
};

/** Visa application stages that are still waiting on someone. */
const VISA_PENDING: VisaApplicationStage[] = [
  "CORRECTION_WITH_DIVISION",
  "PENDING_DIVISION_HEAD",
  "PENDING_VISA_REVIEW",
  "PENDING_VISA_APPROVAL",
  "PENDING_VISA_HEAD",
  "PENDING_MANAGEMENT",
  "PENDING_PC_LETTER",
  "PENDING_WO_CONFIRMATION",
  "WO_ON_HOLD",
  "PENDING_PCEC",
  "PENDING_DIE",
  "NOT_ISSUED_WITH_DIE",
  "DEPENDANT_CORRECTION_WITH_DIVISION",
  "DEPENDANT_PENDING_DIVISION_HEAD",
  "DEPENDANT_PENDING_VISA_REVIEW",
  "DEPENDANT_PENDING_VISA_APPROVAL",
  "DEPENDANT_PENDING_VISA_HEAD",
  "DEPENDANT_PENDING_MANAGEMENT",
];

/** Stage flags that describe a row's kind rather than where it's stuck. */
const TYPE_STAGES = new Set(["RESIGNATION", "TERMINATION", "LETTER", "TRANSFER", "OFFER_ISSUED", "SUBMITTED", "TO_BE_CANCELLED"]);

export function agingBucket(days: number): (typeof AGING_BUCKETS)[number] {
  if (days <= 1) return "AGE_0_1";
  if (days <= 7) return "AGE_2_7";
  if (days <= 30) return "AGE_8_30";
  return "AGE_OVER_30";
}

interface SourceRow {
  id: string;
  name: string;
  employeeNo: string | null;
  passportNumber: string | null;
  nationality?: string | null;
  divisionCode: string | null;
  divisionName: string;
  subDivisionCode: string;
  subDivisionName: string;
  link: { kind: "candidate" | "employee"; id: string } | null;
}

/** An aging item plus which report / stage it came from (for threshold rules). */
export interface AgingRow extends ExportableStageRow {
  source: AgingSource;
  stageKey: string;
}

export interface AgingRuleInput {
  reportKey: string;
  stageKey: string;
  thresholdDays: number;
}

/** Whether an item is past a rule: same report, same stage (or "ANY"), waited long enough. */
export function breachesRule(row: AgingRow, rule: AgingRuleInput) {
  return (
    row.source === rule.reportKey &&
    (rule.stageKey === "ANY" || rule.stageKey === row.stageKey) &&
    (row.agingDays ?? 0) >= rule.thresholdDays
  );
}

export const OVER_THRESHOLD = "OVER_THRESHOLD";

/**
 * What a user can set an aging threshold on: each report, and the stages
 * its pending items can be waiting at ("ANY" = every stage of the report).
 */
export const AGING_RULE_CATALOG: { reportKey: AgingSource; label: string; stages: { key: string; label: string }[] }[] = [
  {
    reportKey: "VISA_APPLICATIONS",
    label: AGING_LABELS.VISA_APPLICATIONS,
    stages: VISA_PENDING.map((s) => ({ key: s, label: VISA_APPLICATION_STAGE_LABELS[s] })),
  },
  {
    reportKey: "HEALTH_CHECKS",
    label: AGING_LABELS.HEALTH_CHECKS,
    stages: [{ key: "OVERDUE", label: HEALTH_CHECK_STAGE_LABELS.OVERDUE }],
  },
  {
    reportKey: "RV_APPLICATIONS",
    label: AGING_LABELS.RV_APPLICATIONS,
    stages: (["WITH_VISA_TEAM", "WITH_DIE"] as const).map((s) => ({ key: s, label: RV_APPLICATION_STAGE_LABELS[s] })),
  },
  {
    reportKey: "RENEWALS",
    label: AGING_LABELS.RENEWALS,
    stages: (
      [
        "PENDING_DIVISION_HEAD",
        "PENDING_VISA_REVIEW",
        "PENDING_VISA_APPROVAL",
        "PENDING_VISA_HEAD",
        "PENDING_OTHER_APPROVAL",
        "CORRECTION_WITH_DIVISION",
        "PENDING_VISA_TEAM",
        "PENDING_PCEC",
        "PENDING_DIE",
      ] as const
    ).map((s) => ({ key: s, label: RENEWAL_STAGE_LABELS[s] })),
  },
  {
    reportKey: "VISA_CANCELLATION",
    label: AGING_LABELS.VISA_CANCELLATION,
    stages: (["AWAITING_EXIT_SIGN_OFF", "WITH_VISA_TEAM", "SUBMITTED_TO_DIE"] as const).map((s) => ({
      key: s,
      label: VISA_CANCELLATION_STAGE_LABELS[s],
    })),
  },
  ...(["LE_REAPPLY", "RESTAMP"] as const).map((reportKey) => ({
    reportKey,
    label: AGING_LABELS[reportKey],
    stages: (
      [
        "PENDING_DIVISION_HEAD",
        "PENDING_VISA_REVIEW",
        "PENDING_VISA_APPROVAL",
        "PENDING_VISA_HEAD",
        "PENDING_OTHER_APPROVAL",
        "CORRECTION_WITH_DIVISION",
        "PENDING_VISA_TEAM",
        "PENDING_PCEC",
        "PENDING_DIE",
      ] as const
    ).map((s) => ({ key: s, label: REQUEST_STAGE_LABELS[s] })),
  })),
  {
    reportKey: "LOCAL_ONBOARDING",
    label: AGING_LABELS.LOCAL_ONBOARDING,
    stages: (
      [
        "PENDING_DIVISION_HEAD",
        "PENDING_ONBOARDING_TEAM",
        "PENDING_SM_HR_GM",
        "CORRECTION_WITH_DIVISION",
        "PENDING_CANDIDATE",
      ] as const
    ).map((s) => ({ key: s, label: LOCAL_ONBOARDING_STAGE_LABELS[s] })),
  },
  {
    reportKey: "EXITS",
    label: AGING_LABELS.EXITS,
    stages: (
      [
        "PENDING_DIVISION_ER",
        "PENDING_SUPERVISOR",
        "PENDING_DIVISION_HEAD",
        "EXIT_CHECKLIST",
        "PENDING_GM_SIGN_OFF",
        "READY_TO_FINALIZE",
      ] as const
    ).map((s) => ({ key: s, label: EXIT_STAGE_LABELS[s] })),
  },
  {
    reportKey: "OFFERS",
    label: AGING_LABELS.OFFERS,
    stages: [{ key: "AWAITING_RESPONSE", label: OFFER_STAGE_LABELS.AWAITING_RESPONSE }],
  },
  {
    reportKey: "OTHER_REQUESTS",
    label: AGING_LABELS.OTHER_REQUESTS,
    stages: (
      [
        "LETTER_PENDING_GENERATION",
        "LETTER_PENDING_APPROVAL",
        "TRANSFER_IN_APPROVAL",
        "TRANSFER_LETTER",
        "TRANSFER_MOVE",
      ] as const
    ).map((s) => ({ key: s, label: OTHER_REQUEST_STAGE_LABELS[s] })),
  },
  {
    reportKey: "BILLING",
    label: AGING_LABELS.BILLING,
    stages: (["PENDING_SIGN_OFF", "NOT_SUBMITTED"] as const).map((s) => ({ key: s, label: BILLING_STAGE_LABELS[s] })),
  },
];

/**
 * Pending aging report (requirement 1.3): every item still waiting on
 * someone across the Client Service reports, bucketed by how long it has
 * sat at its current step — today, this week, this month, over a month —
 * with division / sub-division breakdown. Each source keeps its own notion
 * of "waiting since" (last workflow action, submission, appointment, …).
 * Items past the viewer's own aging thresholds are flagged OVER_THRESHOLD.
 */
export class ClientServiceAgingService extends BaseService {
  private reports = new ClientServiceService();
  private otherRequests = new ClientServiceOtherRequestsService();
  private divisionLevel = new ClientServiceDivisionLevelService();
  private repo = new ClientServiceRepository();

  // Extension points for role-specific aging reports (e.g. HRBP). The
  // defaults below are the Client Service behaviour and must stay as-is.
  /** Whether billing sign-off items are part of this aging report. */
  protected includeBilling = true;
  /** Source keys shown as report stages. */
  protected sourceKeys: readonly string[] = AGING_SOURCES;
  /** Labels for sources added by a subclass. */
  protected extraLabels: Record<string, string> = {};
  /** Pending items from sources a subclass adds; none for Client Service. */
  protected async extraItems(
    _userId: string,
    _scope: { divisionCode?: string; subDivisionCode?: string; nationality?: string },
  ): Promise<AgingRow[]> {
    return [];
  }

  async getReport(
    userId: string,
    query: ClientServiceAgingQuery,
    options: { paginate?: boolean } = {},
  ) {
    const [rows, rules] = await Promise.all([
      this.collectItems(userId, {
        divisionCode: query.divisionCode,
        subDivisionCode: query.subDivisionCode,
        nationality: query.nationality,
      }),
      this.repo.findAgingRules(userId),
    ]);

    const activeRules = rules.filter((r) => r.isActive);
    for (const row of rows) {
      if (activeRules.some((rule) => breachesRule(row, rule))) row.stages.push(OVER_THRESHOLD);
    }

    const stageKeys = [OVER_THRESHOLD, ...AGING_BUCKETS, ...this.sourceKeys];
    const report = buildStageReport(rows, stageKeys, query, {
      paginate: options.paginate,
      searchText: (r) => [r.type, ...r.details],
    });

    return {
      ...report,
      title: "Pending Aging Report",
      dateLabel: "Waiting Since",
      timezone: REPORT_TIMEZONE,
      stageKeys,
      stageLabels: { ...AGING_LABELS, ...this.extraLabels, [OVER_THRESHOLD]: "Past My Thresholds" },
      activeRuleCount: activeRules.length,
    };
  }

  async exportReport(userId: string, query: ClientServiceAgingQuery) {
    const report = await this.getReport(userId, { ...query, stage: undefined }, { paginate: false });
    return exportStageReport(report, query.format);
  }

  /**
   * For the daily alert job: per active rule of this user, how many items in
   * their scope are past it.
   */
  async findRuleBreaches(userId: string, rules: (AgingRuleInput & { id: string })[]) {
    const rows = await this.collectItems(userId, {});
    return rules
      .map((rule) => ({ rule, count: rows.filter((row) => breachesRule(row, rule)).length }))
      .filter((b) => b.count > 0);
  }

  /** Every pending item with an age, across all Client Service reports in the user's scope. */
  private async collectItems(
    userId: string,
    scope: { divisionCode?: string; subDivisionCode?: string; nationality?: string },
  ): Promise<AgingRow[]> {
    const base = { page: 1, limit: 100, ...scope, format: "xlsx" as const };
    const full = { paginate: false };
    // Billing is per division, not per person — it has no nationality to filter on.
    const billingReport = !this.includeBilling || nationalityFilterValues(scope.nationality)
      ? Promise.resolve(null)
      : this.divisionLevel.getReport(userId, "billing", base, full);

    const otherTab = (tab: OtherRequestTab) =>
      this.otherRequests.getReport(userId, tab, { ...base, expiryWindowDays: 180 }, full);

    const [visa, hc, rv, renewals, vc, le, local, restamp, exits, offers, requests, billing] =
      await Promise.all([
        this.reports.getVisaApplicationsReport(userId, { ...base, expiryWindowDays: 30 }, full),
        this.reports.getHealthChecksReport(userId, { ...base, view: "all" }, full),
        this.reports.getRvApplicationsReport(userId, { ...base, view: "all" }, full),
        this.reports.getRenewalsReport(userId, { ...base, view: "all", expiryWindowDays: 42 }, full),
        this.reports.getVisaCancellationsReport(userId, { ...base, tab: "visa-cancellation" }, full),
        this.reports.getVisaCancellationsReport(userId, { ...base, tab: "le-reapply" }, full),
        otherTab("local"),
        otherTab("restamp"),
        otherTab("exits"),
        otherTab("offers"),
        otherTab("requests"),
        billingReport,
      ]);

    const rows: AgingRow[] = [];
    const add = (
      source: AgingSource,
      r: SourceRow,
      days: number | null,
      stageKey: string | undefined,
      stageLabel: string | null,
    ) => {
      if (days === null || days === undefined) return;
      rows.push({
        id: `${source}-${r.id}`,
        name: r.name,
        employeeNo: r.employeeNo,
        passportNumber: r.passportNumber,
        nationality: r.nationality ?? null,
        divisionCode: r.divisionCode,
        divisionName: r.divisionName,
        subDivisionCode: r.subDivisionCode,
        subDivisionName: r.subDivisionName,
        stages: [agingBucket(days), source],
        agingDays: days,
        link: r.link,
        type: AGING_LABELS[source],
        // The day the item started waiting — one meaning across every source.
        date: toDayKey(new Date(Date.now() - days * DAY_MS)),
        details: stageLabel ? [stageLabel] : [],
        remark: null,
        source,
        stageKey: stageKey ?? "ANY",
      });
    };

    for (const r of visa.rows) {
      const stage = VISA_PENDING.find((s) => r.stages.includes(s));
      if (stage) {
        add(
          "VISA_APPLICATIONS",
          { ...r, name: r.candidateName },
          r.agingDays,
          stage,
          VISA_APPLICATION_STAGE_LABELS[stage],
        );
      }
    }
    for (const r of hc.rows) {
      if (r.stages.includes("OVERDUE")) {
        // Appointment day has passed with no result — the Visa Team records HC results.
        add(
          "HEALTH_CHECKS",
          r,
          r.overdueDays,
          "OVERDUE",
          "Waiting on: Visa Team (VISA_TEAM) — appointment date passed, result not recorded",
        );
      }
    }
    for (const r of rv.rows) {
      const stage = r.stages.find((s) => s === "WITH_VISA_TEAM" || s === "WITH_DIE");
      add("RV_APPLICATIONS", r, r.agingDays, stage, stage ? RV_APPLICATION_STAGE_LABELS[stage] : null);
    }
    for (const r of renewals.rows) {
      const stage = r.stages.find((s) => !["RV_EXPIRED", "RV_EXPIRING", "RENEWED"].includes(s));
      add("RENEWALS", r, r.agingDays, stage, stage ? RENEWAL_STAGE_LABELS[stage] : null);
    }
    for (const r of vc.rows) {
      const stage = (r.stages as string[]).find((s) => s !== "TO_BE_CANCELLED");
      add(
        "VISA_CANCELLATION",
        r,
        r.agingDays,
        stage,
        stage ? (VISA_CANCELLATION_STAGE_LABELS as Record<string, string>)[stage] : null,
      );
    }
    for (const r of le.rows) {
      const stage = (r.stages as string[])[0];
      add("LE_REAPPLY", r, r.agingDays, stage, stage ? (REQUEST_STAGE_LABELS as Record<string, string>)[stage] : null);
    }

    const otherSources: [AgingSource, typeof local][] = [
      ["LOCAL_ONBOARDING", local],
      ["RESTAMP", restamp],
      ["EXITS", exits],
      ["OFFERS", offers],
      ["OTHER_REQUESTS", requests],
    ];
    for (const [source, report] of otherSources) {
      for (const r of report.rows) {
        const stage = r.stages.find((s) => !TYPE_STAGES.has(s));
        add(source, r, r.agingDays, stage, stage ? (report.stageLabels[stage] ?? stage) : null);
      }
    }
    for (const r of billing?.rows ?? []) {
      add(
        "BILLING",
        r,
        r.agingDays,
        r.stages[0],
        r.details.find((d) => d.startsWith("Waiting on")) ?? BILLING_STAGE_LABELS[r.stages[0] as "PENDING_SIGN_OFF"] ?? null,
      );
    }

    rows.push(...(await this.extraItems(userId, scope)));
    return rows;
  }
}
