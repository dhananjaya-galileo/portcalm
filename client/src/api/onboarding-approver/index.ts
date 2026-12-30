import { fetchData } from "..";
import type { PaginationMeta, ReOnboardingEvent } from "@/api/division-er";

/* -------------------------------------------------------------------------- */
/*                     RE-ONBOARDING APPROVAL WORKFLOW                        */
/* -------------------------------------------------------------------------- */

/** GET re-onboarding events pending approval at the Onboarding Approver role. */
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
