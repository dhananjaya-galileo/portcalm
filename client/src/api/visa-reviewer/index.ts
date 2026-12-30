import { fetchData } from "..";
import type { RestampingEvent, CandidateRestampingEvent, RenewalEvent, PaginationMeta } from "@/api/division-er";

export type VisaReviewerStatus = "PENDING" | "APPROVED" | "RETURNED";

export type VisaReviewerCandidate = {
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
  employmentType?: string;
  candidateName?: string;
  candidateType?: string;
  status?: string;
  currentStepOrder?: number;
  workflowName?: string;
  employeeNo?: string | null;
  nameWithInitials?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  commencementDate?: string;
  createdAt?: string;
  updatedAt?: string;
  divisionErMarkJoined?: boolean;
  onBoardingReviewerConfirmed?: boolean;
  profilePhotoUrl?: string | null;
    currentWorkflowStage?: string | null;
    receivedAt?:string |null;
    receivedFrom?:string |null;
    subDivisionName?:string |null;
    divisionName?:string |null;

};

export interface VisaReviewerStatsResponse {
  success: boolean;
  data?: {
    total: number;
    pending: number;
    approved: number;
    reverted: number;
  };
  message?: string;
}

/** GET visa reviewer dashboard summary (counts in one call). */
export const getVisaReviewerDashboardSummary =
  async (): Promise<VisaReviewerStatsResponse> => {
    try {
      const res = await fetchData({
        endpoint: "/visa/visa-reviewer/dashboard-summary",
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

export interface VisaReviewerPagination {
  totalCount: number;
  totalPages: number;
  currentPage: number;
  limit: number;
}

export interface GetAllCandidatesParams {
  page?: number;
  limit?: number;
  search?: string;
  entryType?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  nationality?: string;
  employmentType?: string;
  pendingPoliceClearance?: boolean;
  createdFrom?: string;
  createdTo?: string;

  stageFilter?: string;
  /** Dashboard stat card + day: only the candidates behind that number. */
  statsCard?: string;
  statsDate?: string;
}

// Get all candidates with optional status, pagination, and filters
export const getAllCandidatesByVisaReviewer = async (
  status?: VisaReviewerStatus,
  params?: GetAllCandidatesParams
): Promise<{
  success: boolean;
  data?: VisaReviewerCandidate[];
  pagination?: VisaReviewerPagination;
  message?: string;
}> => {
  const searchParams = new URLSearchParams();
  if (status) searchParams.set("status", status);
  if (params?.page != null) searchParams.set("page", String(params.page));
  if (params?.limit != null) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim())
    searchParams.set("search", params.search.trim());
  if (params?.entryType?.trim())
    searchParams.set("entryType", params.entryType.trim());
  if (params?.divisionCode?.trim())
    searchParams.set("divisionCode", params.divisionCode.trim());
  if (params?.subdivisionCode?.trim())
    searchParams.set("subdivisionCode", params.subdivisionCode.trim());
  if (params?.nationality?.trim())
    searchParams.set("nationality", params.nationality.trim());
  if (params?.employmentType?.trim())
    searchParams.set("employmentType", params.employmentType.trim());
  if (params?.pendingPoliceClearance)
    searchParams.set("pendingPoliceClearance", "true");
  if (params?.createdFrom) searchParams.set("createdFrom", params.createdFrom);
  if (params?.createdTo) searchParams.set("createdTo", params.createdTo);
  if (params?.stageFilter) searchParams.set("stageFilter", params.stageFilter);
  if (params?.statsCard && params.statsDate) {
    searchParams.set("statsCard", params.statsCard);
    searchParams.set("statsDate", params.statsDate);
  }

  const qs = searchParams.toString();
  const endpoint = `/visa/visa-reviewer/get-all-candidates${qs ? `?${qs}` : ""}`;

  try {
    const res = await fetchData({
      endpoint,
      method: "GET",
      cache: "no-store",
    });

    const rawData = res?.data;
    if (res?.success && Array.isArray(rawData)) {
      const transformedData = rawData.map((candidate: any) => ({
        ...candidate,
        candidateName: candidate.fullName || candidate.nameWithInitials,
        candidateType: candidate.isExpat ? "Expat" : "Local",
        workflowName: candidate.entryType || "Visa Application",
      }));

      return {
        success: true,
        data: transformedData,
        pagination: res?.pagination,
      };
    }

    return {
      success: false,
      message: res?.message || "Failed to load data",
    };
  } catch (error: any) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to load candidates",
    };
  }
};

/** Export visa reviewer candidates (respecting current search/filters) as an Excel file (blob). */
export const exportVisaReviewerCandidatesExcel = async (
  status?: VisaReviewerStatus,
  params?: GetAllCandidatesParams
): Promise<Blob> => {
  const searchParams = new URLSearchParams();
  // A clicked stat card sets the records; the page's own status is not applied.
  if (params?.statsCard && params.statsDate) {
    searchParams.set("statsCard", params.statsCard);
    searchParams.set("statsDate", params.statsDate);
  } else if (status) searchParams.set("status", status);
  if (params?.search?.trim())
    searchParams.set("search", params.search.trim());
  if (params?.entryType?.trim())
    searchParams.set("entryType", params.entryType.trim());
  if (params?.divisionCode?.trim())
    searchParams.set("divisionCode", params.divisionCode.trim());
  if (params?.subdivisionCode?.trim())
    searchParams.set("subdivisionCode", params.subdivisionCode.trim());
  if (params?.nationality?.trim())
    searchParams.set("nationality", params.nationality.trim());
  if (params?.employmentType?.trim())
    searchParams.set("employmentType", params.employmentType.trim());
  if (params?.pendingPoliceClearance)
    searchParams.set("pendingPoliceClearance", "true");
  if (params?.createdFrom) searchParams.set("createdFrom", params.createdFrom);
  if (params?.createdTo) searchParams.set("createdTo", params.createdTo);
  if (params?.stageFilter) searchParams.set("stageFilter", params.stageFilter);

  const qs = searchParams.toString();
  const blob = await fetchData({
    endpoint: `/visa/visa-reviewer/get-all-candidates/export-excel${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  });
  return blob as Blob;
};

/** Stats use dashboard-summary API (counts only, no full list). */
export const getVisaReviewerStats =
  async (): Promise<VisaReviewerStatsResponse> => {
    return getVisaReviewerDashboardSummary();
  };

// Request Correction API
export const requestCorrectionByVisaReviewer = async (
  id: string,
  comment?: string
): Promise<{
  success: boolean;
  data?: any;
  message?: string;
}> => {
  try {
    const res = await fetchData({
      endpoint: `/visa/${id}/visa-reviewer/request-correction`,
      method: "POST",
      params: {
        comment: comment || "",
      },
    });

    return {
      success: res?.success || false,
      data: res?.data,
      message: res?.message || "Correction request submitted",
    };
  } catch (error: any) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to submit correction request",
    };
  }
};

// Approve Candidate API
export const approveCandidateByVisaReviewer = async (
  id: string,
  comment?: string
): Promise<{
  success: boolean;
  data?: any;
  message?: string;
}> => {
  try {
    const res = await fetchData({
      endpoint: `/visa/${id}/visa-reviewer/approve`,
      method: "POST",
      params: {
        comment: comment || "",
      },
    });

    return {
      success: res?.success || false,
      data: res?.data,
      message: res?.message || "Candidate approved successfully",
    };
  } catch (error: any) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to approve candidate",
    };
  }
};

// ─── Restamping approval ──────────────────────────────────────────────────────

/** GET restamping events pending approval at the Visa Reviewer's role. */
export const getRestampingEventsForApproval = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{
  success: boolean;
  events: RestampingEvent[];
  pagination: PaginationMeta;
}> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search) query.set("search", params.search);
  const res = await fetchData({
    endpoint: `/onboarding/division/restamping-events/pending-approval?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** POST approve or reject a restamping event approval step. */
export const actOnRestampingApproval = async (
  eventId: string,
  action: "APPROVE" | "REJECT",
  comment?: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/division/restamping-events/${eventId}/act`,
    method: "POST",
    params: { action, comment },
  });
  return res as any;
};

/** GET candidate restamping events pending approval at the Visa Reviewer's role. */
export const getCandidateRestampingEventsForApproval = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{
  success: boolean;
  events: CandidateRestampingEvent[];
  pagination: PaginationMeta;
}> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search) query.set("search", params.search);
  const res = await fetchData({
    endpoint: `/onboarding/division/candidate-restamping-events/pending-approval?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** POST approve or reject a candidate restamping event approval step. */
export const actOnCandidateRestampingApproval = async (
  eventId: string,
  action: "APPROVE" | "REJECT",
  comment?: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/division/candidate-restamping-events/${eventId}/act`,
    method: "POST",
    params: { action, comment },
  });
  return res as any;
};

// ─── RV Renewal approval ──────────────────────────────────────────────────────

/** GET renewal events pending approval at the current user's role. */
export const getRenewalEventsForApproval = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{
  success: boolean;
  events: RenewalEvent[];
  pagination: PaginationMeta;
}> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search) query.set("search", params.search);
  const res = await fetchData({
    endpoint: `/visa/rv-renewal/approvals?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** GET police clearance status for a specific candidate (candidate + dependents). */
export const getCandidatePoliceClearanceStatus = async (candidateId: string) => {
  const res = await fetchData({
    endpoint: `/visa/${candidateId}/visa-team-head/police-clearance-status`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** GET expat candidates who have an offer letter approved but haven't uploaded police clearance yet. */
export const getPoliceClearancePendingForReviewer = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page != null) searchParams.set("page", String(params.page));
  if (params?.limit != null) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  const res = await fetchData({
    endpoint: `/visa/visa-team-head/awaiting-police-clearance?${searchParams.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** POST approve or reject a renewal event approval step. */
export const actOnRenewalApproval = async (
  eventId: string,
  action: "APPROVE" | "REJECT",
  comment?: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/visa/rv-renewal/events/${eventId}/action`,
    method: "POST",
    params: { action, comment },
  });
  return res as any;
};

export type VisaReviewerPeriodCounts = {
  received: number;
  pending: number;
  approved: number;
  reverted: number;
};

/** Visa Reviewer dashboard stats: counts for a date, per month of a year, per year. */
export type VisaReviewerPeriodStats = {
  day: VisaReviewerPeriodCounts & { date: string };
  year: string;
  months: Array<VisaReviewerPeriodCounts & { month: string }>;
  years: Array<VisaReviewerPeriodCounts & { year: string }>;
  lastUpdated: string;
};

/** GET Visa Reviewer date-based stats. date = YYYY-MM-DD, year = YYYY; both default to today on the server. */
export const getVisaReviewerPeriodStats = async (params: {
  date?: string;
  year?: string;
}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  const qs = query.toString();
  const res = await fetchData({
    endpoint: `/visa/visa-reviewer/dashboard-stats${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: VisaReviewerPeriodStats };
};
