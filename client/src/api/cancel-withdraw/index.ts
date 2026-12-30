import { fetchData } from "..";
import type { PaginationMeta } from "@/api/division-er";

export type CancelWithdrawApprovalRequest = {
  id: string;
  formId: string;
  type: "CANCEL" | "WITHDRAW";
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  comment: string | null;
  createdAt: string;
  decidedAt: string | null;
  form: { id: string; candidateName: string; status: string; candidateType?: string };
  requestedByUser: { id: string; name: string; email: string };
};

/** GET cancel/withdraw requests pending approval for the current role. */
export const getCancelWithdrawApprovals = async (
  endpoint: string = "/onboarding/cancel-withdraw-approvals",
  params?: {
    page?: number;
    limit?: number;
    category?: "REOPEN" | "CANCEL_WITHDRAW";
  },
): Promise<{
  success: boolean;
  data: CancelWithdrawApprovalRequest[];
  pagination: PaginationMeta;
}> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.category) query.set("category", params.category);
  const queryString = query.toString();
  const sep = endpoint.includes("?") ? "&" : "?";
  const url = queryString ? `${endpoint}${sep}${queryString}` : endpoint;
  const res = await fetchData({
    endpoint: url,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** POST approve or reject a pending cancel/withdraw request. */
export const actOnCancelWithdrawApproval = async (
  endpoint: string = "/onboarding/cancel-withdraw-approvals",
  requestId: string,
  action: "APPROVE" | "REJECT",
  comment?: string,
): Promise<{ success: boolean; message: string }> => {
  const base = endpoint.split("?")[0];
  const res = await fetchData({
    endpoint: `${base}/${requestId}/act`,
    method: "POST",
    params: { action, comment },
  });
  return res as any;
};

/** POST restore a cancelled or withdrawn candidate application. */
export const restoreCandidate = async (
  candidateId: string,
  reason?: string,
): Promise<{ success: boolean; message: string; data?: any }> => {
  const res = await fetchData({
    endpoint: `/onboarding/candidate/${candidateId}/restore`,
    method: "POST",
    params: reason ? { reason } : undefined,
  });
  return res as any;
};

/** POST submit a request to reopen a withdrawn or cancelled application. */
export const reopenCandidate = async (
  candidateId: string,
  reason: string,
): Promise<{ success: boolean; message: string; data?: any }> => {
  const res = await fetchData({
    endpoint: `/onboarding/candidate/${candidateId}/reopen`,
    method: "POST",
    params: { reason },
  });
  return res as any;
};
