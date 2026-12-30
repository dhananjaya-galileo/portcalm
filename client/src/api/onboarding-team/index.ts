import { CandidateOnboardingStatus } from "@/types/candidate-onboarding-status";
import { extractId } from "@/utils/slug-id";
import { fetchData } from "..";
import type { PaginationMeta, ReOnboardingEvent } from "@/api/division-er";

export type ApprovedOfferLettersBySubdivisionRow = {
  subdivisionCode: string | null;
  subdivisionName: string;
  count: number;
};

/** Onboarding reviewer dashboard summary response */
export type OnboardingReviewerDashboardSummary = {
  counts: {
    total: number;
    pending: number;
    approved: number;
    reverted: number;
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

/** Onboarding approver dashboard summary response (same shape as reviewer). */
export type OnboardingApproverDashboardSummary =
  OnboardingReviewerDashboardSummary;

/** GET onboarding reviewer dashboard summary (counts, recent activity). */
export const getOnboardingReviewerDashboardSummary = async () => {
  try {
    const res = await fetchData({
      endpoint: "/onboarding/candidate/onboarding-reviewer/dashboard-summary",
      method: "GET",
      cache: "no-store",
    });
    return res as {
      success: boolean;
      data: OnboardingReviewerDashboardSummary;
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** GET onboarding approver dashboard summary (counts, recent activity). */
export const getOnboardingApproverDashboardSummary = async () => {
  try {
    const res = await fetchData({
      endpoint: "/onboarding/candidate/onboarding-approver/dashboard-summary",
      method: "GET",
      cache: "no-store",
    });
    return res as {
      success: boolean;
      data: OnboardingApproverDashboardSummary;
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export type ReviewerCandidatesPaginatedParams = {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  employmentType?: string;
  createdFrom?: string;
  createdTo?: string;
  /** Dashboard stat card + day: only the candidates behind that number. */
  statsCard?: string;
  statsDate?: string;
};

export type ReviewerCandidatesPaginatedResult = {
  success: boolean;
  data: Array<{
    id: string;
    employeeId: string | null;
    employeeNo: string | null;
    hrNo: string | null;
    fullName: string;
    nameWithInitials: string;
    email: string;
    contactNumber: string;
    positionAppliedFor: string;
    designation: { id: string; title: string } | null;
    divisionCode: string;
    subdivisionCode: string | null;
    employmentType: string | null;
    isExpat: boolean;
    nicOrPassport: string;
    commencementDate: string | null;
    contractEndDate: string | null;
    workLocation: string | null;
    createdAt: string;
    updatedAt: string;
    divisionErMarkJoined: boolean | null;
    onBoardingReviewerConfirmed: boolean | null;
    profilePhotoUrl: string | null;
  }>;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export const getOnboardingReviewerCandidatesPaginated = async (
  params: ReviewerCandidatesPaginatedParams = {},
): Promise<ReviewerCandidatesPaginatedResult> => {
  const query = new URLSearchParams();
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.status && params.status !== "all")
    query.set("status", params.status);
  if (params.divisionCode) query.set("divisionCode", params.divisionCode);
  if (params.subdivisionCode)
    query.set("subdivisionCode", params.subdivisionCode);
  if (params.employmentType) query.set("employmentType", params.employmentType);
  if (params.createdFrom) query.set("createdFrom", params.createdFrom);
  if (params.createdTo) query.set("createdTo", params.createdTo);
  if (params.statsCard && params.statsDate) {
    query.set("statsCard", params.statsCard);
    query.set("statsDate", params.statsDate);
  }
  const res = await fetchData({
    endpoint: `/onboarding/candidate/candidates-paginated?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as ReviewerCandidatesPaginatedResult;
};

export const getOnboardingReviewerCandidatesMetadata = async (): Promise<{
  success: boolean;
  data: {
    total: number;
    availableDivisions: string[];
    availableEmploymentTypes: string[];
  };
}> => {
  const res = await fetchData({
    endpoint: "/onboarding/candidate/candidates-meta",
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: {
      total: number;
      availableDivisions: string[];
      availableEmploymentTypes: string[];
    };
  };
};

export const getAllCandidateByOnboardingTeam = async (
  status?: CandidateOnboardingStatus,
) => {
  try {
    const endpoint = status
      ? `/onboarding/candidate/get-all-candidates?status=${status}`
      : `/onboarding/candidate/get-all-candidates`;
    const res = await fetchData({
      endpoint,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const getCandidateDetailsById = async (idOrSlugId: string) => {
  try {
    const id = extractId(idOrSlugId);
    const endpoint = `/onboarding/candidate/${id}`;
    const res = await fetchData({
      endpoint,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const approveCandidateByOnboardingReviewer = async (
  idOrSlugId: string,
  comment: string,
) => {
  try {
    const id = extractId(idOrSlugId);
    const res = await fetchData({
      endpoint: `/onboarding/${id}/reviewer/approve`,
      cache: "no-store",
      method: "POST",
      params: {
        comment: comment || "",
      },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const requestCorrectionByOnboardingReviewer = async (
  idOrSlugId: string,
  comment: string,
) => {
  try {
    const id = extractId(idOrSlugId);
    const res = await fetchData({
      endpoint: `/onboarding/${id}/reviewer/request-correction`,
      cache: "no-store",
      method: "POST",
      params: {
        comment: comment || "",
      },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

// Approver API functions
export const approveCandidateByOnboardingApprover = async (
  idOrSlugId: string,
  comment: string,
) => {
  try {
    const id = extractId(idOrSlugId);
    const res = await fetchData({
      endpoint: `/onboarding/${id}/approver/approve`,
      cache: "no-store",
      method: "POST",
      params: {
        comment: comment || "",
      },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const rejectCandidateByOnboardingApprover = async (
  id: string,
  comment: string,
) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/${id}/approver/reject`,
      cache: "no-store",
      method: "POST",
      params: {
        comment: comment || "",
      },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const requestCorrectionByOnboardingApprover = async (
  idOrSlugId: string,
  comment: string,
) => {
  try {
    const id = extractId(idOrSlugId);
    const res = await fetchData({
      endpoint: `/onboarding/${id}/approver/request-correction`,
      cache: "no-store",
      method: "POST",
      params: {
        comment: comment || "",
      },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export type OfferAcceptedFilterOption = {
  code: string;
  name: string;
};

export type OfferAcceptedSubdivisionFilterOption = OfferAcceptedFilterOption & {
  divisionCode: string;
};

export type OfferAcceptedListParams = {
  page?: number;
  limit?: number;
  search?: string;
  status?: "all" | "confirmed" | "pending";
  divisionCode?: string;
  subdivisionCode?: string;
  /** Fetch full list for client-side filtering (faster filter UX). */
  all?: boolean;
};

export type OfferAcceptedListResponse = {
  success: boolean;
  approvedOfferLettersBySubdivision?: ApprovedOfferLettersBySubdivisionRow[];
  filterOptions?: {
    divisions: OfferAcceptedFilterOption[];
    subdivisions: OfferAcceptedSubdivisionFilterOption[];
  };
  data: Array<{
    id: string;
    fullName: string | null;
    email: string;
    designation?: string | null;
    status: string;
    offerStatus: "accepted";
    divisionErMarkJoined: boolean | null;
    divisionHeadConfirmed?: boolean | null;
    hrbpConfirmed?: boolean | null;
    onBoardingReviewerConfirmed: boolean | null;
    offerRespondedAt?: string | null;
    joiningDate?: string | null;
    commencementDate?: string | null;
    [key: string]: unknown;
  }>;
  totalCount: number;
  page: number;
  limit: number;
  totalPages: number;
};

export const getAcceptOfferLetterByCandidate = async (
  params?: OfferAcceptedListParams,
) => {
  try {
    const searchParams = new URLSearchParams();
    if (params?.page != null) searchParams.set("page", String(params.page));
    if (params?.limit != null) searchParams.set("limit", String(params.limit));
    if (params?.search?.trim())
      searchParams.set("search", params.search.trim());
    if (params?.status && params.status !== "all")
      searchParams.set("status", params.status);
    if (params?.divisionCode)
      searchParams.set("divisionCode", params.divisionCode);
    if (params?.subdivisionCode)
      searchParams.set("subdivisionCode", params.subdivisionCode);
    if (params?.all) searchParams.set("all", "true");

    const query = searchParams.toString();
    const endpoint = `/onboarding/candidate/onboarding-reviewer/get-all-accepted-candidates${query ? `?${query}` : ""}`;
    const res = await fetchData({
      endpoint,
      cache: "no-store",
      method: "GET",
    });
    return res as OfferAcceptedListResponse;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const confirmUserByCandidateId = async (idOrSlugId: string) => {
  try {
    const id = extractId(idOrSlugId);
    const res = await fetchData({
      endpoint: `/onboarding/${id}/reviewer/confirm-onboarding-reviewer`,
      cache: "no-store",
      method: "PATCH",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const updateCandidateInductionCompletion = async (
  idOrSlugId: string,
  payload: {
    inductionCompleted: boolean;
    inductionDate?: string | null;
  },
) => {
  try {
    const id = extractId(idOrSlugId);
    const res = await fetchData({
      endpoint: `/onboarding/candidate/${id}/induction-completion`,
      cache: "no-store",
      method: "PATCH",
      params: payload,
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export type OnboardingInductionCandidateRow = {
  id: string;
  employeeId: string | null;
  employeeNo?: string | null;
  fullName: string | null;
  email: string | null;
  isExpat: boolean;
  entryType?: string | null;
  positionAppliedFor: string | null;
  divisionCode: string | null;
  subdivisionCode: string | null;
  nationality: string | null;
  commencementDate: string | null;
  inductionCompleted: boolean;
  inductionDate: string | null;
  inductionBooked?: boolean;
  inductionBookedDate?: string | null;
  inductionBookingNotes?: string | null;
  hcuAppointmentConfirm: boolean | null;
  isHcuCleared: boolean | null;
  onBoardingReviewerConfirmed?: boolean | null;
  visaImmigration: Array<{
    healthCheckAppointment: string | null;
    hcuBookedAppointmentTime: string | null;
    healthCheckResultStatus: string | null;
    passportNumber: string | null;
  }>;
};

export const getOnboardingInductionCandidates = async () => {
  try {
    const res = await fetchData({
      endpoint: "/onboarding/candidate/induction-candidates",
      method: "GET",
      cache: "no-store",
    });
    return res as {
      success: boolean;
      data: OnboardingInductionCandidateRow[];
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const bulkBookInduction = async (payload: {
  candidateIds: string[];
  inductionBookedDate: string;
  inductionBookingNotes?: string | null;
}) => {
  try {
    const res = await fetchData({
      endpoint: "/onboarding/candidate/bulk-induction-booking",
      method: "PATCH",
      params: payload,
    });
    return res as { success: boolean; message?: string };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Onboarding Reviewer can update the joining date at any time — no day-window restriction. */
export const updateJoiningDateByReviewer = async (
  idOrSlugId: string,
  joiningDate: string,
) => {
  try {
    const id = extractId(idOrSlugId);
    const res = await fetchData({
      endpoint: `/onboarding/${id}/reviewer/joining-date`,
      cache: "no-store",
      method: "PATCH",
      params: { joiningDate },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** GET /hris/contract-renewals – list approved contract renewals for Onboarding Team */
export const getPendingContractRenewals = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}) => {
  try {
    const sp = new URLSearchParams();
    if (params?.page != null) sp.set("page", String(params.page));
    if (params?.limit != null) sp.set("limit", String(params.limit));
    if (params?.search) sp.set("search", params.search);
    const qs = sp.toString();
    const res = await fetchData({
      endpoint: `/hris/contract-renewals${qs ? `?${qs}` : ""}`,
      method: "GET",
      cache: "no-store",
    });
    return res as unknown;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** POST /hris/contract-renewals/:reviewId/generate – Onboarding Reviewer fills in fields, generates DOCX */
export const generateContractRenewalDoc = async (
  reviewId: string,
  data: {
    commencementDate: string;
    contractEndDate: string;
    basicSalary?: number;
    probationPeriod?: number;
    shiftTime?: string;
    workLocation?: string;
  },
) => {
  try {
    const res = await fetchData({
      endpoint: `/hris/contract-renewals/${reviewId}/generate`,
      method: "POST",
      cache: "no-store",
      params: data,
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** POST /hris/contract-renewals/:reviewId/approve – GM approves with optional signature */
import { submitFormData } from "..";

export const approveContractRenewalByGm = async (
  reviewId: string,
  signature?: File,
) => {
  try {
    const formData = new FormData();
    if (signature) {
      formData.append("signature", signature);
    }

    const res = await submitFormData({
      endpoint: `/hris/contract-renewals/${reviewId}/approve`,
      formData,
    });

    if (res.status >= 400) {
      throw new Error(res.data?.message || res.statusText);
    }

    return res.data;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const getContractRenewalDocument = async (
  reviewId: string,
): Promise<string> => {
  try {
    const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

    const response = await fetch(
      `${BASE_URL}/hris/contract-renewals/${reviewId}/document`,
      {
        method: "GET",
        credentials: "include",
      },
    );

    if (!response.ok) {
      throw new Error("Failed to fetch document");
    }

    const blob = await response.blob();
    return URL.createObjectURL(blob);
  } catch (error) {
    console.error(error);
    throw error;
  }
};


//division/subdivision filter options
export interface DivisionFilterOption {
  id: string;
  code: string;
  name: string;
}

export interface SubdivisionFilterOption {
  divisionId: string;
  code: string;
  name: string;
}

export const getDivisionSubdivisionFilterOptions = async (): Promise<{
  success: boolean;
  data: {
    divisions: DivisionFilterOption[];
    subdivisions: SubdivisionFilterOption[];
  };
}> => {
  const res = await fetchData({
    endpoint: "/employee-master-data/division-subdivision-filter-options",
    method: "GET",
    cache: "no-store",
  });

  // Check if the response already has the expected structure
  if (res && typeof res === 'object' && 'divisions' in res && 'subdivisions' in res) {
    // The API returns the data directly
    return {
      success: true,
      data: {
        divisions: res.divisions,
        subdivisions: res.subdivisions,
      },
    };
  }

  // If it has a 'data' property, use that
  if (res?.data && typeof res.data === 'object' && 'divisions' in res.data) {
    return {
      success: true,
      data: res.data,
    };
  }

  // Fallback: return empty arrays
  return {
    success: false,
    data: {
      divisions: [],
      subdivisions: [],
    },
  };
};

/* -------------------------------------------------------------------------- */
/*                     RE-ONBOARDING APPROVAL WORKFLOW                        */
/* -------------------------------------------------------------------------- */

/** GET re-onboarding events pending approval at the Onboarding Reviewer role. */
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


export type OnboardingReviewerPeriodCounts = {
  received: number;
  pending: number;
  approved: number;
  reverted: number;
};

/** Onboarding Reviewer dashboard stats: counts for a date, per month of a year, per year. */
export type OnboardingReviewerPeriodStats = {
  day: OnboardingReviewerPeriodCounts & { date: string };
  year: string;
  months: Array<OnboardingReviewerPeriodCounts & { month: string }>;
  years: Array<OnboardingReviewerPeriodCounts & { year: string }>;
  lastUpdated: string;
};

/** GET Onboarding Reviewer date-based stats. date = YYYY-MM-DD, year = YYYY; both default to today on the server. */
export const getOnboardingReviewerPeriodStats = async (params: {
  date?: string;
  year?: string;
}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  const qs = query.toString();
  const res = await fetchData({
    endpoint: `/onboarding/candidate/onboarding-reviewer/dashboard-stats${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: OnboardingReviewerPeriodStats };
};

/** GET Onboarding Approver date-based stats (same shape as the reviewer's). */
export const getOnboardingApproverPeriodStats = async (params: {
  date?: string;
  year?: string;
}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  const qs = query.toString();
  const res = await fetchData({
    endpoint: `/onboarding/candidate/onboarding-approver/dashboard-stats${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: OnboardingReviewerPeriodStats };
};
