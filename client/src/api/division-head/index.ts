import { fetchData } from "..";
import type {
  RestampingEvent,
  CandidateRestampingEvent,
  RenewalEvent,
  PaginationMeta,
  LeReapplyEvent,
  ReOnboardingEvent,
} from "@/api/division-er";

/** Division head dashboard summary response */
export type DivisionHeadDashboardSummary = {
  counts: {
    total: number;
    pending: number;
    inProgress: number;
    approved: number;
    rejected: number;
    cancelled: number;
    reverted: number;
    correctionRequested: number;
    active: number;
  };
  recentActivity: Array<{
    id: string;
    candidateId: string;
    candidateName: string;
    formStatus: string | null;
    action: string;
    role: string;
    actedBy: { id: string; name: string; email: string } | null;
    actedAt: string;
    comment?: string;
  }>;
  lastUpdated: string;
};

/** GET division head dashboard summary (counts, recent activity). */
export const getDivisionHeadDashboardSummary = async (
  scope: { divisionCode?: string; subdivisionCode?: string } = {},
) => {
  try {
    const query = new URLSearchParams();
    if (scope.divisionCode) query.set("divisionCode", scope.divisionCode);
    if (scope.subdivisionCode)
      query.set("subdivisionCode", scope.subdivisionCode);
    const qs = query.toString();
    const res = await fetchData({
      endpoint: `/onboarding/division/dashboard-summary${qs ? `?${qs}` : ""}`,
      method: "GET",
      cache: "no-store",
    });
    return res as {
      success: boolean;
      data: DivisionHeadDashboardSummary;
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export type DivisionHeadPeriodCounts = {
  received: number;
  pending: number;
  approved: number;
  reverted: number;
  correctionRequested: number;
};

/** Division head dashboard stats: counts for a date, per month of a year, per year. */
export type DivisionHeadDashboardStats = {
  /** The user's divisions / sub-divisions (filter options). */
  divisions: Array<{
    code: string;
    name: string;
    subDivisions: Array<{ code: string; name: string }>;
  }>;
  day: DivisionHeadPeriodCounts & { date: string };
  year: string;
  months: Array<DivisionHeadPeriodCounts & { month: string }>;
  years: Array<DivisionHeadPeriodCounts & { year: string }>;
  lastUpdated: string;
};

/** GET division head dashboard stats. date = YYYY-MM-DD, year = YYYY; both default to today on the server. */
export const getDivisionHeadDashboardStats = async (params: {
  date?: string;
  year?: string;
  divisionCode?: string;
  subdivisionCode?: string;
}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  const qs = query.toString();
  const res = await fetchData({
    endpoint: `/onboarding/division/division-head/dashboard-stats${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: DivisionHeadDashboardStats };
};

// ─── Joined candidates confirmation ────────────────────────────────────────────

export type DivisionHeadJoinedCandidate = {
  id: string;
  name: string;
  email: string;
  contactNumber: string | null;
  designation: { title?: string } | null;
  employmentType: string;
  divisionCode: string;
  subDivisionCode: string | null;
  subDivisionName: string | null;
  divisionName: string | null;
  isExpat: boolean;
  commencementDate: string;
  joiningDate: string | null;
  divisionHeadConfirmed: boolean;
  hrbpConfirmed: boolean;
  joinedAt: string;
};

/** GET candidates marked joined by Division ER, scoped to this Division Head's division. */
export const getDivisionHeadJoinedCandidates = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}) => {
  try {
    const query = new URLSearchParams();
    if (params?.page) query.set("page", String(params.page));
    if (params?.limit) query.set("limit", String(params.limit));
    if (params?.search?.trim()) query.set("search", params.search.trim());
    const qs = query.toString();

    const res = await fetchData({
      endpoint: `/onboarding/division/division-head/joined-candidates${qs ? `?${qs}` : ""}`,
      method: "GET",
      cache: "no-store",
    });
    return res as {
      success: boolean;
      data: {
        items: DivisionHeadJoinedCandidate[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
      };
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Confirm a candidate joined (Division Head step, after Division ER has marked joined). */
export const confirmDivisionHeadJoined = async (candidateId: string) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/division/division-head/confirm-joined/${candidateId}`,
      method: "PATCH",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

// ─── Restamping approval ──────────────────────────────────────────────────────

/** GET all restamping events scoped to the division head's division (any status). */
export const getAllRestampingEvents = async (params?: {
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
    endpoint: `/onboarding/division/restamping-events?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** GET all candidate restamping events scoped to the division head's division (any status). */
export const getAllCandidateRestampingEvents = async (params?: {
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
    endpoint: `/onboarding/division/candidate-restamping-events?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** GET restamping events pending approval at the Division Head's role. */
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

/** GET candidate restamping events pending approval at the current user's role. */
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

// ─── RV Renewal approval ──────────────────────────────────────────────────────

/** GET renewal events pending approval at the division head's role. */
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

/** GET all renewal events scoped to the division head's division (any status). */
export const getAllRenewalEvents = async (params?: {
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
    endpoint: `/visa/rv-renewal/events?${query.toString()}`,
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

export interface BulkApproveRenewalResult {
  approvedCount: number;
  failedCount: number;
  fullyApprovedCount: number;
  results: { eventId: string; success: boolean; fullyApproved: boolean; message: string }[];
}

/** POST approve several renewal events at once (max 50); failures don't stop the rest. */
export const bulkApproveRenewals = async (
  eventIds: string[],
  comment?: string,
): Promise<BulkApproveRenewalResult> => {
  const res = await fetchData({
    endpoint: `/visa/rv-renewal/events/bulk-approve`,
    method: "POST",
    params: { eventIds, comment },
  });
  return res.data;
};

/**
 * Approve renewal events in small sequential batches (5 per request), so a large
 * selection doesn't outlive proxy/load-balancer timeouts. Sums the counts and joins the
 * results of every request; `error` is set if a request was rejected outright, in which
 * case later requests were not sent.
 */
export const bulkApproveRenewalsInBatches = async (
  eventIds: string[],
  comment?: string,
  onProgress?: (processed: number, total: number) => void,
  batchSize = 5,
): Promise<BulkApproveRenewalResult & { error?: string }> => {
  const result: BulkApproveRenewalResult = {
    approvedCount: 0,
    failedCount: 0,
    fullyApprovedCount: 0,
    results: [],
  };
  const total = eventIds.length;
  onProgress?.(0, total);

  for (let i = 0; i < total; i += batchSize) {
    const batch = eventIds.slice(i, i + batchSize);
    let res: BulkApproveRenewalResult;
    try {
      res = await bulkApproveRenewals(batch, comment);
    } catch (err) {
      return {
        ...result,
        error: err instanceof Error ? err.message : "Bulk approval failed",
      };
    }
    result.approvedCount += res?.approvedCount ?? 0;
    result.failedCount += res?.failedCount ?? 0;
    result.fullyApprovedCount += res?.fullyApprovedCount ?? 0;
    result.results.push(...(res?.results ?? []));
    onProgress?.(Math.min(i + batchSize, total), total);
  }

  return result;
};

/* -------------------------------------------------------------------------- */
/*                     LE REAPPLY APPROVAL WORKFLOW                           */
/* -------------------------------------------------------------------------- */

/** GET LE reapply events pending approval at the division head's role. */
export const getLeReapplyEventsForApproval = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{ success: boolean; events: LeReapplyEvent[]; pagination: PaginationMeta }> => {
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
}): Promise<{ success: boolean; events: LeReapplyEvent[]; pagination: PaginationMeta }> => {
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

/** POST approve or reject a LE reapply event approval step. */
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

/* -------------------------------------------------------------------------- */
/*                     RE-ONBOARDING APPROVAL WORKFLOW                        */
/* -------------------------------------------------------------------------- */

/** GET re-onboarding events pending approval at the division head's role. */
export const getReOnboardingEventsForApproval = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{ success: boolean; events: ReOnboardingEvent[]; pagination: PaginationMeta }> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search) query.set("search", params.search);
  const res = await fetchData({
    endpoint: `/onboarding/division/re-onboarding-events/pending-approval?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export const getReOnboardingApprovalHistory = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{ success: boolean; events: ReOnboardingEvent[]; pagination: PaginationMeta }> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search) query.set("search", params.search);
  const res = await fetchData({
    endpoint: `/onboarding/division/re-onboarding-events/history?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** POST approve or reject a re-onboarding event approval step. */
export const actOnReOnboardingApproval = async (
  eventId: string,
  action: "APPROVE" | "REJECT",
  comment?: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/division/re-onboarding-events/${eventId}/act`,
    method: "POST",
    params: { action, comment },
  });
  return res as any;
};

/* -------------------------------------------------------------------------- */
/*              CANCEL / WITHDRAW DIVISION HEAD APPROVAL WORKFLOW             */
/* -------------------------------------------------------------------------- */

export type CancelWithdrawApprovalRequest = {
  id: string;
  formId: string;
  type: "CANCEL" | "WITHDRAW";
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  comment: string | null;
  createdAt: string;
  decidedAt: string | null;
  form: { id: string; candidateName: string; status: string };
  requestedByUser: { id: string; name: string; email: string };
};

/** GET cancel/withdraw requests pending the division head's approval. */
export const getCancelWithdrawApprovals = async (params?: {
  page?: number;
  limit?: number;
}): Promise<{
  success: boolean;
  data: CancelWithdrawApprovalRequest[];
  pagination: PaginationMeta;
}> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  const res = await fetchData({
    endpoint: `/onboarding/division/cancel-withdraw-approvals?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** POST approve or reject a pending cancel/withdraw request. */
export const actOnCancelWithdrawApproval = async (
  requestId: string,
  action: "APPROVE" | "REJECT",
  comment?: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/division/cancel-withdraw-approvals/${requestId}/act`,
    method: "POST",
    params: { action, comment },
  });
  return res as any;
};
