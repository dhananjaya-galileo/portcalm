import { fetchData } from "..";
import type {
  getHrbpHeadCandidates,
  getHrbpHeadEmployeesList,
  HrbpHeadCandidateDetails,
  HrbpHeadCandidatesResponse,
  HrbpHeadEmployeeDetailsResponse,
  HrbpHeadEmployeesListResponse,
  HrbpHeadWorkflow,
} from "@/api/hrbp-head";
import type { DivisionsResponse } from "@/api/hrbp";
import type { HrbpHeadDashboardStats } from "@/store/hrbp-head/hrbpHeadStore";

/**
 * Client Service Head / Team — READ-ONLY API.
 * Every endpoint is scoped server-side to the caller's assigned
 * Division / Sub-Division; nothing here mutates data.
 *
 * The employees/candidates/dashboard endpoints below feed the exact same
 * frontend views HRBP Head uses (components/modules/hrbp-head/*View.tsx), so
 * their response shapes reuse HRBP Head's own types (@/api/hrbp-head) rather
 * than a separate parallel set — the backend for these three genuinely
 * returns the same shape, full parity being an explicit product decision.
 */

// ==================== Types ====================

export interface ClientServiceAssignedScope {
  subDivisionId: string;
  subDivisionCode: string;
  subDivisionName: string;
  divisionId: string;
  divisionCode: string;
  divisionName: string;
}

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
}

// ==================== Endpoint base ====================

/**
 * The same read-only report views are reused by roles with their own,
 * same-shaped endpoints (HRBP / HRBP Head: /onboarding/hrbp-reports).
 * ClientServiceBasePathProvider sets these; the defaults are Client Service's
 * own endpoints, so Client Service and HR Data Analyst are unaffected.
 */
const DEFAULT_API_BASES = {
  api: "/onboarding/client-service",
  settings: "/onboarding/client-service/settings",
};
let activeApiBases = { ...DEFAULT_API_BASES };

export function setClientServiceApiBases(bases?: { api?: string; settings?: string }) {
  activeApiBases = {
    api: bases?.api ?? DEFAULT_API_BASES.api,
    settings: bases?.settings ?? DEFAULT_API_BASES.settings,
  };
}

const apiBase = () => activeApiBases.api;
const settingsBase = () => activeApiBases.settings;

// ==================== Helpers ====================

function buildQuery(params: Record<string, string | number | boolean | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === "" || value === "all") return;
    search.set(key, String(value));
  });
  const query = search.toString();
  return query ? `?${query}` : "";
}

async function get<T>(endpoint: string): Promise<T> {
  const res = (await fetchData({
    endpoint: `${apiBase()}${endpoint}`,
    method: "GET",
    cache: "no-store",
  })) as ApiEnvelope<T>;
  return res.data;
}

/** Raw envelope (not unwrapped) — for functions feeding hrbp-head-shaped store logic that reads `response.success`/`response.data` itself. */
async function getEnvelope<T>(endpoint: string): Promise<ApiEnvelope<T>> {
  return (await fetchData({
    endpoint: `${apiBase()}${endpoint}`,
    method: "GET",
    cache: "no-store",
  })) as ApiEnvelope<T>;
}

// ==================== API Functions ====================

export const getClientServiceScope = () =>
  get<ClientServiceAssignedScope[]>("/scope");

/** Nationalities of candidates / employees in the caller's scope, for the nationality filter. */
export const getClientServiceNationalities = () => get<string[]>("/nationalities");

/** Same aggregate shape (HrbpHeadDashboardStats) HRBP Head's own dashboard uses. */
export const getClientServiceDashboardStats = (
  params: { nationality?: string } = {},
): Promise<{
  success: boolean;
  message: string;
  data: HrbpHeadDashboardStats;
}> => getEnvelope<HrbpHeadDashboardStats>(`/dashboard-summary${buildQuery(params)}`);

export type ClientServiceEmployeesParams = Parameters<typeof getHrbpHeadEmployeesList>[0];

export const getClientServiceEmployees = (
  params?: ClientServiceEmployeesParams,
): Promise<HrbpHeadEmployeesListResponse> =>
  getEnvelope(`/employees${buildQuery({ ...params })}`);

export const getClientServiceEmployeeById = (
  id: string,
): Promise<HrbpHeadEmployeeDetailsResponse> =>
  getEnvelope(`/employees/${encodeURIComponent(id)}`);

/** Safe-column employee list export (no NIC / bank / salary), same filters as the list. */
export const exportClientServiceEmployees = async (
  params: Record<string, string | number | boolean | undefined>,
  format: "xlsx" | "pdf",
): Promise<Blob> =>
  (await fetchData({
    endpoint: `${apiBase()}/employees/export${buildQuery({ ...params, format })}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  })) as Blob;

export type ClientServiceCandidatesParams = Parameters<typeof getHrbpHeadCandidates>[0];

/** Safe-column candidate list export, same filters as the list. */
export const exportClientServiceCandidates = async (
  params: Record<string, string | number | boolean | undefined>,
  format: "xlsx" | "pdf",
): Promise<Blob> =>
  (await fetchData({
    endpoint: `${apiBase()}/candidates/export${buildQuery({ ...params, format })}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  })) as Blob;

export const getClientServiceCandidates = (
  params?: ClientServiceCandidatesParams,
): Promise<HrbpHeadCandidatesResponse> =>
  getEnvelope(
    `/candidates${buildQuery({
      ...params,
      stepOrders: params?.stepOrders?.join(","),
    })}`,
  );

export interface ClientServiceCandidateDetailsResult {
  candidate: HrbpHeadCandidateDetails;
  workflow: HrbpHeadWorkflow;
}

export const getClientServiceCandidateById = (
  id: string,
): Promise<{ success: boolean; message: string; data: ClientServiceCandidateDetailsResult }> =>
  getEnvelope(`/candidates/${encodeURIComponent(id)}`);

/**
 * Divisions + assigned sub-divisions, for the division/sub-division name
 * lookups on the (shared) employees/candidates list pages. Same envelope
 * shape as @/api/hrbp's getDivisions(), which is what those pages default to.
 */
export const getClientServiceHrDivisions = async (): Promise<DivisionsResponse> =>
  (await fetchData({
    endpoint: `${apiBase()}/divisions`,
    method: "GET",
    cache: "no-store",
  })) as DivisionsResponse;

// ==================== Reports ====================

export interface ClientServicePoliceClearanceDependent {
  id: string;
  name: string;
  relation: string | null;
}

export interface ClientServicePoliceClearanceRow {
  candidateId: string;
  candidateName: string;
  candidateType: "LOCAL" | "EXPAT";
  nationality?: string | null;
  positionAppliedFor: string;
  email: string | null;
  contactNumber: string | null;
  divisionCode: string;
  divisionName: string;
  subDivisionCode: string;
  subDivisionName: string;
  selfMissing: boolean;
  missingDependents: ClientServicePoliceClearanceDependent[];
}

export interface ClientServicePoliceClearanceSubDivision {
  divisionName: string;
  divisionCode: string;
  subDivisionName: string;
  subDivisionCode: string;
  missingCount: number;
}

export interface ClientServicePoliceClearancePagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ClientServicePoliceClearanceReport {
  generatedAt: string;
  totals: { missing: number };
  subDivisions: ClientServicePoliceClearanceSubDivision[];
  rows: ClientServicePoliceClearanceRow[];
  pagination: ClientServicePoliceClearancePagination;
}

export interface ClientServicePoliceClearanceParams {
  page?: number;
  limit?: number;
  divisionCode?: string;
  subDivisionCode?: string;
  nationality?: string;
  candidateType?: string;
}

export const getClientServicePoliceClearanceReport = (
  params: ClientServicePoliceClearanceParams,
) =>
  get<ClientServicePoliceClearanceReport>(
    `/reports/police-clearance${buildQuery({ ...params })}`,
  );

export const exportClientServicePoliceClearanceReport = async (
  params: ClientServicePoliceClearanceParams,
  format: "xlsx" | "pdf" = "xlsx",
): Promise<Blob> =>
  (await fetchData({
    endpoint: `${apiBase()}/reports/police-clearance/export${buildQuery({ ...params, format })}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  })) as Blob;

// ==================== New Visa Applications report ====================

/** Mirrors VISA_APPLICATION_STAGES in backend utils/visaApplicationPipeline.ts. */
export const VISA_APPLICATION_STAGES = [
  "PENDING_DIVISION_HEAD",
  "PENDING_VISA_REVIEW",
  "PENDING_VISA_APPROVAL",
  "PENDING_VISA_HEAD",
  "PENDING_MANAGEMENT",
  "CORRECTION_WITH_DIVISION",
  "PENDING_PC_LETTER",
  "PENDING_PCEC",
  "PENDING_WO_CONFIRMATION",
  "WO_APPROVED",
  "WO_ON_HOLD",
  "WO_CANCELLED",
  "PENDING_DIE",
  "NOT_ISSUED_WITH_DIE",
  "LE_ISSUED",
  "EV_ISSUED",
  "LE_EXPIRING",
  "EV_EXPIRING",
  "LE_EXPIRED",
  "EV_EXPIRED",
  "DEPENDANT_PENDING_DIVISION_HEAD",
  "DEPENDANT_PENDING_VISA_REVIEW",
  "DEPENDANT_PENDING_VISA_APPROVAL",
  "DEPENDANT_PENDING_VISA_HEAD",
  "DEPENDANT_PENDING_MANAGEMENT",
  "DEPENDANT_CORRECTION_WITH_DIVISION",
] as const;

export type VisaApplicationStage = (typeof VISA_APPLICATION_STAGES)[number];

/** Mirrors BATCHED_STAGES / BATCH_TYPES in backend utils/visaApplicationPipeline.ts. */
export const BATCHED_STAGES = ["PENDING_PCEC", "PENDING_DIE"] as const;
export type BatchedStage = (typeof BATCHED_STAGES)[number];
export const BATCH_TYPES = ["CANDIDATE", "DEPENDANT", "EMPLOYEE"] as const;
export type BatchType = (typeof BATCH_TYPES)[number];

/** Mirrors ISSUANCE_STAGES / HOLDER_KINDS in backend utils/visaApplicationPipeline.ts. */
export const ISSUANCE_STAGES = [
  "NOT_ISSUED_WITH_DIE",
  "LE_ISSUED",
  "EV_ISSUED",
  "LE_EXPIRING",
  "EV_EXPIRING",
  "LE_EXPIRED",
  "EV_EXPIRED",
] as const;
export type IssuanceStage = (typeof ISSUANCE_STAGES)[number];
export const HOLDER_KINDS = ["CANDIDATE", "DEPENDANT"] as const;
export type HolderKind = (typeof HOLDER_KINDS)[number];

export interface VisaApplicationRow {
  /** Candidate id, or the dependant onboarding form id. */
  id: string;
  applicantType: "MAIN_APPLICANT" | "DEPENDANT";
  link: { kind: "candidate" | "employee"; id: string };
  /** Candidate name, or the employee the dependants are being added to. */
  candidateName: string;
  /** Dependant names (dependant rows only). */
  dependants: string[];
  /** Set on rows waiting in an open PCEC batch. */
  pcecBatchType: BatchType | null;
  pcecRequestNo: string | null;
  /** Set on rows waiting in an open DIE batch. */
  dieBatchType: BatchType | null;
  diePcecRefNo: string | null;
  /** RENEWAL / RESTAMPING / ONBOARDING — employee & dependant PCEC rows only. */
  batchPurpose: string | null;
  employeeNo: string | null;
  passportNumber: string | null;
  nationality?: string | null;
  divisionCode: string | null;
  divisionName: string;
  subDivisionCode: string;
  subDivisionName: string;
  formStatus: string;
  currentRole: string | null;
  /**
   * The visa holder of an LE / EV issuance row (one row per candidate or
   * dependant); null on application rows.
   */
  holder: {
    kind: HolderKind;
    name: string;
    relation: string | null;
    /** Dependant added to an existing employee, not onboarded with the candidate. */
    addedLater: boolean;
  } | null;
  stages: VisaApplicationStage[];
  correction: { reason: string | null; returnedByRole: string; returnedAt: string } | null;
  woCancelReason: string | null;
  leExpiryDate: string | null;
  evExpiryDate: string | null;
  agingDays: number;
}

export interface VisaApplicationsSubDivision {
  divisionName: string;
  divisionCode: string;
  subDivisionName: string;
  subDivisionCode: string;
  total: number;
  dependantTotal: number;
  counts: Record<VisaApplicationStage, number>;
}

export interface ClientServiceVisaApplicationsReport {
  generatedAt: string;
  expiryWindowDays: number;
  totalApplications: number;
  totalDependantApplications: number;
  totals: Record<VisaApplicationStage, number>;
  batchTotals: Record<BatchedStage, Record<BatchType, number>>;
  holderTotals: Record<IssuanceStage, Record<HolderKind, number>>;
  subDivisions: VisaApplicationsSubDivision[];
  rows: VisaApplicationRow[];
  pagination: ClientServicePoliceClearancePagination;
}

export interface ClientServiceVisaApplicationsParams {
  page?: number;
  limit?: number;
  divisionCode?: string;
  subDivisionCode?: string;
  nationality?: string;
  search?: string;
  stage?: string;
  batchType?: BatchType;
  holderType?: HolderKind;
  expiryWindowDays?: number;
}

export const getClientServiceVisaApplicationsReport = (
  params: ClientServiceVisaApplicationsParams,
) =>
  get<ClientServiceVisaApplicationsReport>(
    `/reports/visa-applications${buildQuery({ ...params })}`,
  );

export const exportClientServiceVisaApplicationsReport = async (
  params: ClientServiceVisaApplicationsParams,
  format: "xlsx" | "pdf" = "xlsx",
): Promise<Blob> =>
  (await fetchData({
    endpoint: `${apiBase()}/reports/visa-applications/export${buildQuery({ ...params, format })}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  })) as Blob;

// ==================== Health Checks report ====================

/** Mirrors HEALTH_CHECK_STAGES / HEALTH_CHECK_TYPES in backend utils/healthCheckReport.ts. */
export const HEALTH_CHECK_STAGES = [
  "TO_BE_CONDUCTED",
  "AWAITING_BOOKING",
  "SLOT_NOT_AVAILABLE",
  "BOOKED_FORWARD",
  "OVERDUE",
  "COMPLETED",
  "FAILED",
] as const;
export type HealthCheckStage = (typeof HEALTH_CHECK_STAGES)[number];

export const HEALTH_CHECK_TYPES = ["NEW", "RENEWAL", "DEPENDENT"] as const;
export type HealthCheckType = (typeof HEALTH_CHECK_TYPES)[number];

export interface HealthCheckRow {
  id: string;
  name: string;
  mainApplicantName: string;
  employeeNo: string | null;
  passportNumber: string | null;
  nationality?: string | null;
  relation: string | null;
  divisionCode: string | null;
  divisionName: string;
  subDivisionCode: string;
  subDivisionName: string;
  type: HealthCheckType;
  stages: HealthCheckStage[];
  appointmentDate: string | null;
  appointmentTime: string | null;
  resultStatus: string | null;
  completedDate: string | null;
  overdueDays: number | null;
  isHistory: boolean;
  link: { kind: "candidate" | "employee"; id: string };
}

export interface HealthChecksSubDivision {
  divisionName: string;
  divisionCode: string;
  subDivisionName: string;
  subDivisionCode: string;
  total: number;
  counts: Record<HealthCheckStage, number>;
  typeCounts: Record<HealthCheckType, number>;
}

export interface HealthChecksTimelineEntry {
  period: string;
  toBeConducted: number;
  completed: number;
  failed: number;
}

export interface ClientServiceHealthChecksReport {
  generatedAt: string;
  timezone: string;
  view: "all" | "month" | "day";
  date: string | null;
  totalHealthChecks: number;
  totals: Record<HealthCheckStage, number>;
  typeTotals: Record<HealthCheckType, number>;
  subDivisions: HealthChecksSubDivision[];
  timeline: HealthChecksTimelineEntry[];
  rows: HealthCheckRow[];
  pagination: ClientServicePoliceClearancePagination;
}

export interface ClientServiceHealthChecksParams {
  page?: number;
  limit?: number;
  divisionCode?: string;
  subDivisionCode?: string;
  nationality?: string;
  search?: string;
  stage?: string;
  type?: string;
  view?: "all" | "month" | "day";
  date?: string;
}

export const getClientServiceHealthChecksReport = (
  params: ClientServiceHealthChecksParams,
) =>
  get<ClientServiceHealthChecksReport>(
    `/reports/health-checks${buildQuery({ ...params })}`,
  );

export const exportClientServiceHealthChecksReport = async (
  params: ClientServiceHealthChecksParams,
  format: "xlsx" | "pdf",
): Promise<Blob> =>
  (await fetchData({
    endpoint: `${apiBase()}/reports/health-checks/export${buildQuery({ ...params, format })}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  })) as Blob;

// ==================== RV Applications report ====================

/** Mirrors RV_APPLICATION_STAGES / RV_APPLICATION_TYPES in backend utils/rvApplicationReport.ts. */
export const RV_APPLICATION_STAGES = [
  "SUBMITTED",
  "WITH_VISA_TEAM",
  "WITH_DIE",
  "ISSUED",
  "PASSPORT_WITH_VISA_TEAM",
] as const;
export type RvApplicationStage = (typeof RV_APPLICATION_STAGES)[number];

export const RV_APPLICATION_TYPES = ["NEW", "RENEWAL", "DEPENDENT"] as const;
export type RvApplicationType = (typeof RV_APPLICATION_TYPES)[number];

export interface RvApplicationRow {
  id: string;
  name: string;
  mainApplicantName: string;
  employeeNo: string | null;
  passportNumber: string | null;
  nationality?: string | null;
  relation: string | null;
  divisionCode: string | null;
  divisionName: string;
  subDivisionCode: string;
  subDivisionName: string;
  type: RvApplicationType;
  stages: RvApplicationStage[];
  batchNo: string;
  requestNo: string | null;
  submittedDate: string;
  issuedDate: string | null;
  rvNumber: string | null;
  rvExpiryDate: string | null;
  agingDays: number | null;
  link: { kind: "employee"; id: string };
}

export interface RvApplicationsSubDivision {
  divisionName: string;
  divisionCode: string;
  subDivisionName: string;
  subDivisionCode: string;
  counts: Record<RvApplicationStage, number>;
  typeCounts: Record<RvApplicationType, number>;
}

export interface ClientServiceRvApplicationsReport {
  generatedAt: string;
  timezone: string;
  view: "all" | "month" | "day";
  date: string | null;
  totals: Record<RvApplicationStage, number>;
  typeTotals: Record<RvApplicationType, number>;
  subDivisions: RvApplicationsSubDivision[];
  timeline: { period: string; submitted: number; issued: number }[];
  rows: RvApplicationRow[];
  pagination: ClientServicePoliceClearancePagination;
}

export type ClientServiceRvApplicationsParams = ClientServiceHealthChecksParams;

export const getClientServiceRvApplicationsReport = (
  params: ClientServiceRvApplicationsParams,
) =>
  get<ClientServiceRvApplicationsReport>(
    `/reports/rv-applications${buildQuery({ ...params })}`,
  );

export const exportClientServiceRvApplicationsReport = async (
  params: ClientServiceRvApplicationsParams,
  format: "xlsx" | "pdf",
): Promise<Blob> =>
  (await fetchData({
    endpoint: `${apiBase()}/reports/rv-applications/export${buildQuery({ ...params, format })}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  })) as Blob;

// ==================== Renewals report ====================

/** Mirrors RENEWAL_STAGES in backend utils/renewalReport.ts. */
export const RENEWAL_STAGES = [
  "RV_EXPIRED",
  "RV_EXPIRING",
  "PENDING_DIVISION_SUBMIT",
  "PENDING_DIVISION_HEAD",
  "PENDING_VISA_REVIEW",
  "PENDING_VISA_APPROVAL",
  "PENDING_VISA_HEAD",
  "PENDING_OTHER_APPROVAL",
  "CORRECTION_WITH_DIVISION",
  "PENDING_VISA_TEAM",
  "PENDING_PCEC",
  "PENDING_DIE",
  "RENEWED",
] as const;
export type RenewalStage = (typeof RENEWAL_STAGES)[number];

export interface RenewalRow {
  id: string;
  name: string;
  employeeNo: string | null;
  passportNumber: string | null;
  nationality?: string | null;
  divisionCode: string | null;
  divisionName: string;
  subDivisionCode: string;
  subDivisionName: string;
  stages: RenewalStage[];
  currentWith: string | null;
  rvNumber: string | null;
  rvExpiryDate: string | null;
  daysToExpiry: number | null;
  contractEndDate: string | null;
  renewalSubmittedDate: string | null;
  pcecRequestNo: string | null;
  correction: { reason: string | null; returnedByRole: string | null; returnedAt: string } | null;
  agingDays: number | null;
  link: { kind: "employee"; id: string };
}

export interface RenewalsSubDivision {
  divisionName: string;
  divisionCode: string;
  subDivisionName: string;
  subDivisionCode: string;
  total: number;
  counts: Record<RenewalStage, number>;
}

export interface ClientServiceRenewalsReport {
  generatedAt: string;
  timezone: string;
  expiryWindowDays: number;
  view: "all" | "month" | "day";
  date: string | null;
  totalEmployees: number;
  totals: Record<RenewalStage, number>;
  subDivisions: RenewalsSubDivision[];
  timeline: { period: string; expiring: number; inProgress: number; notSubmitted: number }[];
  rows: RenewalRow[];
  pagination: ClientServicePoliceClearancePagination;
}

export interface ClientServiceRenewalsParams {
  page?: number;
  limit?: number;
  divisionCode?: string;
  subDivisionCode?: string;
  nationality?: string;
  search?: string;
  stage?: string;
  expiryWindowDays?: number;
  view?: "all" | "month" | "day";
  date?: string;
}

export const getClientServiceRenewalsReport = (params: ClientServiceRenewalsParams) =>
  get<ClientServiceRenewalsReport>(`/reports/renewals${buildQuery({ ...params })}`);

export const exportClientServiceRenewalsReport = async (
  params: ClientServiceRenewalsParams,
  format: "xlsx" | "pdf",
): Promise<Blob> =>
  (await fetchData({
    endpoint: `${apiBase()}/reports/renewals/export${buildQuery({ ...params, format })}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  })) as Blob;

// ==================== Cancelled / Rejected report ====================

/** Mirrors backend utils/cancellationReport.ts. */
export const CANCELLATION_BUCKETS = [
  "BY_DIVISION",
  "BY_VISA_TEAM",
  "BY_PCEC",
  "BY_DIE",
  "BY_HR_MANAGEMENT",
  "BY_CANDIDATE",
  "BY_SYSTEM",
] as const;
export type CancellationBucket = (typeof CANCELLATION_BUCKETS)[number];

export const CANCELLATION_OUTCOMES = ["REJECTED", "CANCELLED", "WITHDRAWN"] as const;
export type CancellationOutcome = (typeof CANCELLATION_OUTCOMES)[number];

export const CANCELLATION_SOURCES = [
  "ONBOARDING",
  "WO_CONFIRMATION",
  "LE_REAPPLY",
  "RESTAMPING",
  "RENEWAL",
] as const;
export type CancellationSource = (typeof CANCELLATION_SOURCES)[number];

export interface CancellationRow {
  id: string;
  name: string;
  employeeNo: string | null;
  passportNumber: string | null;
  nationality?: string | null;
  divisionCode: string | null;
  divisionName: string;
  subDivisionCode: string;
  subDivisionName: string;
  candidateType: "LOCAL" | "EXPAT";
  source: CancellationSource;
  by: CancellationBucket;
  byRole: string | null;
  outcome: CancellationOutcome;
  remark: string | null;
  dateKey: string | null;
  link: { kind: "candidate" | "employee"; id: string };
}

export interface ClientServiceCancellationsReport {
  generatedAt: string;
  timezone: string;
  view: "all" | "month" | "day";
  date: string | null;
  totalClosed: number;
  totals: Record<CancellationBucket, number>;
  outcomeTotals: Record<CancellationOutcome, number>;
  sourceTotals: Record<CancellationSource, number>;
  subDivisions: {
    divisionName: string;
    divisionCode: string;
    subDivisionName: string;
    subDivisionCode: string;
    total: number;
    counts: Record<CancellationBucket, number>;
  }[];
  timeline: { period: string; total: number; counts: Record<CancellationBucket, number> }[];
  rows: CancellationRow[];
  pagination: ClientServicePoliceClearancePagination;
}

export interface ClientServiceCancellationsParams {
  page?: number;
  limit?: number;
  divisionCode?: string;
  subDivisionCode?: string;
  nationality?: string;
  search?: string;
  by?: string;
  outcome?: string;
  source?: string;
  candidateType?: string;
  view?: "all" | "month" | "day";
  date?: string;
}

export const getClientServiceCancellationsReport = (
  params: ClientServiceCancellationsParams,
) =>
  get<ClientServiceCancellationsReport>(`/reports/cancellations${buildQuery({ ...params })}`);

export const exportClientServiceCancellationsReport = async (
  params: ClientServiceCancellationsParams,
  format: "xlsx" | "pdf",
): Promise<Blob> =>
  (await fetchData({
    endpoint: `${apiBase()}/reports/cancellations/export${buildQuery({ ...params, format })}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  })) as Blob;

// ==================== Visa Cancellation & LE Reapply report ====================

/** Mirrors backend utils/visaCancellationReport.ts and utils/requestPipeline.ts. */
export const VISA_CANCELLATION_STAGES = [
  "TO_BE_CANCELLED",
  "AWAITING_EXIT_SIGN_OFF",
  "WITH_VISA_TEAM",
  "SUBMITTED_TO_DIE",
  "CONFIRMED_BY_DIE",
] as const;
export type VisaCancellationStage = (typeof VISA_CANCELLATION_STAGES)[number];

export const REQUEST_STAGES = [
  "PENDING_DIVISION_HEAD",
  "PENDING_VISA_REVIEW",
  "PENDING_VISA_APPROVAL",
  "PENDING_VISA_HEAD",
  "PENDING_OTHER_APPROVAL",
  "CORRECTION_WITH_DIVISION",
  "PENDING_VISA_TEAM",
  "PENDING_PCEC",
  "PENDING_DIE",
  "COMPLETED",
  "CANCELLED",
] as const;
export type RequestStage = (typeof REQUEST_STAGES)[number];

interface BaseReportRow {
  id: string;
  name: string;
  employeeNo: string | null;
  passportNumber: string | null;
  nationality?: string | null;
  divisionCode: string | null;
  divisionName: string;
  subDivisionCode: string;
  subDivisionName: string;
  agingDays: number | null;
  link: { kind: "candidate" | "employee"; id: string };
}

export interface VisaCancellationRow extends BaseReportRow {
  rvNumber: string | null;
  exitType: string;
  reason: string | null;
  lastWorkingDay: string;
  exitStatus: string;
  batchNumber: string | null;
  submittedToDieDate: string | null;
  stages: VisaCancellationStage[];
}

export interface LeReapplyRow extends BaseReportRow {
  submittedDate: string;
  newCommencementDate: string | null;
  currentWith: string | null;
  leBatchNo: string | null;
  pcecRequestNo: string | null;
  leIssuedDate: string | null;
  correction: { reason: string | null; returnedByRole: string | null } | null;
  cancelRemark: string | null;
  stages: RequestStage[];
}

export type VisaCancellationTab = "visa-cancellation" | "le-reapply";

export interface ClientServiceVisaCancellationsReport {
  generatedAt: string;
  timezone: string;
  tab: VisaCancellationTab;
  visaCancellationTotals: Record<VisaCancellationStage, number>;
  leReapplyTotals: Record<RequestStage, number>;
  subDivisions: {
    divisionName: string;
    divisionCode: string;
    subDivisionName: string;
    subDivisionCode: string;
    total: number;
    counts: Record<string, number>;
  }[];
  rows: (VisaCancellationRow | LeReapplyRow)[];
  pagination: ClientServicePoliceClearancePagination;
}

export interface ClientServiceVisaCancellationsParams {
  page?: number;
  limit?: number;
  divisionCode?: string;
  subDivisionCode?: string;
  nationality?: string;
  search?: string;
  tab?: VisaCancellationTab;
  stage?: string;
}

export const getClientServiceVisaCancellationsReport = (
  params: ClientServiceVisaCancellationsParams,
) =>
  get<ClientServiceVisaCancellationsReport>(
    `/reports/visa-cancellations${buildQuery({ ...params })}`,
  );

export const exportClientServiceVisaCancellationsReport = async (
  params: ClientServiceVisaCancellationsParams,
  format: "xlsx" | "pdf",
): Promise<Blob> =>
  (await fetchData({
    endpoint: `${apiBase()}/reports/visa-cancellations/export${buildQuery({ ...params, format })}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  })) as Blob;

// ==================== Other Requests report (section 8 tabs) ====================

export type OtherRequestTab = "local" | "restamp" | "exits" | "offers" | "passports" | "requests";

export interface OtherRequestRow {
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

/** Generic stage-report shape: stage keys / labels come from the backend. */
export interface ClientServiceStageReport<R> {
  generatedAt: string;
  timezone: string;
  title: string;
  dateLabel: string;
  totalItems: number;
  stageKeys: string[];
  stageLabels: Record<string, string>;
  totals: Record<string, number>;
  subDivisions: {
    divisionName: string;
    divisionCode: string;
    subDivisionName: string;
    subDivisionCode: string;
    total: number;
    counts: Record<string, number>;
  }[];
  rows: R[];
  pagination: ClientServicePoliceClearancePagination;
}

export interface ClientServiceOtherRequestsParams {
  page?: number;
  limit?: number;
  divisionCode?: string;
  subDivisionCode?: string;
  nationality?: string;
  search?: string;
  stage?: string;
  candidateType?: string;
  expiryWindowDays?: number;
}

export const getClientServiceOtherRequestsReport = (
  tab: OtherRequestTab,
  params: ClientServiceOtherRequestsParams,
) =>
  get<ClientServiceStageReport<OtherRequestRow>>(
    `/reports/other-requests/${tab}${buildQuery({ ...params })}`,
  );

export const exportClientServiceOtherRequestsReport = async (
  tab: OtherRequestTab,
  params: ClientServiceOtherRequestsParams,
  format: "xlsx" | "pdf",
): Promise<Blob> =>
  (await fetchData({
    endpoint: `${apiBase()}/reports/other-requests/${tab}/export${buildQuery({ ...params, format })}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  })) as Blob;

// ==================== Division Level report (section 9 tabs) ====================

export type DivisionLevelTab = "agreements" | "billing";

export const getClientServiceDivisionLevelReport = (
  tab: DivisionLevelTab,
  params: Record<string, string | number | undefined>,
) =>
  get<ClientServiceStageReport<OtherRequestRow>>(
    `/reports/division-level/${tab}${buildQuery({ ...params })}`,
  );

export const exportClientServiceDivisionLevelReport = async (
  tab: DivisionLevelTab,
  params: Record<string, string | number | undefined>,
  format: "xlsx" | "pdf",
): Promise<Blob> =>
  (await fetchData({
    endpoint: `${apiBase()}/reports/division-level/${tab}/export${buildQuery({ ...params, format })}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  })) as Blob;

// ==================== Pending Aging report (1.3) ====================

export const getClientServiceAgingReport = (params: Record<string, string | number | undefined>) =>
  get<ClientServiceStageReport<OtherRequestRow>>(`/reports/aging${buildQuery({ ...params })}`);

export const exportClientServiceAgingReport = async (
  params: Record<string, string | number | undefined>,
  format: "xlsx" | "pdf",
): Promise<Blob> =>
  (await fetchData({
    endpoint: `${apiBase()}/reports/aging/export${buildQuery({ ...params, format })}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  })) as Blob;

// ==================== Aging alert rules (the user's own settings) ====================

export interface AgingRule {
  id?: string;
  reportKey: string;
  stageKey: string;
  thresholdDays: number;
  isActive: boolean;
  lastAlertedAt?: string | null;
}

export interface AgingRuleCatalogEntry {
  reportKey: string;
  label: string;
  stages: { key: string; label: string }[];
}

export interface AgingRulesResponse {
  rules: (AgingRule & { reportLabel: string })[];
  catalog: AgingRuleCatalogEntry[];
}

export const getClientServiceAgingRules = async (): Promise<AgingRulesResponse> =>
  ((await fetchData({
    endpoint: `${settingsBase()}/aging-rules`,
    method: "GET",
    cache: "no-store",
  })) as ApiEnvelope<AgingRulesResponse>).data;

export const saveClientServiceAgingRules = async (
  rules: Omit<AgingRule, "id" | "lastAlertedAt">[],
): Promise<AgingRulesResponse> =>
  ((await fetchData({
    endpoint: `${settingsBase()}/aging-rules`,
    method: "PUT",
    cache: "no-store",
    data: { rules },
  })) as ApiEnvelope<AgingRulesResponse>).data;

// ==================== Divisions (creation reuses the Finance endpoints) ====================

export interface ClientServiceDivisionRow {
  id: string;
  companyName: string;
  productCode: string;
  isActive: boolean;
  createdAt?: string;
  subDivisions?: { id: string; lobName: string; lobCode: string; isActive: boolean }[];
}

export interface ClientServiceDivisionsPage {
  data: ClientServiceDivisionRow[];
  pagination?: { total: number; page: number; pageSize: number; totalPages: number };
}

export const getClientServiceDivisions = async (params: {
  page?: number;
  pageSize?: number;
  search?: string;
}) =>
  (await fetchData({
    endpoint: `/users/finance/get-divisions${buildQuery({ ...params })}`,
    method: "GET",
    cache: "no-store",
  })) as ClientServiceDivisionsPage;

export const getClientServiceDivisionById = async (divisionId: string) =>
  (await fetchData({
    endpoint: `/users/finance/get-division/${encodeURIComponent(divisionId)}`,
    method: "GET",
    cache: "no-store",
  })) as ApiEnvelope<any>;

export const updateClientServiceDivision = async (divisionId: string, payload: any) =>
  (await fetchData({
    endpoint: `/users/finance/update-division/${encodeURIComponent(divisionId)}`,
    method: "PUT",
    cache: "no-store",
    params: payload,
  })) as { success: boolean; message: string };
