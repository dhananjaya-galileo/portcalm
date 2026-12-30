import { fetchData, submitFormData } from "@/api";

export type NoticeStage = "FIRST" | "FINAL" | "TERMINATION";

export type CreateUnauthorizedAbsenceCasePayload = {
  employeeId: string;
  absenceStartDate: string;
};

export const createUnauthorizedAbsenceCase = async (
  payload: CreateUnauthorizedAbsenceCasePayload
) => {
  const res = await fetchData({
    endpoint: "/hris/unauthorized-absence",
    method: "POST",
    params: payload,
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};

export const recordContactAttempt = async (
  caseId: string,
  payload: { contactStatus: "REACHED" | "NOT_REACHED" | "NO_RESPONSE"; remarks: string }
) => {
  const res = await fetchData({
    endpoint: `/hris/unauthorized-absence/${caseId}/contact-attempt`,
    method: "PATCH",
    params: payload,
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};

export const recordReturnToWork = async (
  caseId: string,
  payload: { returnToWorkDate: string }
) => {
  const res = await fetchData({
    endpoint: `/hris/unauthorized-absence/${caseId}/return-to-work`,
    method: "PATCH",
    params: payload,
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};

export const divisionHeadApproveNotice = async (
  caseId: string,
  payload: { approved: boolean; comment?: string }
) => {
  const res = await fetchData({
    endpoint: `/hris/unauthorized-absence/${caseId}/division-head-approve`,
    method: "PATCH",
    params: payload,
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};

export const hrOpsProcessNotice = async (
  caseId: string,
  payload: { stage: NoticeStage; reportByDate: string }
) => {
  const res = await fetchData({
    endpoint: `/hris/unauthorized-absence/${caseId}/hr-ops-process`,
    method: "PATCH",
    params: payload,
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};

export const recordRegisteredPostDispatch = async (
  caseId: string,
  payload: { dispatchDate: string; trackingNumber?: string }
) => {
  const res = await fetchData({
    endpoint: `/hris/unauthorized-absence/${caseId}/registered-post`,
    method: "PATCH",
    params: payload,
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};

export const closeRejectedCase = async (
  caseId: string,
  payload: { remark: string }
) => {
  const res = await fetchData({
    endpoint: `/hris/unauthorized-absence/${caseId}/close-rejected`,
    method: "PATCH",
    params: payload,
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};

export const approveNoticeLetter = async (
  caseId: string,
  payload: { approved: boolean; comment?: string; stage: NoticeStage },
  signatureFile?: File
) => {
  const formData = new FormData();
  formData.append("approved", String(payload.approved));
  formData.append("stage", payload.stage);
  if (payload.comment) formData.append("comment", payload.comment);
  if (signatureFile) formData.append("signature", signatureFile);

  const res = await submitFormData({
    endpoint: `/hris/unauthorized-absence/${caseId}/approve-letter`,
    method: "PATCH",
    formData,
  });

  return {
    success: res.status === 200 || res.status === 201,
    message: res.statusText,
    data: res.data,
  };
};

export const getUnauthorizedAbsenceCases = async (params: {
  page?: number;
  limit?: number;
  status?: string;
}) => {
  const searchParams = new URLSearchParams();
  if (params.page) searchParams.append("page", String(params.page));
  if (params.limit) searchParams.append("limit", String(params.limit));
  if (params.status) searchParams.append("status", params.status);

  const queryString = searchParams.toString();
  const endpoint = queryString
    ? `/hris/unauthorized-absence?${queryString}`
    : "/hris/unauthorized-absence";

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

export const getUnauthorizedAbsenceCaseById = async (caseId: string) => {
  const res = await fetchData({
    endpoint: `/hris/unauthorized-absence/${caseId}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};

export const getUnauthorizedAbsenceLetterUrl = async (
  caseId: string,
  stage?: NoticeStage
) => {
  const endpoint = stage
    ? `/hris/unauthorized-absence/${caseId}/letter-url?stage=${stage}`
    : `/hris/unauthorized-absence/${caseId}/letter-url`;
  const res = await fetchData({
    endpoint,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; url: string };
};
