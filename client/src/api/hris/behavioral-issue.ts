import { fetchData, submitFormData } from "@/api";

export type CreateBehavioralIssuePayload = {
  employeeId: string;
  issueType: string;
  description: string;
  incidentDate: string;
  evidenceKeys?: string[];
  sopReference?: string;
  explanationDays?: string;
};

export const createBehavioralIssue = async (
  payload: CreateBehavioralIssuePayload
) => {
  const res = await fetchData({
    endpoint: "/hris/behavioral-issues",
    method: "POST",
    params: payload,
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};

export const divisionHeadApproveBehavioralIssue = async (
  issueId: string,
  payload: { approved: boolean; comment?: string }
) => {
  const res = await fetchData({
    endpoint: `/hris/behavioral-issues/${issueId}/division-head-approve`,
    method: "PATCH",
    params: payload,
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};

export const hrbpReviewBehavioralIssue = async (
  issueId: string,
  payload: { approved: boolean; comment?: string; feedbackNotes?: string }
) => {
  const res = await fetchData({
    endpoint: `/hris/behavioral-issues/${issueId}/hrbp-review`,
    method: "PATCH",
    params: payload,
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};

export const recordBehavioralInvestigation = async (
  issueId: string,
  notes: string
) => {
  const res = await fetchData({
    endpoint: `/hris/behavioral-issues/${issueId}/investigation`,
    method: "PATCH",
    params: { notes },
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};

export const finalizeBehavioralOutcome = async (
  issueId: string,
  payload: { 
    outcome: string; 
    documentFileKey?: string; 
    pipDuration?: number; 
    suspensionStartDate?: string; 
    suspensionEndDate?: string;
    lastWorkingDate?: string;
    cessationReason?: string;
    // New suspension fields:
    suspensionDuration?: string;
    suspensionPayStatus?: string;
    preliminaryInvestigationDate?: string;
    investigationSubject?: string;
    statementDate?: string;
    incidentDates?: string;
    misconductDescription?: string;
    suspensionEffectiveStatus?: string;
    suspensionEffectiveDate?: string;
    handoverRecipient?: string;
  }
) => {
  const res = await fetchData({
    endpoint: `/hris/behavioral-issues/${issueId}/finalize`,
    method: "PATCH",
    params: payload,
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};

export const getBehavioralIssues = async (params: {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
}) => {
  const searchParams = new URLSearchParams();
  if (params.page) searchParams.append("page", String(params.page));
  if (params.limit) searchParams.append("limit", String(params.limit));
  if (params.search) searchParams.append("search", params.search);
  if (params.status) searchParams.append("status", params.status);

  const queryString = searchParams.toString();
  const endpoint = queryString ? `/hris/behavioral-issues?${queryString}` : "/hris/behavioral-issues";

  const res = await fetchData({
    endpoint,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: any[];
    pagination: { total: number; page: number; limit: number; totalPages: number };
  };
};

export const getBehavioralIssueById = async (issueId: string) => {
  const res = await fetchData({
    endpoint: `/hris/behavioral-issues/${issueId}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};
export const acknowledgeBehavioralIssue = async (
  issueId: string,
  payload: { comment?: string },
  signatureFile?: File
) => {
  const formData = new FormData();
  if (payload.comment) formData.append("comment", payload.comment);
  if (signatureFile) formData.append("signature", signatureFile);

  const res = await submitFormData({
    endpoint: `/hris/behavioral-issues/${issueId}/acknowledge`,
    method: "PATCH",
    formData,
  });

  return {
    success: res.status === 200 || res.status === 201,
    message: res.statusText,
    data: res.data,
  };
};

export const approveBehavioralIssueLetter = async (
  issueId: string,
  payload: { approved: boolean; comment?: string },
  signatureFile?: File
) => {
  const formData = new FormData();
  formData.append("approved", String(payload.approved));
  if (payload.comment) formData.append("comment", payload.comment);
  if (signatureFile) formData.append("signature", signatureFile);

  const res = await submitFormData({
    endpoint: `/hris/behavioral-issues/${issueId}/approve-letter`,
    method: "PATCH",
    formData,
  });

  return {
    success: res.status === 200 || res.status === 201,
    message: res.statusText,
    data: res.data,
  };
};

export const getBehavioralIssueLetterUrl = async (issueId: string) => {
  const res = await fetchData({
    endpoint: `/hris/behavioral-issues/${issueId}/letter-url`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; url: string };
};

export const supervisorCommentBehavioralIssue = async (
  issueId: string,
  payload: { approved: boolean; comment: string }
) => {
  const res = await fetchData({
    endpoint: `/hris/behavioral-issues/${issueId}/supervisor-comment`,
    method: "PATCH",
    params: payload,
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};

// ── CANCEL / WITHDRAW ───────────────────────────────────────────────────────

/** POST request to cancel/withdraw a behavioral issue (Supervisor/Division ER/HRBP requests it; Division Head can act on behalf) */
export const requestBehavioralIssueCancelWithdraw = async (
  issueId: string,
  reason: string,
  type: "CANCEL" | "WITHDRAW" = "CANCEL",
) => {
  const res = await fetchData({
    endpoint: `/hris/behavioral-issues/${issueId}/cancel-or-withdraw`,
    method: "POST",
    params: { reason, type },
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};

/** GET behavioral issues with a cancel/withdraw request awaiting Division Head approval */
export const getPendingBehavioralIssueCancelWithdrawals = async () => {
  const res = await fetchData({
    endpoint: "/hris/behavioral-issues/pending-cancel-withdrawals",
    method: "GET",
    cache: "no-store",
  });
  return (res as any)?.data ?? [];
};

/** PATCH Division Head approves a pending cancel/withdraw request */
export const approveBehavioralIssueCancelWithdraw = async (
  issueId: string,
  comment?: string,
) => {
  const res = await fetchData({
    endpoint: `/hris/behavioral-issues/${issueId}/cancel-withdraw/approve`,
    method: "PATCH",
    params: { comment: comment ?? "" },
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};

/** PATCH Division Head rejects a pending cancel/withdraw request */
export const rejectBehavioralIssueCancelWithdraw = async (
  issueId: string,
  comment?: string,
) => {
  const res = await fetchData({
    endpoint: `/hris/behavioral-issues/${issueId}/cancel-withdraw/reject`,
    method: "PATCH",
    params: { comment: comment ?? "" },
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};
