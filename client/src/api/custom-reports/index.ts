import { fetchData } from "..";

/**
 * HR Data Analyst — Custom Report Builder API.
 * The catalog (datasets + columns) comes from the backend, so new columns
 * appear in the builder without frontend changes.
 */

// ==================== Types ====================

export type CustomReportDataset = "WORK_ITEMS" | "EMPLOYEES";
export type CustomReportColumnKind = "text" | "number" | "date";
export type CustomReportExportFormat = "csv" | "xlsx" | "pdf";

export interface CustomReportColumn {
  key: string;
  label: string;
  kind: CustomReportColumnKind;
  categorical?: boolean;
  defaultSelected?: boolean;
}

export interface CustomReportDatasetMeta {
  key: CustomReportDataset;
  label: string;
  description: string;
  dateColumn: string;
  dateLabel: string;
  columns: CustomReportColumn[];
}

export interface CustomReportConfig {
  dataset: CustomReportDataset;
  columns: string[];
  filters?: {
    dateFrom?: string;
    dateTo?: string;
    search?: string;
    values?: Record<string, string[]>;
  };
  groupBy?: string | null;
  sort?: { field: string; direction: "asc" | "desc" } | null;
}

export type CustomReportValue = string | number | null;
export type CustomReportRow = Record<string, CustomReportValue>;

export interface CustomReportResult {
  generatedAt: string;
  dataset: CustomReportDataset;
  columns: { key: string; label: string; kind: CustomReportColumnKind }[];
  groupBy: { key: string; label: string } | null;
  groups: { value: string; count: number }[];
  /** Each row carries `__group` (its group value) when grouped. */
  rows: CustomReportRow[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface CustomReportFilterOptions {
  dataset: CustomReportDataset;
  totalRows: number;
  options: Record<string, { value: string; count: number }[]>;
}

export interface SavedCustomReport {
  id: string;
  userId: string;
  name: string;
  dataset: CustomReportDataset;
  config: CustomReportConfig;
  createdAt: string;
  updatedAt: string;
}

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
}

const BASE = "/custom-reports";

async function request<T>(
  endpoint: string,
  method: "GET" | "POST" | "PUT" | "DELETE",
  data?: unknown,
): Promise<T> {
  const res = (await fetchData({
    endpoint: `${BASE}${endpoint}`,
    method,
    cache: "no-store",
    ...(data !== undefined ? { data } : {}),
  })) as ApiEnvelope<T>;
  return res.data;
}

// ==================== API Functions ====================

export const getCustomReportCatalog = () => request<CustomReportDatasetMeta[]>("/catalog", "GET");

export const getCustomReportFilterOptions = (dataset: CustomReportDataset) =>
  request<CustomReportFilterOptions>(`/filter-options?dataset=${dataset}`, "GET");

export const runCustomReport = (config: CustomReportConfig, page = 1, limit = 50) =>
  request<CustomReportResult>("/run", "POST", { config, page, limit });

export const exportCustomReport = async (
  config: CustomReportConfig,
  format: CustomReportExportFormat,
  title?: string,
): Promise<Blob> =>
  (await fetchData({
    endpoint: `${BASE}/export`,
    method: "POST",
    cache: "no-store",
    data: { config, format, title },
    responseType: "blob",
  })) as Blob;

export const getSavedCustomReports = () => request<SavedCustomReport[]>("/saved", "GET");

export const getSavedCustomReport = (id: string) =>
  request<SavedCustomReport>(`/saved/${encodeURIComponent(id)}`, "GET");

export const createSavedCustomReport = (name: string, config: CustomReportConfig) =>
  request<SavedCustomReport>("/saved", "POST", { name, config });

export const updateSavedCustomReport = (id: string, name: string, config: CustomReportConfig) =>
  request<SavedCustomReport>(`/saved/${encodeURIComponent(id)}`, "PUT", { name, config });

export const deleteSavedCustomReport = (id: string) =>
  request<null>(`/saved/${encodeURIComponent(id)}`, "DELETE");
