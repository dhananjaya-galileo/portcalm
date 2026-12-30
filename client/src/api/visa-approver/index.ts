import { fetchData } from "..";

export type VisaApproverStatus = "PENDING" | "APPROVED" | "RETURNED" | "all";

export type VisaApproverCandidate = {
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
  /** Role key of whoever currently holds the pending step (e.g. VISA_REVIEWER) */
  currentWorkflowStage?: string | null;
  /** Role key of the person who forwarded the request to the current stage */
  receivedFrom?: string | null;
  /** ISO timestamp when the current pending step was created (i.e. arrived at stage) */
  receivedAt?: string | null;
  divisionName?:string | null;
  subDivisionName?:string | null;
};

export type VisaApproverPaginatedResponse = {
  success: boolean;
  data?: VisaApproverCandidate[];
  total?: number;
  page?: number;
  limit?: number;
  message?: string;
};

/** GET candidates with server-side search, entry-type filter, sort, and pagination. */
export const getVisaApproverCandidatesByStatus = async (params: {
  status?: VisaApproverStatus;
  page?: number;
  limit?: number;
  search?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  entryType?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  createdFrom?: string;
  createdTo?: string;
  stageFilter?: string;
  /** Dashboard stat card + day: only the candidates behind that number. */
  statsCard?: string;
  statsDate?: string;
}): Promise<VisaApproverPaginatedResponse> => {
  const { status, page = 1, limit = 10, search, divisionCode, subdivisionCode, entryType, sortBy, sortOrder, createdFrom, createdTo, stageFilter } = params;

  const query = new URLSearchParams();
  if (status && status !== "all") query.set("status", status);
  query.set("page", String(page));
  query.set("limit", String(limit));
  if (search?.trim()) query.set("search", search.trim());
  if (divisionCode) query.set("divisionCode", divisionCode);
  if (subdivisionCode) query.set("subdivisionCode", subdivisionCode);
  if (entryType && entryType !== "all") query.set("entryType", entryType);
  if (sortBy) query.set("sortBy", sortBy);
  if (sortOrder) query.set("sortOrder", sortOrder);
  if (createdFrom) query.set("createdFrom", createdFrom);
  if (createdTo) query.set("createdTo", createdTo);
  if (stageFilter) query.set("stageFilter", stageFilter);
  if (params.statsCard && params.statsDate) {
    query.set("statsCard", params.statsCard);
    query.set("statsDate", params.statsDate);
  }

  try {
    const res = await fetchData({
      endpoint: `/visa/visa-approver/get-all-candidates?${query.toString()}`,
      method: "GET",
      cache: "no-store",
    });

    if (res?.success && Array.isArray(res.data)) {
      const transformedData = res.data.map((candidate: any) => ({
        ...candidate,
        candidateName: candidate.fullName || candidate.nameWithInitials,
        candidateType: candidate.isExpat ? "Expat" : "Local",
        workflowName: candidate.entryType || "Visa Application",
      }));

      return {
        success: true,
        data: transformedData,
        total: res.total ?? transformedData.length,
        page: res.page ?? page,
        limit: res.limit ?? limit,
      };
    }

    return { success: false, message: res?.message || "Failed to load data" };
  } catch (error: any) {
    return {
      success: false,
      message: error instanceof Error ? error.message : "Failed to load candidates",
    };
  }
};

/** GET candidate by id (for detail page). Uses /visa/:candidateId/visa-approver/review */
export const getVisaApproverCandidateById = async (
  candidateId: string
): Promise<any> => {
  try {
    const res = await fetchData({
      endpoint: `/visa/${candidateId}/visa-approver/review`,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error: any) {
    throw new Error(
      error?.message || `Failed to fetch candidate details: ${candidateId}`
    );
  }
};

/** POST approve candidate. */
export const approveVisaApprover = async (
  candidateId: string,
  comment?: string
): Promise<{ success: boolean; data?: any; message?: string }> => {
  try {
    const res = await fetchData({
      endpoint: `/visa/${candidateId}/visa-approver/approve`,
      method: "POST",
      params: { comment: comment || "" },
    });
    return {
      success: res?.success ?? false,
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

import type { RestampingEvent, CandidateRestampingEvent, RenewalEvent, PaginationMeta } from "@/api/division-er";

/** GET restamping events pending approval at the Visa Approver's role. */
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

/** GET candidate restamping events pending approval at the Visa Approver's role. */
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

/** GET renewal events pending approval at the Visa Approver's role. */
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
export const getPoliceClearancePendingForApprover = async (params?: {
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

/** POST request correction. */
export const requestCorrectionVisaApprover = async (
  candidateId: string,
  comment?: string
): Promise<{ success: boolean; data?: any; message?: string }> => {
  try {
    const res = await fetchData({
      endpoint: `/visa/${candidateId}/visa-approver/request-correction`,
      method: "POST",
      params: { comment: comment || "" },
    });
    return {
      success: res?.success ?? false,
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

/* -------------------------------------------------------------------------- */
/*                     LE REAPPLY APPROVAL WORKFLOW                           */
/* -------------------------------------------------------------------------- */

export const getLeReapplyEventsForApproval = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{ success: boolean; events: import("@/api/division-er").LeReapplyEvent[]; pagination: PaginationMeta }> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search) query.set("search", params.search);
  const res = await fetchData({
    endpoint: `/onboarding/division/le-reapply-approval-events/pending-approval?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export const getLeReapplyApprovalHistory = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{ success: boolean; events: import("@/api/division-er").LeReapplyEvent[]; pagination: PaginationMeta }> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search) query.set("search", params.search);
  const res = await fetchData({
    endpoint: `/onboarding/division/le-reapply-approval-events/history?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export const actOnLeReapplyApproval = async (
  eventId: string,
  action: "APPROVE" | "REJECT",
  comment?: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/division/le-reapply-approval-events/${eventId}/act`,
    method: "POST",
    params: { action, comment },
  });
  return res as any;
};

export type VisaApproverPeriodCounts = {
  received: number;
  pending: number;
  approved: number;
  reverted: number;
};

/** Visa Approver dashboard stats: counts for a date, per month of a year, per year. */
export type VisaApproverPeriodStats = {
  day: VisaApproverPeriodCounts & { date: string };
  year: string;
  months: Array<VisaApproverPeriodCounts & { month: string }>;
  years: Array<VisaApproverPeriodCounts & { year: string }>;
  lastUpdated: string;
};

/** GET Visa Approver date-based stats. date = YYYY-MM-DD, year = YYYY; both default to today on the server. */
export const getVisaApproverPeriodStats = async (params: {
  date?: string;
  year?: string;
}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  const qs = query.toString();
  const res = await fetchData({
    endpoint: `/visa/visa-approver/dashboard-stats${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: VisaApproverPeriodStats };
};
