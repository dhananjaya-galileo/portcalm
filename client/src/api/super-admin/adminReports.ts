// client/src/api/super-admin/adminReports.ts

import { fetchData } from "..";

export type AdminReportKey =
  | "TOTAL_USERS"
  | "ACTIVE_USERS"
  | "INACTIVE_USERS"
  | "NEW_USERS"
  | "UNIQUE_USERS"
  | "DELETED_USERS"
  | "UNLINKED_USERS"
  | "TOTAL_EMPLOYEES"
  | "NEW_EMPLOYEES"
  | "TOTAL_CANDIDATES"
  | "DATE_WISE"
  | "DEPARTMENT_WISE"
  | "DIVISION_WISE"
  | "SUBDIVISION_WISE"
  | "LOGIN_ACTIVITY"
  | "MONTHLY_REPORT";

export type ReportFrequency = "DAILY" | "WEEKLY" | "MONTHLY" | "CUSTOM";

export interface AdminReportFilters {
  fromDate?: string;
  toDate?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  departmentId?: string;
  employeeType?: "LOCAL" | "EXPAT";
  status?: "ACTIVE" | "INACTIVE";
  /** Monthly Report only — narrows the combined list to one stat card's bucket. */
  monthlyCategory?: "ACTIVE_EMPLOYEE" | "DIVISION_ER_HEAD" | "SYSTEM_USER";
}

export interface AdminReportDefinition {
  key: AdminReportKey;
  label: string;
  description: string;
  category: "users" | "employees" | "candidates" | "activity" | "breakdown" | "monthly";
}

export interface MonthlyReportSummary {
  activeEmployees: number;
  divisionErHead: number;
  systemUsers: number;
  total: number;
  filters: AdminReportFilters;
  generatedAt: string;
}

export interface AdminReportSummary {
  users: {
    total: number;
    active: number;
    inactive: number;
    new: number;
    unique: number;
    deleted: number;
    unlinked: number;
    test: number;
  };
  employees: {
    total: number;
    new: number;
    active: number;
    inactive: number;
  };
  candidates: {
    total: number;
  };
  filters: AdminReportFilters;
  generatedAt: string;
}

export interface ReportSchedule {
  id: string;
  name: string;
  reportKeys: AdminReportKey[];
  filters: AdminReportFilters;
  recipients: string[];
  frequency: ReportFrequency;
  cronExpression: string | null;
  scheduledTime: string;
  scheduledDay: number | null;
  timezone: string;
  isActive: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  runs?: Array<{
    id: string;
    status: string;
    rowCount: number | null;
    error: string | null;
    deliveryDetails?: RecipientDeliveryResult[] | null;
    ranAt: string;
  }>;
}

export interface RecipientDeliveryResult {
  email: string;
  status: "SENT" | "QUEUED" | "FAILED";
  error?: string;
  jobId?: string;
}

export interface SendScheduleResult {
  success: boolean;
  rowCount: number;
  runId: string;
  deliveryMode: "immediate" | "queued";
  recipients: RecipientDeliveryResult[];
  sentCount: number;
  queuedCount: number;
  failedCount: number;
  message: string;
}

export interface EmailPipelineHealth {
  status: "healthy" | "degraded" | "unavailable";
  brevo: { configured: boolean; senderEmail: string | null };
  redis: { ok: boolean; error: string | null };
  queue: {
    waiting: number;
    active: number;
    failed: number;
    delayed: number;
  } | null;
  queueError: string | null;
  recentReportDeliveryFailures: Array<{
    id: string;
    failedReason: string | null;
    finishedOn: number | null;
  }>;
  guidance: string[];
}

export interface FilterOptions {
  divisions: Array<{
    code: string;
    name: string;
    subdivisions: string[];
  }>;
  departments: Array<{ id: string; name: string }>;
  employeeTypes: string[];
  statuses: string[];
  pagination?: {
    defaultPageSize: number;
    pageSizeOptions: number[];
  };
}

export interface CreateReportScheduleInput {
  name: string;
  reportKeys: AdminReportKey[];
  filters?: AdminReportFilters;
  recipients: string[];
  frequency: ReportFrequency;
  cronExpression?: string;
  scheduledTime?: string;
  scheduledDay?: number;
  timezone?: string;
  isActive?: boolean;
}

const FILTER_QUERY_KEYS = [
  "fromDate",
  "toDate",
  "divisionCode",
  "subdivisionCode",
  "departmentId",
  "employeeType",
  "status",
  "monthlyCategory",
] as const;

function buildQueryParams(filters: AdminReportFilters & { page?: number; limit?: number }) {
  const params = new URLSearchParams();
  for (const key of FILTER_QUERY_KEYS) {
    const value = filters[key];
    if (value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  }
  if (filters.page !== undefined) {
    params.set("page", String(filters.page));
  }
  if (filters.limit !== undefined) {
    params.set("limit", String(filters.limit));
  }
  return params.toString();
}

function downloadBlob(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(url);
}

export const getAdminReportCatalog = async () => {
  const res = await fetchData({
    endpoint: "/admin-reports/catalog",
    method: "GET",
  });
  return (res?.data ?? []) as AdminReportDefinition[];
};

export const getAdminReportFilterOptions = async () => {
  const res = await fetchData({
    endpoint: "/admin-reports/filter-options",
    method: "GET",
  });
  return (res?.data ?? {
    divisions: [],
    departments: [],
    employeeTypes: [],
    statuses: [],
    pagination: {
      defaultPageSize: 50,
      pageSizeOptions: [10, 25, 50, 100, 200],
    },
  }) as FilterOptions;
};

export const getAdminReportSummary = async (filters: AdminReportFilters = {}) => {
  const qs = buildQueryParams(filters);
  const res = await fetchData({
    endpoint: `/admin-reports/summary${qs ? `?${qs}` : ""}`,
    method: "GET",
  });
  return res?.data as AdminReportSummary;
};

export const getAdminMonthlyReportSummary = async (filters: AdminReportFilters = {}) => {
  const qs = buildQueryParams(filters);
  const res = await fetchData({
    endpoint: `/admin-reports/monthly-summary${qs ? `?${qs}` : ""}`,
    method: "GET",
  });
  return res?.data as MonthlyReportSummary;
};

export const getAdminReportData = async (
  reportKey: AdminReportKey,
  filters: AdminReportFilters & { page?: number; limit?: number } = {},
) => {
  const qs = buildQueryParams(filters);
  const res = await fetchData({
    endpoint: `/admin-reports/reports/${reportKey}${qs ? `?${qs}` : ""}`,
    method: "GET",
  });
  return res?.data as {
    data: Record<string, unknown>[];
    pagination: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
      hasNextPage: boolean;
      hasPrevPage: boolean;
    };
  };
};

export const exportAdminReport = async (
  reportKey: AdminReportKey,
  filters: AdminReportFilters = {},
) => {
  const qs = buildQueryParams(filters);
  const endpoint = `/admin-reports/reports/${reportKey}/export${qs ? `?${qs}` : ""}`;

  const blob = (await fetchData({
    endpoint,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
    headers: {
      Accept:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/octet-stream",
    },
  })) as Blob;

  if (!blob || blob.size === 0) {
    throw new Error("Export returned an empty file");
  }

  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `${reportKey.toLowerCase()}_${dateStr}.xlsx`;
  downloadBlob(blob, filename);
  return filename;
};

export const listReportSchedules = async () => {
  const res = await fetchData({
    endpoint: "/admin-reports/schedules",
    method: "GET",
  });
  return (res?.data ?? []) as ReportSchedule[];
};

export const getReportSchedule = async (id: string) => {
  const res = await fetchData({
    endpoint: `/admin-reports/schedules/${id}`,
    method: "GET",
  });
  return res?.data as ReportSchedule;
};

export const createReportSchedule = async (input: CreateReportScheduleInput) => {
  const res = await fetchData({
    endpoint: "/admin-reports/schedules",
    method: "POST",
    params: input,
  });
  return res?.data as ReportSchedule;
};

export const updateReportSchedule = async (
  id: string,
  input: Partial<CreateReportScheduleInput>,
) => {
  const res = await fetchData({
    endpoint: `/admin-reports/schedules/${id}`,
    method: "PUT",
    params: input,
  });
  return res?.data as ReportSchedule;
};

export const toggleReportSchedule = async (id: string, isActive: boolean) => {
  const res = await fetchData({
    endpoint: `/admin-reports/schedules/${id}/toggle`,
    method: "PATCH",
    params: { isActive },
  });
  return res?.data as ReportSchedule;
};

export const deleteReportSchedule = async (id: string) => {
  await fetchData({
    endpoint: `/admin-reports/schedules/${id}`,
    method: "DELETE",
  });
};

export const sendReportScheduleNow = async (id: string) => {
  const res = await fetchData({
    endpoint: `/admin-reports/schedules/${id}/send-now`,
    method: "POST",
  });
  return {
    success: Boolean(res?.success),
    message: (res?.message as string) ?? "",
    data: res?.data as SendScheduleResult,
  };
};

export const getEmailPipelineHealth = async () => {
  const res = await fetchData({
    endpoint: "/admin-reports/email-health",
    method: "GET",
  });
  return res?.data as EmailPipelineHealth;
};
