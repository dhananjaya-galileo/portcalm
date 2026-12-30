import { fetchData } from "..";
import type { ClientServiceStageReport } from "@/api/client-service";

/**
 * HRBP / HRBP Head dashboard reports.
 *
 * The reports shared with Client Service reuse @/api/client-service, pointed
 * at /onboarding/hrbp-reports by ClientServiceBasePathProvider. This module
 * covers what only HRBP has: its scope (assigned vs view-only), the HRBP-only
 * reports, and EPF / ETF tracking.
 */

const REPORTS = "/onboarding/hrbp-reports";
const EPF = "/onboarding/hrbp-epf";

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
}

type Params = Record<string, string | number | boolean | undefined>;

function buildQuery(params: Params) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === "" || value === "all") return;
    search.set(key, String(value));
  });
  const query = search.toString();
  return query ? `?${query}` : "";
}

async function get<T>(endpoint: string): Promise<T> {
  const res = (await fetchData({ endpoint, method: "GET", cache: "no-store" })) as ApiEnvelope<T>;
  return res.data;
}

async function getBlob(endpoint: string): Promise<Blob> {
  return (await fetchData({
    endpoint,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  })) as Blob;
}

// ==================== Scope ====================

export interface HrbpScopeEntry {
  subDivisionId: string;
  subDivisionCode: string;
  subDivisionName: string;
  divisionId: string;
  divisionCode: string;
  divisionName: string;
  /** True for the caller's own sub-divisions; others are view only. */
  isAssigned: boolean;
}

export const getHrbpScope = () => get<HrbpScopeEntry[]>(`${REPORTS}/scope`);

// ==================== HRBP-only reports ====================

export const HRBP_EXTRA_REPORT_TABS = [
  "rejoins",
  "offer-changes",
  "missing-documents",
  "epf-contributions",
  "epf-claims",
  "air-tickets",
  "general-requests",
] as const;
export type HrbpExtraReportTab = (typeof HRBP_EXTRA_REPORT_TABS)[number];

export interface HrbpReportRow {
  id: string;
  name: string;
  employeeNo: string | null;
  passportNumber: string | null;
  nationality?: string | null;
  divisionCode: string | null;
  divisionName: string;
  subDivisionCode: string;
  subDivisionName: string;
  stages: string[];
  agingDays: number | null;
  link: { kind: "candidate" | "employee"; id: string } | null;
  type: string | null;
  date: string | null;
  details: string[];
  remark: string | null;
}

export const getHrbpExtraReport = (tab: HrbpExtraReportTab, params: Params) =>
  get<ClientServiceStageReport<HrbpReportRow>>(
    `${REPORTS}/reports/extra/${tab}${buildQuery(params)}`,
  );

export const exportHrbpExtraReport = (
  tab: HrbpExtraReportTab,
  params: Params,
  format: "xlsx" | "pdf",
) => getBlob(`${REPORTS}/reports/extra/${tab}/export${buildQuery({ ...params, format })}`);

// ==================== EPF / ETF tracking ====================

export type EpfItem = "FORM" | "REGISTERED" | "BCARD";

export interface EpfItemStatus {
  done: boolean;
  doneOn: string | null;
  dueOn: string;
}

export interface EpfTrackingRow extends HrbpReportRow {
  items: Record<EpfItem, EpfItemStatus>;
  /** False outside the caller's assigned sub-divisions (view only). */
  canEdit: boolean;
}

export interface EpfTrackingSettings {
  /** "YYYY-MM-DD": only employees who joined on / after this are tracked. */
  startDate: string;
  formDays: number;
  registeredDays: number;
  bCardDays: number;
}

export interface EpfTrackingReport extends ClientServiceStageReport<EpfTrackingRow> {
  settings: EpfTrackingSettings;
}

export const getEpfTracking = (params: Params) =>
  get<EpfTrackingReport>(`${REPORTS}/epf-tracking${buildQuery(params)}`);

export const exportEpfTracking = (params: Params, format: "xlsx" | "pdf") =>
  getBlob(`${REPORTS}/epf-tracking/export${buildQuery({ ...params, format })}`);

export interface SetEpfItemResult {
  employeeId: string;
  item: EpfItem;
  done: boolean;
  /** Soft warning when marked before the usual previous item. */
  warning: string | null;
}

/** Mark (done = true) or un-mark one item. Assigned sub-divisions only. */
export const setEpfItem = async (employeeId: string, item: EpfItem, done: boolean) =>
  ((await fetchData({
    endpoint: `${EPF}/employees/${encodeURIComponent(employeeId)}/items/${item}`,
    method: "PATCH",
    cache: "no-store",
    data: { done },
  })) as ApiEnvelope<SetEpfItemResult>).data;

/** Due-day settings; HRBP Head only. */
export const updateEpfSettings = async (
  input: Pick<EpfTrackingSettings, "formDays" | "registeredDays" | "bCardDays">,
) =>
  ((await fetchData({
    endpoint: `${EPF}/settings`,
    method: "PUT",
    cache: "no-store",
    data: input,
  })) as ApiEnvelope<EpfTrackingSettings>).data;
