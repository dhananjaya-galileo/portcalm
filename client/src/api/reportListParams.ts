import { fetchData } from "@/api";

export type ReportListParams = {
  page?: number;
  limit?: number;
  search?: string;
  divisionCode?: string;
  subDivisionCode?: string;
  from?: string;
  to?: string;
  month?: string;
  status?: string;
  employmentStatus?: string;
  division?: string;
  task?: string;
  submittedFrom?: string;
  submittedTo?: string;
  completedFrom?: string;
  completedTo?: string;
  gender?: string;
  nationality?: string;
  joinedStatus?: string;
  contractType?: string;
  recommendedAction?: string;
  minAge?: string;
  maxAge?: string;
  /** Fetch all rows (exports). */
  all?: boolean;
};

export type ReportsPaginatedPayload<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export interface ReportsListResponse<T> {
  success: boolean;
  message: string;
  data: ReportsPaginatedPayload<T>;
}

export function appendReportListParams(
  searchParams: URLSearchParams,
  params?: ReportListParams,
) {
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.from) searchParams.set("from", params.from);
  if (params?.to) searchParams.set("to", params.to);
  if (params?.month) searchParams.set("month", params.month);
  if (params?.status) searchParams.set("status", params.status);
  if (params?.employmentStatus) {
    searchParams.set("employmentStatus", params.employmentStatus);
  }
  if (params?.division) searchParams.set("division", params.division);
  if (params?.task) searchParams.set("task", params.task);
  if (params?.submittedFrom) searchParams.set("submittedFrom", params.submittedFrom);
  if (params?.submittedTo) searchParams.set("submittedTo", params.submittedTo);
  if (params?.completedFrom) searchParams.set("completedFrom", params.completedFrom);
  if (params?.completedTo) searchParams.set("completedTo", params.completedTo);
  if (params?.gender) searchParams.set("gender", params.gender);
  if (params?.nationality) searchParams.set("nationality", params.nationality);
  if (params?.joinedStatus) searchParams.set("joinedStatus", params.joinedStatus);
  if (params?.contractType) searchParams.set("contractType", params.contractType);
  if (params?.recommendedAction) {
    searchParams.set("recommendedAction", params.recommendedAction);
  }
  if (params?.minAge) searchParams.set("minAge", params.minAge);
  if (params?.maxAge) searchParams.set("maxAge", params.maxAge);
  if (params?.all) searchParams.set("all", "true");
  if (params?.divisionCode && params.divisionCode !== "all") {
    searchParams.set("divisionCode", params.divisionCode);
  }
  if (params?.subDivisionCode && params.subDivisionCode !== "all") {
    searchParams.set("subDivisionCode", params.subDivisionCode);
  }
}

/** Normalize API payload whether legacy array or paginated object. */
export function unwrapReportItems<T>(
  data: T[] | ReportsPaginatedPayload<T> | undefined | null,
): T[] {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  return data.items ?? [];
}

export async function fetchPaginatedReport<T>(
  path: string,
  params?: ReportListParams,
): Promise<ReportsListResponse<T>> {
  const searchParams = new URLSearchParams();
  appendReportListParams(searchParams, params);
  const query = searchParams.toString();
  const endpoint = `${path}${query ? `?${query}` : ""}`;
  const res = await fetchData({
    endpoint,
    method: "GET",
    cache: "no-store",
  });
  return res as ReportsListResponse<T>;
}
