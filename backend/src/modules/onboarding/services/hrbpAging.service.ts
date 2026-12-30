import {
  AGING_LABELS,
  AGING_RULE_CATALOG,
  AGING_SOURCES,
  AgingRow,
  AgingSource,
  ClientServiceAgingService,
  agingBucket,
} from "./clientServiceAging.service";
import { HrbpExtraReportsService } from "./hrbpExtraReports.service";
import { EpfTrackingService } from "./epfTracking.service";
import { toDayKey } from "../utils/healthCheckReport";
import {
  GENERAL_REQUEST_STAGE_LABELS,
  OFFER_CHANGE_STAGE_LABELS,
  REJOIN_STAGE_LABELS,
} from "../utils/hrbpExtraReport";
import { EPF_TRACKING_STAGE_LABELS } from "../utils/epfTracking";

const DAY_MS = 24 * 60 * 60 * 1000;

/** HRBP-only aging sources, on top of the shared ones (billing excluded). */
const HRBP_EXTRA_SOURCES = ["REJOINS", "OFFER_CHANGES", "GENERAL_REQUESTS", "EPF_TRACKING"] as const;
type HrbpExtraSource = (typeof HRBP_EXTRA_SOURCES)[number];

export const HRBP_AGING_SOURCES: readonly string[] = [
  ...AGING_SOURCES.filter((s) => s !== "BILLING"),
  ...HRBP_EXTRA_SOURCES,
];

export const HRBP_AGING_EXTRA_LABELS: Record<HrbpExtraSource, string> = {
  REJOINS: "Rejoining Approvals",
  OFFER_CHANGES: "Offer Changes After Issue",
  GENERAL_REQUESTS: "Other Requests",
  EPF_TRACKING: "EPF / ETF Tracking",
};

export const HRBP_AGING_LABELS: Record<string, string> = {
  ...AGING_LABELS,
  ...HRBP_AGING_EXTRA_LABELS,
};

const stagesOf = (labels: Record<string, string>, keys: string[]) =>
  keys.map((key) => ({ key, label: labels[key] }));

/** What an HRBP can set an aging threshold on (no billing; adds HRBP sources). */
export const HRBP_AGING_RULE_CATALOG: {
  reportKey: string;
  label: string;
  stages: { key: string; label: string }[];
}[] = [
  ...AGING_RULE_CATALOG.filter((c) => c.reportKey !== "BILLING"),
  {
    reportKey: "REJOINS",
    label: HRBP_AGING_EXTRA_LABELS.REJOINS,
    stages: stagesOf(REJOIN_STAGE_LABELS, [
      "PENDING_HRBP",
      "PENDING_PREVIOUS_DIVISION_HEAD",
      "PENDING_REOPEN_APPROVAL",
      "IN_ONBOARDING_APPROVAL",
    ]),
  },
  {
    reportKey: "OFFER_CHANGES",
    label: HRBP_AGING_EXTRA_LABELS.OFFER_CHANGES,
    stages: stagesOf(OFFER_CHANGE_STAGE_LABELS, ["PENDING", "IN_APPROVAL"]),
  },
  {
    reportKey: "GENERAL_REQUESTS",
    label: HRBP_AGING_EXTRA_LABELS.GENERAL_REQUESTS,
    stages: stagesOf(GENERAL_REQUEST_STAGE_LABELS, ["PENDING", "IN_APPROVAL"]),
  },
  {
    reportKey: "EPF_TRACKING",
    label: HRBP_AGING_EXTRA_LABELS.EPF_TRACKING,
    stages: stagesOf(EPF_TRACKING_STAGE_LABELS, ["PENDING", "OVERDUE"]),
  },
];

/**
 * Pending aging report for HRBP / HRBP Head: the shared aging logic without
 * billing sign-off, plus the waiting items of the HRBP-only reports.
 * Scope follows the request: every division on the HRBP report routes, the
 * caller's assigned sub-divisions elsewhere (e.g. the daily alert job).
 */
export class HrbpAgingService extends ClientServiceAgingService {
  protected includeBilling = false;
  protected sourceKeys = HRBP_AGING_SOURCES;
  protected extraLabels: Record<string, string> = HRBP_AGING_EXTRA_LABELS;

  private extraReports = new HrbpExtraReportsService();
  private epfTracking = new EpfTrackingService();

  protected async extraItems(
    userId: string,
    scope: { divisionCode?: string; subDivisionCode?: string; nationality?: string },
  ): Promise<AgingRow[]> {
    const base = { page: 1, limit: 100, ...scope, format: "xlsx" as const };
    const full = { paginate: false };
    const [rejoins, offerChanges, requests, epf] = await Promise.all([
      this.extraReports.getReport(userId, "rejoins", base, full),
      this.extraReports.getReport(userId, "offer-changes", base, full),
      this.extraReports.getReport(userId, "general-requests", base, full),
      this.epfTracking.getReport(userId, base, full),
    ]);

    const now = Date.now();
    const rows: AgingRow[] = [];
    const add = (
      source: HrbpExtraSource,
      r: (typeof rejoins.rows)[number],
      stageKey: string,
      stageLabel: string,
    ) => {
      const days = r.agingDays;
      if (days === null || days === undefined) return; // not waiting
      rows.push({
        ...r,
        id: `${source}-${r.id}`,
        stages: [agingBucket(days), source],
        agingDays: days,
        type: HRBP_AGING_EXTRA_LABELS[source],
        date: toDayKey(new Date(now - days * DAY_MS)),
        details: [stageLabel],
        remark: null,
        // HRBP-only source keys are not part of the shared AgingSource union.
        source: source as unknown as AgingSource,
        stageKey,
      });
    };

    const pendingRejoin = ["PENDING_HRBP", "PENDING_PREVIOUS_DIVISION_HEAD", "PENDING_REOPEN_APPROVAL", "IN_ONBOARDING_APPROVAL"];
    for (const r of rejoins.rows) {
      const stage = r.stages.find((s) => pendingRejoin.includes(s));
      if (stage) add("REJOINS", r, stage, REJOIN_STAGE_LABELS[stage as keyof typeof REJOIN_STAGE_LABELS]);
    }
    for (const r of offerChanges.rows) {
      const stage = r.stages.find((s) => s === "PENDING" || s === "IN_APPROVAL");
      if (stage) add("OFFER_CHANGES", r, stage, OFFER_CHANGE_STAGE_LABELS[stage]);
    }
    for (const r of requests.rows) {
      const stage = r.stages.find((s) => s === "PENDING" || s === "IN_APPROVAL");
      if (stage) add("GENERAL_REQUESTS", r, stage, GENERAL_REQUEST_STAGE_LABELS[stage]);
    }
    for (const r of epf.rows) {
      if (!r.stages.includes("PENDING")) continue;
      const stage = r.stages.includes("OVERDUE") ? "OVERDUE" : "PENDING";
      add("EPF_TRACKING", r, stage, EPF_TRACKING_STAGE_LABELS[stage]);
    }
    return rows;
  }
}
