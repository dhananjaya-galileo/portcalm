import { fetchData } from "..";

export type PoeaStatus = "PENDING" | "APPROVED" | "RETURNED";

export type PoeaCandidate = {
  id: string;
  fullName: string;
  employeeId?: string;
  email?: string;
  contactNumber?: string;
  positionAppliedFor?: string;
  designation?: string;
  nationality?: string;
  entryType?: string;
  isExpat?: boolean;
  status?: string;
  employeeNo?: string | null;
  nameWithInitials?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  commencementDate?: string;
  createdAt?: string;
  updatedAt?: string;
  receivedFrom?: string;
  currentWorkflowStage?: string;
  receivedAt?: string;
  divisionName?: string;
  subDivisionName?: string;
  visaImmigration?: {
    passportNumber?: string;
    poeaClearanceDate?: string;
  };
  profilePhotoUrl?: string | null;
};

export interface PoeaCandidatesResponse {
  success: boolean;
  data: PoeaCandidate[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  message?: string;
}



/** GET candidate by id (for detail page). Uses /visa/:candidateId/poea-visa-processor/review */
export const getPoeaCandidateById = async (
  candidateId: string
): Promise<any> => {
  try {
    const res = await fetchData({
      endpoint: `/visa/${candidateId}/poea-visa-processor/review`,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error: unknown) {
    throw new Error(
      error instanceof Error
        ? error.message
        : `Failed to fetch candidate details: ${candidateId}`
    );
  }
};

/** POST approve candidate (POEA processor). */
export const approvePoea = async (
  candidateId: string,
  comment?: string
): Promise<{ success: boolean; data?: unknown; message?: string }> => {
  try {
    const res = await fetchData({
      endpoint: `/visa/${candidateId}/poea-visa-processor/approve`,
      method: "POST",
      params: { comment: comment ?? "" },
    });
    return {
      success: res?.success ?? false,
      data: res?.data,
      message: res?.message || "Candidate approved successfully",
    };
  } catch (error: unknown) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to approve candidate",
    };
  }
};

/** POST request correction (POEA processor). */
export const requestCorrectionPoea = async (
  candidateId: string,
  comment?: string
): Promise<{ success: boolean; data?: unknown; message?: string }> => {
  try {
    const res = await fetchData({
      endpoint: `/visa/${candidateId}/poea-visa-processor/request-correction`,
      method: "POST",
      params: { comment: comment ?? "" },
    });
    return {
      success: res?.success ?? false,
      data: res?.data,
      message: res?.message || "Correction request submitted successfully",
    };
  } catch (error: unknown) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to submit correction request",
    };
  }
};

/** POST update POEA clearance date. */
export const updatePoeaClearanceDate = async (
  candidateId: string,
  poeaClearanceDate: string
): Promise<{ success: boolean; data?: unknown; message?: string }> => {
  try {
    const res = await fetchData({
      endpoint: `/visa/${candidateId}/poea-visa-processor/update-poea-clearance-date`,
      method: "POST",
      params: { poeaClearanceDate },
    });
    return {
      success: res?.success ?? false,
      data: res?.data,
      message: res?.message || "POEA clearance date updated successfully",
    };
  } catch (error: unknown) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to update POEA clearance date",
    };
  }
};

/** POST update airmail number (approved POEA candidates). */
export const updateAirmailNumber = async (
  candidateId: string,
  airmailNumber: string
): Promise<{ success: boolean; data?: unknown; message?: string }> => {
  try {
    const res = await fetchData({
      endpoint: `/visa/${candidateId}/poea-visa-processor/update-airmail-number`,
      method: "POST",
      params: { airmailNumber },
    });
    return {
      success: res?.success ?? false,
      data: res?.data,
      message: res?.message || "Airmail number updated successfully",
    };
  } catch (error: unknown) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to update airmail number",
    };
  }
};

/** GET POEA dashboard summary (total, pending, approved, reverted counts). */
export const getPoeaDashboardSummary = async (): Promise<{
  success: boolean;
  data?: {
    total: number;
    pending: number;
    approved: number;
    reverted: number;
  };
  message?: string;
}> => {
  try {
    const res = await fetchData({
      endpoint: "/visa/poea-visa-processor/dashboard-summary",
      method: "GET",
      cache: "no-store",
    });
    if (res?.success && res?.data) {
      return {
        success: true,
        data: {
          total: res.data.total ?? 0,
          pending: res.data.pending ?? 0,
          approved: res.data.approved ?? 0,
          reverted: res.data.reverted ?? 0,
          recentActivity: res.data.recentActivity ?? [],
          lastUpdated: res.data.lastUpdated,
        },
      };
    }
    return {
      success: false,
      message: res?.message ?? "Failed to load summary",
    };
  } catch (error: unknown) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to load summary",
    };
  }
};

/** Get all POEA candidates with optional status filter */
/** Get all POEA candidates with optional status filter */
export const getPoeaCandidates = async (
  status?: PoeaStatus,
  options?: {
    page?: number;
    limit?: number;
    search?: string;
    divisionCode?: string;
    subdivisionCode?: string;
    stageFilter?: string;
    sortBy?: string;
    sortOrder?: "asc" | "desc";
    /** Dashboard stat card + day: only the candidates behind that number. */
    statsCard?: string;
    statsDate?: string;
  }
): Promise<PoeaCandidatesResponse> => {
  const params = new URLSearchParams();
  if (options?.statsCard && options.statsDate) {
    params.append("statsCard", options.statsCard);
    params.append("statsDate", options.statsDate);
  }
  
  if (status) params.append("status", status);
  if (options?.page) params.append("page", String(options.page));
  if (options?.limit) params.append("limit", String(options.limit));
  if (options?.search) params.append("search", options.search);
  if (options?.divisionCode) params.append("divisionCode", options.divisionCode);
  if (options?.subdivisionCode) params.append("subdivisionCode", options.subdivisionCode);
  if (options?.stageFilter) params.append("stageFilter", options.stageFilter);
  if (options?.sortBy) params.append("sortBy", options.sortBy);
  if (options?.sortOrder) params.append("sortOrder", options.sortOrder);

  const queryString = params.toString();
  const endpoint = `/visa/poea-visa-processor/get-all-candidates${queryString ? `?${queryString}` : ""}`;

  try {
    const res = await fetchData({
      endpoint,
      method: "GET",
      cache: "no-store",
    });

    if (res?.success) {
      return {
        success: true,
        data: res.data ?? [],
        total: res.total ?? 0,
        page: res.page ?? 1,
        limit: res.limit ?? 10,
        totalPages: res.totalPages ?? 1,
      };
    }
    return {
      success: false,
      data: [],
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 1,
      message: res?.message || "Failed to load POEA candidates",
    };
  } catch (err: unknown) {
    return {
      success: false,
      data: [],
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 1,
      message: err instanceof Error ? err.message : "Failed to load POEA candidates",
    };
  }
};

export type PoeaPeriodCounts = {
  received: number;
  pending: number;
  approved: number;
  reverted: number;
};

/** POEA dashboard stats: counts for a date, per month of a year, per year. */
export type PoeaPeriodStats = {
  day: PoeaPeriodCounts & { date: string };
  year: string;
  months: Array<PoeaPeriodCounts & { month: string }>;
  years: Array<PoeaPeriodCounts & { year: string }>;
  lastUpdated: string;
};

/** GET POEA date-based stats. date = YYYY-MM-DD, year = YYYY; both default to today on the server. */
export const getPoeaPeriodStats = async (params: {
  date?: string;
  year?: string;
}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  const qs = query.toString();
  const res = await fetchData({
    endpoint: `/visa/poea-visa-processor/dashboard-stats${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: PoeaPeriodStats };
};
