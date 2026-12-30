import { fetchData } from "..";

export type RehireApprovalCandidate = {
  id: string;
  candidateId: string;
  candidateName: string;
  candidateType: string;
  status: string;
  previousSubdivisionCode: string | null;
  nicOrPassport?: string | null;
  isPassport?: boolean;
  // Present on "approved"/"rejected" tab rows only
  action?: string;
  comment?: string | null;
  actedAt?: string;
  actedBy?: { id: string; name: string; email: string } | null;
  // Present on reopen "history" rows only
  reopenStatus?: "PENDING" | "APPROVED" | "REJECTED";
  stageLabel?: string | null;
};

export type RehireExemptionRequestType = "TWELVE_MONTH_RESTRICTION" | "BLACKLIST";

export type RehireExemptionRequest = {
  id: string;
  employeeId: string;
  exemptionType: RehireExemptionRequestType;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  currentStepOrder: number | null;
  employee?: { id: string; fullName: string; employeeId: string | null };
};

/** A single stage in the Super-Admin-configurable exemption approval chain. */
export type RehireExemptionFlowStep = {
  id: string;
  order: number;
  label: string;
  allowedRoles: string[];
  isActive: boolean;
};

// ==================== Previous Division Head ====================

export const getPreviousDivisionHeadPendingApprovals = async (
  tab: "pending" | "approved" | "rejected" = "pending",
): Promise<{ success: boolean; data: RehireApprovalCandidate[] }> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/division-head/previous/pending?tab=${tab}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export const getPreviousDivisionHeadCandidateDetail = async (
  candidateId: string,
): Promise<{ success: boolean; data: unknown }> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/division-head/previous/${candidateId}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export const approvePreviousDivisionHead = async (
  candidateId: string,
  comment?: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/division-head/previous/${candidateId}/approve`,
    method: "POST",
    params: comment ? { comment } : undefined,
  });
  return res as any;
};

export const rejectPreviousDivisionHead = async (
  candidateId: string,
  comment: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/division-head/previous/${candidateId}/reject`,
    method: "POST",
    params: { comment },
  });
  return res as any;
};

// ==================== Reopen chain (GM-HR -> GM -> HR Manager) ====================

/** Rejected rehire-restricted candidates still eligible to be reopened (Super Admin). */
export const getReopenEligibleCandidates = async (): Promise<{
  success: boolean;
  data: RehireApprovalCandidate[];
}> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/reopen/eligible`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export const initiateRehireReopen = async (
  candidateId: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/reopen/${candidateId}/initiate`,
    method: "POST",
  });
  return res as any;
};

/** Rehire requests the caller has already reopened, scoped to their own
 *  division (Division ER / Division Head "History" tab). */
export const getReopenHistoryCandidates = async (): Promise<{
  success: boolean;
  data: RehireApprovalCandidate[];
}> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/reopen/history`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export const getReopenPendingApprovals = async (
  tab: "pending" | "approved" | "rejected" = "pending",
): Promise<{
  success: boolean;
  data: RehireApprovalCandidate[];
}> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/reopen/pending?tab=${tab}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** Full candidate detail (personal/employment/documents/previous employment) —
 *  for the reopen-chain roles (GENERAL_HR_MANAGER, GM, HR_MANAGER). */
export const getReopenCandidateDetail = async (
  candidateId: string,
): Promise<{ success: boolean; data: unknown }> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/reopen/candidates/${candidateId}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export const getReopenCandidateWorkflow = async (
  candidateId: string,
): Promise<{ success: boolean; data: unknown }> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/reopen/candidates/${candidateId}/workflow`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export const approveReopenStage = async (
  candidateId: string,
  comment?: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/reopen/${candidateId}/approve`,
    method: "POST",
    params: comment ? { comment } : undefined,
  });
  return res as any;
};

export const rejectReopenStage = async (
  candidateId: string,
  comment: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/reopen/${candidateId}/reject`,
    method: "POST",
    params: { comment },
  });
  return res as any;
};

// ==================== Exemption requests ====================

export const requestRehireExemption = async (
  employeeId: string,
  exemptionType: RehireExemptionRequestType,
  reason: string,
): Promise<{ success: boolean; data: RehireExemptionRequest }> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/exemption-requests`,
    method: "POST",
    params: { employeeId, exemptionType, reason },
  });
  return res as any;
};

export const listRehireExemptionRequests = async (): Promise<{
  success: boolean;
  data: RehireExemptionRequest[];
}> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/exemption-requests`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export const approveRehireExemptionStage = async (
  id: string,
  comment?: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/exemption-requests/${id}/approve`,
    method: "POST",
    params: comment ? { comment } : undefined,
  });
  return res as any;
};

export const rejectRehireExemptionStage = async (
  id: string,
  comment: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/exemption-requests/${id}/reject`,
    method: "POST",
    params: { comment },
  });
  return res as any;
};

// ==================== Exemption approval flow config (Super Admin) ====================

export const getExemptionFlowSteps = async (): Promise<{
  success: boolean;
  data: RehireExemptionFlowStep[];
}> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/exemption-flow`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export const replaceExemptionFlow = async (
  steps: { order: number; label: string; allowedRoles: string[] }[],
): Promise<RehireExemptionFlowStep[]> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/exemption-flow`,
    method: "PUT",
    params: { steps },
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to save exemption approval flow");
  return res.data;
};

export const createExemptionFlowStep = async (data: {
  order: number;
  label: string;
  allowedRoles: string[];
}): Promise<RehireExemptionFlowStep> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/exemption-flow/steps`,
    method: "POST",
    params: data,
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to create exemption flow step");
  return res.data;
};

export const updateExemptionFlowStep = async (
  id: string,
  data: { order?: number; label?: string; allowedRoles?: string[]; isActive?: boolean },
): Promise<RehireExemptionFlowStep> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/exemption-flow/steps/${id}`,
    method: "PATCH",
    params: data,
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to update exemption flow step");
  return res.data;
};

export const deleteExemptionFlowStep = async (id: string): Promise<void> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/exemption-flow/steps/${id}`,
    method: "DELETE",
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to delete exemption flow step");
};

// ==================== Full rehire history (GM-HR / GM / HR Manager only) ====================

export const getFullRehireHistoryForEmployee = async (
  employeeId: string,
): Promise<{ success: boolean; data: unknown }> => {
  const res = await fetchData({
    endpoint: `/onboarding/rehire-compliance/employee/${employeeId}/full-history`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};
