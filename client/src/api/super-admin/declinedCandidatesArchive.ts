import { fetchData } from "..";

// ============ Declined Candidates Archive (Super Admin) ============

export interface DeclinedCandidateArchiveListItem {
  id: string;
  candidateId: string;
  candidateEmail: string;
  candidateNicOrPassport: string;
  candidateFullName: string;
  declinedReason: string;
  declinedBy: string;
  createdAt: string;
}

export interface DeclinedCandidateArchiveListResponse {
  data: DeclinedCandidateArchiveListItem[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

/** Full JSON snapshot as stored — shape mirrors the live schema (candidate, relations, onboardingWorkflow, loginAccount). */
export interface DeclinedCandidateArchiveDetail
  extends DeclinedCandidateArchiveListItem {
  candidateSnapshot: Record<string, any>;
}

export const getDeclinedCandidatesArchive = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<DeclinedCandidateArchiveListResponse> => {
  const searchParams = new URLSearchParams();
  if (params?.page != null) searchParams.set("page", String(params.page));
  if (params?.limit != null) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  const query = searchParams.toString();

  const res = await fetchData({
    endpoint: `/onboarding/super-admin/declined-candidates-archive${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });

  if (res?.success && Array.isArray(res?.data)) {
    return {
      data: res.data as DeclinedCandidateArchiveListItem[],
      pagination: res.pagination ?? {
        total: res.data.length,
        page: 1,
        limit: res.data.length,
        totalPages: 1,
      },
    };
  }
  return { data: [], pagination: { total: 0, page: 1, limit: 10, totalPages: 0 } };
};

export const getDeclinedCandidateArchiveById = async (
  id: string,
): Promise<DeclinedCandidateArchiveDetail> => {
  const res = await fetchData({
    endpoint: `/onboarding/super-admin/declined-candidates-archive/${id}`,
    method: "GET",
    cache: "no-store",
  });
  if (!res?.success) {
    throw new Error(res?.message ?? "Failed to fetch archive record");
  }
  return res.data as DeclinedCandidateArchiveDetail;
};
