import { fetchData, submitFormData } from "..";

export type VisaHeadStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "RETURNED"
  | "all";

const BASE = "/visa";

/** GET Visa Team dashboard summary (counts, recent activity). */
export const getVisaTeamDashboardSummary = async (): Promise<{
  success: boolean;
  data?: {
    total: number;
    pending: number;
    approved: number;
    reverted: number;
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
    lastUpdated?: string;
  };
}> => {
  const res = await fetchData({
    endpoint: `${BASE}/visa-team/dashboard-summary`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** GET Visa Team candidates by status. */
export const getVisaTeamCandidatesByStatus = async (
  status?: VisaHeadStatus,
) => {
  try {
    const endpoint =
      status?.trim() && status !== "all"
        ? `/visa/visa-team/get-all-candidates?status=${encodeURIComponent(status.trim())}`
        : "/visa/visa-team/get-all-candidates";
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

/** GET Super-Admin all expat candidates by overall form status (PENDING | APPROVED | omit for all). */
export const getSuperAdminVisaCandidates = async (
  status?: "PENDING" | "APPROVED",
  stageFilter?: string,
) => {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (stageFilter && stageFilter !== "all") params.set("stageFilter", stageFilter);
  const query = params.toString() ? `?${params.toString()}` : "";
  const res = await fetchData({
    endpoint: `${BASE}/super-admin/get-all-candidates${query}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** GET Super-Admin visa dashboard summary (all expat counts by overall form status). */
export const getSuperAdminVisaDashboardSummary = async (): Promise<{
  success: boolean;
  data?: {
    total: number;
    pending: number;
    approved: number;
    reverted: number;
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
    lastUpdated?: string;
  };
}> => {
  const res = await fetchData({
    endpoint: `${BASE}/super-admin/dashboard-summary`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** GET Visa Team Head dashboard summary (counts, recent activity). */
export const getVisaHeadDashboardSummary = async (): Promise<{
  success: boolean;
  data?: {
    total: number;
    pending: number;
    approved: number;
    reverted: number;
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
    lastUpdated?: string;
  };
}> => {
  const res = await fetchData({
    endpoint: `${BASE}/visa-team-head/dashboard-summary`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** LE Workorder: get today's LE candidates */
export const getLeCandidates = async () => {
  const res = await fetchData({
    endpoint: `${BASE}/get-le-candidates`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** LE Workorder: create batch from today's candidates */
export const createLeBatch = async () => {
  const res = await fetchData({
    endpoint: `${BASE}/le-work-order-batches`,
    method: "POST",
    cache: "no-store",
  });
  return res;
};

/** LE Workorder: get batch counts (total, open, closed) */
export const getLeBatchInfo = async (): Promise<{
  success?: boolean;
  total?: number;
  open?: number;
  closed?: number;
}> => {
  const res = await fetchData({
    endpoint: `${BASE}/le-batch-info`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** LE Workorder: get all LE batches (paginated) */
export const getLeBatches = async (params?: {
  page?: number;
  limit?: number;
  status?: "all" | "OPEN" | "CLOSED";
  batchType?: string;
  candidateScope?: string;
  purpose?: string;
  search?: string;
  statsCard?: string;
  statsDate?: string;
}) => {
  const searchParams = new URLSearchParams();
  if (params?.statsCard && params.statsDate) {
    searchParams.set("statsCard", params.statsCard);
    searchParams.set("statsDate", params.statsDate);
  }
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.status && params.status !== "all") searchParams.set("status", params.status);
  if (params?.batchType) searchParams.set("batchType", params.batchType);
  if (params?.candidateScope) searchParams.set("candidateScope", params.candidateScope);
  if (params?.purpose) searchParams.set("purpose", params.purpose);
  if (params?.search) searchParams.set("search", params.search);
  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `${BASE}/le-work-order-batches${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** LE Workorder: get candidates from all open batches (paginated) */
export const getLeOpenBatchesCandidates = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  entryType?: string;
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.entryType && params.entryType !== "all")
    searchParams.set("entryType", params.entryType);
  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `${BASE}/le-work-order-batches/candidates${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** LE Workorder: get candidates for a specific LE batch (paginated) */
export const getLeBatchCandidates = async (
  batchId: string,
  page = 1,
  limit = 50,
  search?: string,
  entryType?: string,
) => {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (search?.trim()) params.set("search", search.trim());
  if (entryType && entryType !== "all") params.set("entryType", entryType);
  const res = await fetchData({
    endpoint: `${BASE}/le-batch/${batchId}/candidates?${params.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** LE Workorder: get dependants for a DEPENDANT-type LE batch (paginated) */
export const getLeBatchDependants = async (batchId: string, page = 1, limit = 25, search?: string) => {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (search?.trim()) params.set("search", search.trim());
  const res = await fetchData({
    endpoint: `${BASE}/le-batch/${batchId}/dependants?${params.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** HCU Workorder: get dependants for a DEPENDANT-type HCU batch (paginated) */
export const getHcuBatchDependants = async (batchId: string, page = 1, limit = 25, search?: string) => {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (search?.trim()) params.set("search", search.trim());
  const res = await fetchData({
    endpoint: `${BASE}/hcu-batch/${batchId}/dependants?${params.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Generate PCEC batches from an LE batch, or generate PCEC req letter documents for an EMPLOYEE batch */
export const generatePcecBatch = async (leBatchId?: string, batchId?: string, purpose?: string) => {
  const queryString = purpose ? `?purpose=${encodeURIComponent(purpose)}` : "";
  const res = await fetchData({
    endpoint: `${BASE}/pcec-batches/generate${queryString}`,
    method: "POST",
    cache: "no-store",
    params: { ...(leBatchId && { leBatchId }), ...(batchId && { batchId }) },
  });
  return res;
};

/** Get PCEC batch counts (lightweight, for dashboard) */
export const getPcecBatchInfo = async () => {
  const res = await fetchData({
    endpoint: `${BASE}/pcec-batch-info`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Get HCU batch info incl. readyForBooking count (Division ER must update arrival date + health check first) */
export const getHcuBatchInfo = async (): Promise<{
  success?: boolean;
  data?: {
    total: number;
    open: number;
    closed: number;
    readyForBooking: number;
    passportPending: number;
  };
}> => {
  const res = await fetchData({
    endpoint: `${BASE}/hcu-batch-info`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export type PcecOrgUnitFilterOption = { code: string; name: string };
export type PcecSubdivisionFilterOption = {
  code: string;
  name: string;
  divisionCode: string;
};

export type PcecBatchFilterOptions = {
  divisions?: PcecOrgUnitFilterOption[];
  subdivisionOptions?: PcecSubdivisionFilterOption[];
};

/** Get PCEC batches (paginated, filterable) */
export const getPcecBatches = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: "all" | "OPEN" | "APPROVED";
  divisionCode?: string;
  subDivisionCode?: string;
  batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
  purpose?: "ONBOARDING" | "RENEWAL" | "RESTAMPING";
  excludePurpose?: "ONBOARDING" | "RENEWAL" | "RESTAMPING";
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.status && params.status !== "all")
    searchParams.set("status", params.status);
  if (params?.divisionCode && params.divisionCode !== "all")
    searchParams.set("divisionCode", params.divisionCode);
  if (params?.subDivisionCode && params.subDivisionCode !== "all")
    searchParams.set("subDivisionCode", params.subDivisionCode);
  if (params?.batchType) searchParams.set("batchType", params.batchType);
  if (params?.purpose) searchParams.set("purpose", params.purpose);
  if (params?.excludePurpose)
    searchParams.set("excludePurpose", params.excludePurpose);
  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `${BASE}/pcec-batches${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

const VISA_BASE = "/visa";

/** Get PCEC batch by ID (batch details) */
export const getPcecBatchById = async (batchId: string) => {
  const res = await fetchData({
    endpoint: `${VISA_BASE}/pcec-batch/${batchId}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Download LE batch documents (zip) */
export const downloadLeBatch = async (batchId: string): Promise<Blob> => {
  const blob = await fetchData({
    endpoint: `${BASE}/le-batch/${batchId}/download`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  });
  return blob as Blob;
};

/** Download PCEC batch documents (zip) */
export const downloadPcecBatch = async (batchId: string): Promise<Blob> => {
  const blob = await fetchData({
    endpoint: `${VISA_BASE}/pcec-batch/${batchId}/download`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  });
  return blob as Blob;
};

/** GET Candidates without police clearance (expat candidates needing offer letter). */
export const getCandidatesWithoutPoliceClearance = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  designation?: string;
  offerLetterStatus?: "pending" | "approved" | "all";
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.designation?.trim())
    searchParams.set("designation", params.designation.trim());
  if (params?.offerLetterStatus)
    searchParams.set("offerLetterStatus", params.offerLetterStatus);
  const query = searchParams.toString();
  const endpoint = `/visa/visa-team-head/pending-police-clearance${query ? `?${query}` : ""}`;
  const res = await fetchData({
    endpoint,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Generate PC offer letter for a candidate – POST /visa/:candidateId/visa-team-head/generate-pc-offer-letter */
export const generatePoliceClearanceOfferLetter = async (
  candidateId: string,
): Promise<{
  success?: boolean;
  data?: { documentKey?: string };
  message?: string;
}> => {
  const res = await fetchData({
    endpoint: `/visa/${candidateId}/visa-team-head/generate-pc-offer-letter`,
    method: "POST",
    cache: "no-store",
  });
  return res as any;
};

/** Sign PC offer letter – POST /visa/:candidateId/visa-team-head/sign-pc-offer-letter (multipart: signature, or omit for profile sign) */
export const signPoliceClearanceOfferLetter = async (
  candidateId: string,
  signatureFile: File | null,
): Promise<{ success?: boolean; data?: unknown; message?: string }> => {
  const formData = new FormData();
  if (signatureFile) {
    formData.append("signature", signatureFile);
  }
  const res = await submitFormData({
    endpoint: `/visa/${candidateId}/visa-team-head/sign-pc-offer-letter`,
    formData,
    responseType: "json",
  });
  const r = res as {
    data?: { success?: boolean; message?: string };
    status?: number;
  };
  return {
    success: (r.status ?? 0) >= 200 && (r.status ?? 0) < 300,
    data: r.data,
    message: (r.data as any)?.message,
  };
};

/** View document (inline) – returns blob for PDF preview. */
export const getDocumentViewBlob = async (s3Key: string): Promise<Blob> => {
  const blob = await fetchData({
    endpoint: `/file/view?key=${encodeURIComponent(s3Key)}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  });
  return blob as Blob;
};

/** Open HCU booking document in new tab (fetches with auth, creates blob URL) */
export const openHcuBookingDocument = async (fileKey: string) => {
  try {
    const blob = await getDocumentViewBlob(fileKey);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let detectedType = blob.type;
    if (
      bytes.length >= 5 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46 &&
      bytes[4] === 0x2d
    ) {
      detectedType = "application/pdf";
    } else if (
      bytes.length >= 4 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    ) {
      detectedType = "image/png";
    } else if (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    ) {
      detectedType = "image/jpeg";
    }
    const safeBlob =
      detectedType && detectedType !== blob.type
        ? new Blob([bytes], { type: detectedType })
        : blob;
    const url = URL.createObjectURL(safeBlob);
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch {
    throw new Error("Failed to open document");
  }
};

/** Download document (attachment). */
export const getDocumentDownloadBlob = async (s3Key: string): Promise<Blob> => {
  const blob = await fetchData({
    endpoint: `/file/download?key=${encodeURIComponent(s3Key)}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  });
  return blob as Blob;
};

/** Upload POEA approved document + optional clearance date for a candidate in a POEA batch */
export const uploadPoeaApprovedDoc = async (
  batchId: string,
  candidateId: string,
  file: File,
  clearanceDate?: string,
) => {
  const formData = new FormData();
  formData.append("poeaDocument", file);
  if (clearanceDate) formData.append("clearanceDate", clearanceDate);
  return submitFormData({
    endpoint: `/visa/le-batch/${batchId}/candidates/${candidateId}/poea-approved-doc`,
    formData,
  });
};

/** Get all DIE request batches */
export const getDieRequestBatches = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: "all" | "OPEN" | "CLOSED";
  batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.status && params.status !== "all")
    searchParams.set("status", params.status);
  if (params?.batchType) searchParams.set("batchType", params.batchType);
  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `/visa/die-request-batch${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Create DIE request batch (multipart: coverLetter file, pcecRefNo, coverLetterIssueDate, batchType) */
export const createDieRequestBatch = async (
  pcecRefNo: string,
  coverLetterIssueDate: string | undefined,
  coverLetter: File,
  batchType: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT" = "CANDIDATE",
) => {
  const formData = new FormData();
  formData.append("pcecRefNo", pcecRefNo);
  if (coverLetterIssueDate) {
    formData.append("coverLetterIssueDate", coverLetterIssueDate);
  }
  formData.append("batchType", batchType);
  formData.append("coverLetter", coverLetter);
  const res = await submitFormData({
    endpoint: "/visa/die-request-batch",
    formData,
    responseType: "json",
  });
  return res;
};


/** Generate Visa Process Contract for a PCEC batch - POST /visa/pcec-batch/:batchId/generate-visa-process-contract */
export const generatePcecVisaProcessContract = async (batchId: string) => {
  const res = await fetchData({
    endpoint: `${VISA_BASE}/pcec-batch/${batchId}/generate-visa-process-contract`,
    method: "POST",
    cache: "no-store",
  });
  return res;
};

/** Approve Visa Process Contracts for a PCEC batch - POST /visa/pcec-batch/:batchId/approve-visa-process-contract */
export const approvePcecVisaProcessContracts = async (
  batchId: string,
  signatureBase64?: string | null,
  useProfileSignature?: boolean,
) => {
  const params: { signatureBase64?: string; useProfileSignature?: boolean } = {};
  if (signatureBase64) params.signatureBase64 = signatureBase64;
  if (useProfileSignature) params.useProfileSignature = true;
  const res = await fetchData({
    endpoint: `${VISA_BASE}/pcec-batch/${batchId}/approve-visa-process-contract`,
    method: "POST",
    cache: "no-store",
    params,
  });
  return res;
};

/** Generate Recommendation Letter for a PCEC batch - POST /visa/pcec-batch/:batchId/generate-recommendation-letter */
export const generatePcecRecommendationLetter = async (batchId: string) => {
  const res = await fetchData({
    endpoint: `${VISA_BASE}/pcec-batch/${batchId}/generate-recommendation-letter`,
    method: "POST",
    cache: "no-store",
  });
  return res;
};

/** Re-stamping PCEC batch: generate the new RV application (new passport) per employee */
export const generatePcecRestampRvApplication = async (batchId: string) => {
  const res = await fetchData({
    endpoint: `${VISA_BASE}/pcec-batch/${batchId}/generate-rv-application`,
    method: "POST",
    cache: "no-store",
  });
  return res;
};

/** Get PCEC batch employees (paginated) - for EMPLOYEE-type batches */
export const getPcecBatchEmployees = async (
  batchId: string,
  page = 1,
  limit = 10,
  search?: string,
  filterNoCoverLetter = false,
) => {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (search?.trim()) params.set("search", search.trim());
  if (filterNoCoverLetter) params.set("filterNoCoverLetter", "true");
  const res = await fetchData({
    endpoint: `${VISA_BASE}/pcec-batch/${batchId}/employees?${params.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Get PCEC batch candidates (paginated) */
export const getPcecBatchCandidates = async (
  batchId: string,
  page = 1,
  limit = 10,
  search?: string,
  coverLetterFilter?: "all" | "uploaded" | "pending",
) => {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (search?.trim()) params.set("search", search.trim());
  if (coverLetterFilter && coverLetterFilter !== "all")
    params.set("coverLetterFilter", coverLetterFilter);
  const res = await fetchData({
    endpoint: `${VISA_BASE}/pcec-batch/${batchId}/candidates?${params.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Close an EMPLOYEE DIE batch - POST /visa/die-request-batch/:batchId/close */
export const closeDieBatch = async (batchId: string) => {
  const res = await fetchData({
    endpoint: `/visa/die-request-batch/${batchId}/close`,
    method: "POST",
    cache: "no-store",
  });
  return res;
};

/** Generate request letter for a DIE batch - POST /visa/die-request-batch/:batchId/generate-request-letter */
export const generateDieRequestLetter = async (batchId: string) => {
  const res = await fetchData({
    endpoint: `/visa/die-request-batch/${batchId}/generate-request-letter`,
    method: "POST",
    cache: "no-store",
  });
  return res;
};

/** Mark passport as collected (handover) - POST /visa/visa-team/:employeeId/mark-passport-collected */
export const markPassportCollected = async (
  employeeId: string,
): Promise<{ success: boolean; message?: string }> => {
  try {
    const res = await fetchData({
      endpoint: `/visa/visa-team/${employeeId}/mark-passport-collected`,
      method: "POST",
      cache: "no-store",
    });
    const data = res as { success?: boolean; message?: string };
    return { success: data?.success ?? true, message: data?.message };
  } catch (err) {
    return {
      success: false,
      message:
        err instanceof Error
          ? err.message
          : "Failed to mark passport collected",
    };
  }
};

/** Mark a single dependant's passport as collected - POST /visa/visa-team/visa-immigration/:visaImmigrationId/mark-passport-collected */
export const markDependantRvPassportCollected = async (
  visaImmigrationId: string,
): Promise<{ success: boolean; message?: string }> => {
  try {
    const res = await fetchData({
      endpoint: `/visa/visa-team/visa-immigration/${visaImmigrationId}/mark-passport-collected`,
      method: "POST",
      cache: "no-store",
    });
    const data = res as { success?: boolean; message?: string };
    return { success: data?.success ?? true, message: data?.message };
  } catch (err) {
    return {
      success: false,
      message:
        err instanceof Error
          ? err.message
          : "Failed to mark passport collected",
    };
  }
};

/** Generate Passport Acknowledgement for a candidate or employee - POST /visa/passport-acknowledgement/:id/generate */
/** Passport acknowledgement response: the penalty checked at the passport submission, if one applies */
export type PassportAcknowledgementResult = { penalty?: VisaPenalty | null };

export const generatePassportAcknowledgement = async (
  id: string,
  batchType?: string,
  onlyEmployee?: boolean,
): Promise<{ success?: boolean; data?: PassportAcknowledgementResult; message?: string }> => {
  const params = new URLSearchParams();
  if (onlyEmployee) params.set("onlyEmployee", "true");
  const query = params.toString();
  const res = await fetchData({
    endpoint: `/visa/passport-acknowledgement/${id}/generate${query ? `?${query}` : ""}`,
    method: "POST",
    cache: "no-store",
    data: batchType ? { batchType } : {},
  });
  const data = res as { success?: boolean; data?: PassportAcknowledgementResult; message?: string };
  return {
    success: data?.success ?? true,
    data: data?.data,
    message: data?.message,
  };
};

/** Mark employee passport as handed over - POST /visa/passport-handover/:employeeId */
export const markEmployeePassportHandedOver = async (
  employeeId: string,
): Promise<{ success?: boolean; message?: string }> => {
  const res = await fetchData({
    endpoint: `/visa/passport-handover/${employeeId}`,
    method: "POST",
    cache: "no-store",
  });
  const data = res as { success?: boolean; message?: string };
  return { success: data?.success ?? true, message: data?.message };
};

/** Mark dependant passport as handed over - POST /visa/passport-handover/visa-immigration/:visaImmigrationId */
export const markDependantPassportHandedOver = async (
  visaImmigrationId: string,
): Promise<{ success?: boolean; message?: string }> => {
  const res = await fetchData({
    endpoint: `/visa/passport-handover/visa-immigration/${visaImmigrationId}`,
    method: "POST",
    cache: "no-store",
  });
  const data = res as { success?: boolean; message?: string };
  return { success: data?.success ?? true, message: data?.message };
};

/** Generate Passport Acknowledgement for a dependant - POST /visa/passport-acknowledgement/visa-immigration/:visaImmigrationId/generate */
export const generateDependantPassportAcknowledgement = async (
  visaImmigrationId: string,
): Promise<{ success?: boolean; data?: PassportAcknowledgementResult; message?: string }> => {
  const res = await fetchData({
    endpoint: `/visa/passport-acknowledgement/visa-immigration/${visaImmigrationId}/generate`,
    method: "POST",
    cache: "no-store",
  });
  const data = res as { success?: boolean; data?: PassportAcknowledgementResult; message?: string };
  return {
    success: data?.success ?? true,
    data: data?.data,
    message: data?.message,
  };
};

/** Generate LE confirmation letter for a candidate - POST /visa/invitation-letter/:candidateId/generate */
export const generateInvitationLetter = async (
  candidateId: string,
): Promise<{ success?: boolean; data?: unknown; message?: string }> => {
  try {
    const res = await fetchData({
      endpoint: `/visa/invitation-letter/${candidateId}/generate`,
      method: "POST",
      cache: "no-store",
    });
    const data = res as { success?: boolean; data?: unknown; message?: string };
    return {
      success: data?.success ?? true,
      data: data?.data,
      message: data?.message,
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Close an HCU batch - POST /visa/hcu-batch/:batchId/close/:batchType */
export const closeHcuBatch = async (
  batchId: string,
  batchType: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT",
): Promise<{ success: boolean; message?: string }> => {
  const res = await fetchData({
    endpoint: `/visa/hcu-batch/${batchId}/close/${batchType}`,
    method: "POST",
    cache: "no-store",
  });
  const data = res as { success?: boolean; message?: string };
  return { success: data?.success ?? true, message: data?.message };
};

/** Get HCU batches - GET /visa/hcu-batch. Pass params for paginated response. */
export const getHcuBatches = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: "all" | "OPEN" | "CLOSED";
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.status && params.status !== "all")
    searchParams.set("status", params.status);
  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `/visa/hcu-batch${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Get HCU batch candidates (paginated) - GET /visa/hcu-batch/:batchId/candidates */
export const getHcuBatchCandidates = async (
  batchId: string,
  page = 1,
  limit = 25,
  opts?: {
    search?: string;
    statusFilter?:
    | "all"
    | "pending"
    | "booked"
    | "hcu-cleared"
    | "ready"
    | "collected";
    divisionErOnly?: boolean;
    passportAcknowledgement?: boolean;
  },
) => {
  const searchParams = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (opts?.search?.trim()) searchParams.set("search", opts.search.trim());
  if (opts?.statusFilter && opts.statusFilter !== "all")
    searchParams.set("statusFilter", opts.statusFilter);
  if (opts?.divisionErOnly) searchParams.set("divisionErOnly", "true");
  if (opts?.passportAcknowledgement)
    searchParams.set("passportAcknowledgement", "true");
  const res = await fetchData({
    endpoint: `/visa/hcu-batch/${batchId}/candidates?${searchParams.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

export const getHcuBatchEmployees = async (
  batchId: string,
  page = 1,
  limit = 25,
  opts?: {
    search?: string;
    statusFilter?: "all" | "pending" | "booked" | "hcu-cleared" | "ready" | "collected";
    passportAcknowledgement?: boolean;
  },
) => {
  const searchParams = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (opts?.search?.trim()) searchParams.set("search", opts.search.trim());
  if (opts?.statusFilter && opts.statusFilter !== "all")
    searchParams.set("statusFilter", opts.statusFilter);
  if (opts?.passportAcknowledgement)
    searchParams.set("passportAcknowledgement", "true");
  return fetchData({
    endpoint: `/visa/hcu-batch/${batchId}/employees?${searchParams.toString()}`,
    method: "GET",
    cache: "no-store",
  });
};

/** Get all RV batches (paginated, filterable) - GET /visa/rv-batch */
export const getRvBatches = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: "all" | "OPEN" | "CLOSED";
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.status && params.status !== "all")
    searchParams.set("status", params.status);
  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `/visa/rv-batch${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Get all RV request batches - GET /visa/rv-request-batch */
export const getRvRequestBatches = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: "all" | "OPEN" | "CLOSED";
  batchType?: "EMPLOYEE" | "DEPENDANT";
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.status && params.status !== "all")
    searchParams.set("status", params.status);
  if (params?.batchType) searchParams.set("batchType", params.batchType);
  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `/visa/rv-request-batch${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Download RV request batch documents - GET /visa/rv-request-batch/:batchId/download */
export const downloadRvRequestBatch = async (
  batchId: string,
): Promise<Blob> => {
  const blob = await fetchData({
    endpoint: `/visa/rv-request-batch/${batchId}/download`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  });
  return blob as Blob;
};

/** Generate RV request batch from RV batch - POST /visa/rv-request-batch/:batchId/generate */
export const generateRvRequestBatch = async (batchId: string) => {
  const res = await fetchData({
    endpoint: `/visa/rv-request-batch/${batchId}/generate`,
    method: "POST",
    cache: "no-store",
  });
  return res;
};

/** Upload RV payment documents (payment slip and/or RV stamped) - POST /visa/visa-team/update-rv-payment */
export const updateRvPayment = async (
  employeeId: string,
  payload: {
    paymentSlip?: File;
    rvStamp?: File;
    residenceVisaApplicationType?: string;
    residenceVisaIssuedDate?: string;
    residenceVisaPaymentDate?: string;
    residenceVisaValidityPeriod?: string;
    residenceVisaExpiryDate?: string;
    residenceVisaNumber?: string;
    /** With the RV stamp: REQUIRED | NOT_REQUIRED (default NOT_REQUIRED) */
    balancePeriodStatus?: string;
  },
): Promise<{ success: boolean; data?: unknown; message?: string }> => {
  const { paymentSlip, rvStamp, ...fields } = payload;
  const formData = new FormData();
  formData.append("employeeId", employeeId);
  if (paymentSlip) formData.append("paymentSlip", paymentSlip);
  if (rvStamp) formData.append("rvStamp", rvStamp);
  Object.entries(fields).forEach(([key, val]) => {
    if (val !== undefined && val !== "") formData.append(key, val);
  });

  if (!paymentSlip && !rvStamp) {
    return { success: false, message: "At least one file is required" };
  }

  try {
    const res = await submitFormData({
      endpoint: `/visa/visa-team/update-rv-payment`,
      formData,
      responseType: "json",
    });
    if (res && typeof res === "object" && "data" in res) {
      const status = (res as { status?: number }).status ?? 0;
      const ok = status >= 200 && status < 300;
      const payload = res.data as { success?: boolean; message?: string };
      return {
        success: ok && (payload?.success ?? true),
        data: res.data,
        message: payload?.message,
      };
    }
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : "Upload failed",
    };
  }
  return { success: false, message: "Upload failed" };
};

/** Upload RV payment documents for a dependant - POST /visa/visa-team/update-rv-payment/visa-immigration/:visaImmigrationId */
export const updateDependantRvPayment = async (
  visaImmigrationId: string,
  payload: {
    paymentSlip?: File;
    rvStamp?: File;
    residenceVisaApplicationType?: string;
    residenceVisaIssuedDate?: string;
    residenceVisaPaymentDate?: string;
    residenceVisaValidityPeriod?: string;
    residenceVisaExpiryDate?: string;
    residenceVisaNumber?: string;
    /** With the RV stamp: REQUIRED | NOT_REQUIRED (default NOT_REQUIRED) */
    balancePeriodStatus?: string;
  },
): Promise<{ success: boolean; data?: unknown; message?: string }> => {
  const { paymentSlip, rvStamp, ...fields } = payload;
  if (!paymentSlip && !rvStamp) {
    return { success: false, message: "At least one file is required" };
  }

  const formData = new FormData();
  if (paymentSlip) formData.append("paymentSlip", paymentSlip);
  if (rvStamp) formData.append("rvStamp", rvStamp);
  Object.entries(fields).forEach(([key, val]) => {
    if (val !== undefined && val !== "") formData.append(key, val);
  });

  try {
    const res = await submitFormData({
      endpoint: `/visa/visa-team/update-rv-payment/visa-immigration/${visaImmigrationId}`,
      formData,
      responseType: "json",
    });
    if (res && typeof res === "object" && "data" in res) {
      const status = (res as { status?: number }).status ?? 0;
      const ok = status >= 200 && status < 300;
      const payload = res.data as { success?: boolean; message?: string };
      return {
        success: ok && (payload?.success ?? true),
        data: res.data,
        message: payload?.message,
      };
    }
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : "Upload failed",
    };
  }
  return { success: false, message: "Upload failed" };
};

/** Generate general contract for an employee - POST /visa/general-contract/:employeeId/generate */
export const generateGeneralContract = async (
  employeeId: string,
): Promise<{ success: boolean; data?: unknown; message?: string }> => {
  try {
    const res = await fetchData({
      endpoint: `/visa/general-contract/${employeeId}/generate`,
      method: "POST",
      cache: "no-store",
    });
    const data = res as { success?: boolean; message?: string };
    return {
      success: data?.success ?? true,
      data: (res as { data?: unknown })?.data,
      message: data?.message,
    };
  } catch (err) {
    return {
      success: false,
      message:
        err instanceof Error ? err.message : "Failed to generate contract",
    };
  }
};

/** Get general contract file key for an employee - GET /visa/general-contract/:employeeId/pdf-url */
export const getGeneralContractFileKey = async (
  employeeId: string,
): Promise<{ success: boolean; fileKey?: string; message?: string }> => {
  try {
    const res = await fetchData({
      endpoint: `/visa/general-contract/${employeeId}/pdf-url`,
      method: "GET",
      cache: "no-store",
    });
    const data = res as { success?: boolean; data?: { url?: string }; message?: string };
    return {
      success: data?.success ?? true,
      fileKey: data?.data?.url,
      message: data?.message,
    };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : "Failed to get contract",
    };
  }
};

/** Get RV request batch employees (paginated) - GET /visa/rv-request-batch/:batchId/employees */
export const getRvRequestBatchEmployees = async (
  batchId: string,
  page = 1,
  limit = 10,
  batchType?: string,
) => {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (batchType) params.set("batchType", batchType);
  const res = await fetchData({
    endpoint: `/visa/rv-request-batch/${batchId}/employees?${params.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Close RV request batch - POST /visa/rv-request-batch/:batchId/close */
export const closeRvRequestBatch = async (batchId: string) => {
  const res = await fetchData({
    endpoint: `/visa/rv-request-batch/${batchId}/close`,
    method: "POST",
    cache: "no-store",
  });
  return res;
};

/** Download RV application forms (zip) - GET /visa/rv-batch/:batchId/download-rv-applications */
export const downloadRvApplications = async (
  batchId: string,
): Promise<Blob> => {
  const blob = await fetchData({
    endpoint: `/visa/rv-batch/${batchId}/download-rv-applications`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  });
  return blob as Blob;
};

/**
 * Generate one person's RV application form -
 * POST /visa/rv-batch/:batchId/employees/:employeeId/generate-rv-application
 * Pass dependantId for a dependant in a DEPENDANT batch.
 */
export const generateRvApplication = async (
  batchId: string,
  employeeId: string,
  dependantId?: string,
) => {
  const query = dependantId ? `?dependantId=${encodeURIComponent(dependantId)}` : "";
  const res = await fetchData({
    endpoint: `/visa/rv-batch/${batchId}/employees/${employeeId}/generate-rv-application${query}`,
    method: "POST",
    cache: "no-store",
  });
  return res;
};

/** Get RV batch employees (paginated) - GET /visa/rv-batch/:batchId/employees */
export const getRvBatchEmployees = async (
  batchId: string,
  page = 1,
  limit = 10,
  batchType?: string,
) => {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (batchType) params.set("batchType", batchType);
  const res = await fetchData({
    endpoint: `/visa/rv-batch/${batchId}/employees?${params.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Get DIE batch candidates (paginated) - for viewing when batch is CLOSED */
export const getDieBatchCandidates = async (
  batchId: string,
  page = 1,
  limit = 100,
  filters?: { search?: string; nationality?: string },
) => {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (filters?.search?.trim()) params.set("search", filters.search.trim());
  if (filters?.nationality && filters.nationality !== "all") params.set("nationality", filters.nationality);
  const res = await fetchData({
    endpoint: `/visa/die-request-batch/${batchId}/candidates?${params.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Get DIE batch employees (paginated) - for EMPLOYEE type batches */
export const getDieBatchEmployees = async (
  batchId: string,
  page = 1,
  limit = 100,
) => {
  const res = await fetchData({
    endpoint: `/visa/die-request-batch/${batchId}/employees?page=${page}&limit=${limit}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Add candidates to DIE request batch (upload cover letter to selected candidates) */
export const addCandidatesToDieBatch = async (
  dieBatchId: string,
  candidateIds: string[],
) => {
  const res = await fetchData({
    endpoint: `/visa/die-request-batch/${dieBatchId}/candidates`,
    method: "POST",
    cache: "no-store",
    params: { candidateIds },
  });
  return res;
};

export const addEmployeesToDieBatch = async (
  dieBatchId: string,
  employeeIds: string[],
) => {
  const res = await fetchData({
    endpoint: `/visa/die-request-batch/${dieBatchId}/employees`,
    method: "POST",
    cache: "no-store",
    params: { employeeIds },
  });
  return res;
};

/** Upload PCEC cover letter for an employee + add to DIE batch */
export const uploadPcecCoverLetterEmployee = async (
  dieBatchId: string,
  employeeDbId: string,
  file: File,
  dependantOnly = false,
): Promise<{ success: boolean; data?: unknown }> => {
  const formData = new FormData();
  formData.append("pcecCoverLetter", file);
  const res = await submitFormData({
    endpoint: `/visa/die-request-batch/${dieBatchId}/employee/${employeeDbId}/pcec-cover-letter${dependantOnly ? "?dependantOnly=true" : ""}`,
    formData,
    responseType: "json",
  });
  const r = res as { data?: unknown; status?: number };
  return {
    success: (r.status ?? 0) >= 200 && (r.status ?? 0) < 300 && !!r.data,
    data: r.data,
  };
};

export const generateInvitationLetterForEmployeeDependant = async (
  batchId: string,
  visaImmigrationId: string,
): Promise<{ success: boolean; message?: string }> => {
  const res = await fetchData({
    endpoint: `/visa/die-request-batch/${batchId}/visa-immigration/${visaImmigrationId}/generate-invitation-letter`,
    method: "POST",
    cache: "no-store",
  });
  const d = res as { success?: boolean; message?: string };
  return { success: d?.success ?? true, message: d?.message };
};

export const uploadEmployeeDependantLePayment = async (
  batchId: string,
  visaImmigrationId: string,
  landingEndorsementIssuedDate: string,
  paymentSlip: File,
): Promise<{ success: boolean; data?: unknown; message?: string }> => {
  const formData = new FormData();
  formData.append("paymentSlip", paymentSlip);
  formData.append("landingEndorsementIssuedDate", landingEndorsementIssuedDate);
  const res = await submitFormData({
    endpoint: `/visa/die-request-batch/${batchId}/visa-immigration/${visaImmigrationId}/le-payment`,
    formData,
    responseType: "json",
  });
  const r = res as { data?: { message?: string }; status?: number };
  const ok = (r.status ?? 0) >= 200 && (r.status ?? 0) < 300;
  return {
    success: ok && !!r.data,
    data: r.data,
    message: ok ? undefined : (r.data?.message ?? "Upload failed"),
  };
};

export const uploadEmployeeDependantLeCoverLetter = async (
  batchId: string,
  employeeId: string,
  visaImmigrationId: string,
  file: File,
): Promise<{ success: boolean; data?: unknown }> => {
  const formData = new FormData();
  formData.append("leCoverLetter", file);
  const res = await submitFormData({
    endpoint: `/visa/die-request-batch/${batchId}/employee/${employeeId}/visa-immigration/${visaImmigrationId}/le-cover-letter`,
    formData,
    responseType: "json",
  });
  const r = res as { data?: unknown; status?: number };
  return {
    success: (r.status ?? 0) >= 200 && (r.status ?? 0) < 300 && !!r.data,
    data: r.data,
  };
};

/** Upload cover letter for an employee in a restamping PCEC batch */
export const uploadRestampingCoverLetter = async (
  employeeId: string,
  file: File,
): Promise<{ success: boolean; data?: unknown }> => {
  const formData = new FormData();
  formData.append("pcecCoverLetter", file);
  const res = await submitFormData({
    endpoint: `/visa/pcec-batch/employee/${employeeId}/cover-letter`,
    formData,
    responseType: "json",
  });
  const r = res as { data?: unknown; status?: number };
  return {
    success: (r.status ?? 0) >= 200 && (r.status ?? 0) < 300,
    data: r.data,
  };
};

/** Upload PCEC cover letter for a candidate - POST /onboarding/candidate/:candidateId/pcec-cover-letter */
export const uploadPcecCoverLetter = async (
  dieBatchId: string,
  candidateId: string,
  file: File,
): Promise<{ success: boolean; data?: unknown }> => {
  const formData = new FormData();
  formData.append("dieRequestBatchId", dieBatchId);
  formData.append("pcecCoverLetter", file);
  const res = await submitFormData({
    endpoint: `/onboarding/candidate/${candidateId}/pcec-cover-letter`,
    formData,
    responseType: "json",
  });
  const r = res as { data?: unknown; status?: number };
  return {
    success: (r.status ?? 0) >= 200 && (r.status ?? 0) < 300 && !!r.data,
    data: r.data,
  };
};

/** Bulk upload or attach PCEC cover letter for selected candidates / employees */
export const bulkUploadPcecCoverLetter = async (
  dieBatchId: string,
  file: File | null | undefined,
  options: {
    candidateIds?: string[];
    employeeIds?: string[];
    dependantOnly?: boolean;
  },
): Promise<{ success: boolean; data?: unknown; message?: string }> => {
  const formData = new FormData();
  if (file) {
    formData.append("pcecCoverLetter", file);
  }
  if (options.candidateIds?.length) {
    formData.append("candidateIds", JSON.stringify(options.candidateIds));
  }
  if (options.employeeIds?.length) {
    formData.append("employeeIds", JSON.stringify(options.employeeIds));
  }
  if (options.dependantOnly) {
    formData.append("dependantOnly", "true");
  }

  const res = await submitFormData({
    endpoint: `/visa/die-request-batch/${dieBatchId}/pcec-cover-letter/bulk`,
    formData,
    responseType: "json",
  });
  const r = res as { data?: { message?: string }; status?: number };
  const ok = (r.status ?? 0) >= 200 && (r.status ?? 0) < 300;
  return {
    success: ok,
    data: r.data,
    message: ok ? undefined : (r.data?.message ?? "Bulk upload failed"),
  };
};

/** Remove candidate or employee entry from DIE batch with mandatory reason */
export const removeDieBatchEntry = async (
  dieBatchId: string,
  payload: {
    candidateId?: string;
    employeeId?: string;
    reason: string;
  },
): Promise<{ success: boolean; message?: string }> => {
  const res = await fetchData({
    endpoint: `/visa/die-request-batch/${dieBatchId}/entries/remove`,
    method: "POST",
    data: payload,
    cache: "no-store",
  });
  const d = res as { success?: boolean; message?: string };
  return { success: d?.success ?? true, message: d?.message };
};

/** Move candidate or employee entry to another DIE batch */
export const moveDieBatchEntry = async (
  dieBatchId: string,
  payload: {
    targetBatchId: string;
    candidateId?: string;
    employeeId?: string;
    keepCoverLetter?: "SOURCE" | "TARGET";
    reason?: string;
  },
): Promise<{
  success: boolean;
  conflict?: boolean;
  sourceCoverLetterKey?: string;
  targetCoverLetterKey?: string;
  message?: string;
}> => {
  const res = await fetchData({
    endpoint: `/visa/die-request-batch/${dieBatchId}/entries/move`,
    method: "POST",
    data: payload,
    cache: "no-store",
  });
  const d = res as {
    success?: boolean;
    conflict?: boolean;
    sourceCoverLetterKey?: string;
    targetCoverLetterKey?: string;
    message?: string;
    data?: any;
  };
  if (d?.data?.conflict) {
    return {
      success: false,
      conflict: true,
      sourceCoverLetterKey: d.data.sourceCoverLetterKey,
      targetCoverLetterKey: d.data.targetCoverLetterKey,
      message: d.data.message,
    };
  }
  return {
    success: d?.success ?? true,
    conflict: d?.conflict ?? false,
    message: d?.message,
  };
};

/** Get list of OPEN DIE batches for move target */
export const getOpenDieBatches = async (
  batchType?: string,
): Promise<{ success: boolean; data?: Array<{ id: string; pcecRefNo: string; batchType: string }> }> => {
  const query = batchType ? `?batchType=${batchType}` : "";
  const res = await fetchData({
    endpoint: `/visa/die-request-batch/open${query}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data?: Array<{ id: string; pcecRefNo: string; batchType: string }> };
};

export type ExportFilters = {
  search?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  nationality?: string;
  employmentType?: string;
  createdFrom?: string;
  createdTo?: string;
  stageFilter?: string;
  pendingPoliceClearance?: boolean;
  /** Clicked dashboard stat card + day: export only its records. */
  statsCard?: string;
  statsDate?: string;
};

/** Export visa team candidates as an Excel file (blob). */
export const exportVisaTeamCandidatesExcel = async (
  status?: VisaHeadStatus,
  filters?: ExportFilters,
): Promise<Blob> => {
  const params = new URLSearchParams();
  // A clicked stat card sets the records; the page's own status is not applied.
  if (filters?.statsCard && filters.statsDate) {
    params.set("statsCard", filters.statsCard);
    params.set("statsDate", filters.statsDate);
  } else if (status?.trim() && status !== "all") params.set("status", status.trim());
  if (filters?.search?.trim()) params.set("search", filters.search.trim());
  if (filters?.divisionCode && filters.divisionCode !== "all") params.set("divisionCode", filters.divisionCode);
  if (filters?.subdivisionCode && filters.subdivisionCode !== "all") params.set("subdivisionCode", filters.subdivisionCode);
  if (filters?.nationality && filters.nationality !== "all") params.set("nationality", filters.nationality);
  if (filters?.employmentType && filters.employmentType !== "all") params.set("employmentType", filters.employmentType);
  if (filters?.createdFrom) params.set("createdFrom", filters.createdFrom);
  if (filters?.createdTo) params.set("createdTo", filters.createdTo);
  if (filters?.stageFilter && filters.stageFilter !== "all") params.set("stageFilter", filters.stageFilter);
  if (filters?.pendingPoliceClearance) params.set("pendingPoliceClearance", "true");
  const query = params.toString() ? `?${params.toString()}` : "";
  const blob = await fetchData({
    endpoint: `/visa/visa-team/get-all-candidates/export-excel${query}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  });
  return blob as Blob;
};

/** Export visa team head candidates as an Excel file (blob). */
export const exportVisaHeadCandidatesExcel = async (
  status?: VisaHeadStatus,
  filters?: ExportFilters,
): Promise<Blob> => {
  const params = new URLSearchParams();
  // A clicked stat card sets the records; the page's own status is not applied.
  if (filters?.statsCard && filters.statsDate) {
    params.set("statsCard", filters.statsCard);
    params.set("statsDate", filters.statsDate);
  } else if (status?.trim() && status !== "all") params.set("status", status.trim());
  if (filters?.search?.trim()) params.set("search", filters.search.trim());
  if (filters?.divisionCode && filters.divisionCode !== "all") params.set("divisionCode", filters.divisionCode);
  if (filters?.subdivisionCode && filters.subdivisionCode !== "all") params.set("subdivisionCode", filters.subdivisionCode);
  if (filters?.nationality && filters.nationality !== "all") params.set("nationality", filters.nationality);
  if (filters?.employmentType && filters.employmentType !== "all") params.set("employmentType", filters.employmentType);
  if (filters?.createdFrom) params.set("createdFrom", filters.createdFrom);
  if (filters?.createdTo) params.set("createdTo", filters.createdTo);
  if (filters?.stageFilter && filters.stageFilter !== "all") params.set("stageFilter", filters.stageFilter);
  if (filters?.pendingPoliceClearance) params.set("pendingPoliceClearance", "true");
  const query = params.toString() ? `?${params.toString()}` : "";
  const blob = await fetchData({
    endpoint: `/visa/visa-team-head/get-all-candidates/export-excel${query}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  });
  return blob as Blob;
};

/** GET visa head candidates by status with backend pagination and filtering. */
export const getVisaHeadCandidatesByStatus = async (
  status?: VisaHeadStatus,
  page: number = 1,
  pageSize: number = 10,
  pendingPoliceClearance: boolean = false,
  filters?: {
    search?: string;
    divisionCode?: string;
    subdivisionCode?: string;
    nationality?: string;
    employmentType?: string;
    createdFrom?: string;
    createdTo?: string;
    stageFilter?: string;
    /** Dashboard stat card + day: only the candidates behind that number. */
    statsCard?: string;
    statsDate?: string;
  },
) => {
  try {
    const params = new URLSearchParams();
    if (filters?.statsCard && filters.statsDate) {
      params.set("statsCard", filters.statsCard);
      params.set("statsDate", filters.statsDate);
    }
    if (status?.trim() && status !== "all") params.set("status", status.trim());
    params.set("page", String(page));
    params.set("pageSize", String(pageSize));
    if (pendingPoliceClearance) params.set("pendingPoliceClearance", "true");
    if (filters?.search?.trim()) params.set("search", filters.search.trim());
    if (filters?.divisionCode && filters.divisionCode !== "all") params.set("divisionCode", filters.divisionCode);
    if (filters?.subdivisionCode && filters.subdivisionCode !== "all") params.set("subdivisionCode", filters.subdivisionCode);
    if (filters?.nationality && filters.nationality !== "all") params.set("nationality", filters.nationality);
    if (filters?.employmentType && filters.employmentType !== "all") params.set("employmentType", filters.employmentType);
    if (filters?.createdFrom) params.set("createdFrom", filters.createdFrom);
    if (filters?.createdTo) params.set("createdTo", filters.createdTo);
    if (filters?.stageFilter && filters.stageFilter !== "all") params.set("stageFilter", filters.stageFilter);
    const res = await fetchData({
      endpoint: `/visa/visa-team-head/get-all-candidates?${params.toString()}`,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Request correction for a candidate by candidateId. Visa Team Head only. */
export const requestCorrection = async (
  candidateId: string,
  correctionData?: any,
) => {
  try {
    const res = await fetchData({
      endpoint: `/visa/${candidateId}/visa-team-head/request-correction`,
      method: "POST",
      params: correctionData || {},
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Request correction on the police clearance document. Returns the onboarding form to the division that onboarded the candidate. Visa Team Head only. */
export const requestPoliceClearanceCorrection = async (
  candidateId: string,
  comment: string,
) => {
  try {
    const res = await fetchData({
      endpoint: `/visa/${candidateId}/visa-team-head/request-pc-correction`,
      method: "POST",
      params: { comment },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Approve candidate by candidateId. Visa Team Head only. */
export const approveCandidate = async (
  candidateId: string,
) => {
  try {
    const res = await fetchData({
      endpoint: `/visa/${candidateId}/visa-team-head/approve`,
      method: "POST",
      //   body: approvalData || {},
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Approve candidate by candidateId. Visa Team only. */
export const approveCandidateByVisaTeam = async (
  candidateId: string,
) => {
  try {
    const res = await fetchData({
      endpoint: `/visa/${candidateId}/visa-team/approve`,
      method: "POST",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Review candidate by candidateId. Visa Team Head only. */
export const reviewCandidate = async (
  candidateId: string,
) => {
  try {
    const res = await fetchData({
      endpoint: `/visa/${candidateId}/visa-team-head/review`,
      method: "POST",
      //   body: reviewData || {},
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

// api/visa-head/index.ts
export const getVisaCandidateById = async (candidateId: string) => {
  try {

    // Based on your pattern, the endpoint should be:
    // /visa/{candidateId}/visa-team-head/details
    const res = await fetchData({
      endpoint: `/visa/${candidateId}/visa-team-head/details`,
      method: "GET",
      cache: "no-store",
    });


    // Check response format
    if (res?.success && res?.data) {
      return res.data;
    } else if (res?.success && res?.candidate) {
      return res.candidate;
    } else if (res?.id || res?.employeeId) {
      // If the response itself is the candidate data
      return res;
    } else {
      console.error("Unexpected response format:", res);
      throw new Error("Invalid response format from API");
    }
  } catch (error: any) {
    console.error("Error in getVisaCandidateById:", error);

    // Try alternative: get from all candidates list
    try {
      const allCandidates = await getVisaHeadCandidatesByStatus("all");

      if (allCandidates?.data) {
        const candidate = allCandidates.data.find(
          (c: any) => c.id === candidateId || c.candidateId === candidateId,
        );
        if (candidate) {
          return candidate;
        }
      }
    } catch (fallbackError) {
      console.error("Fallback also failed:", fallbackError);
    }

    throw new Error(
      `Failed to fetch visa candidate details: ${error.message || "Unknown error"
      }`,
    );
  }
};

/** Get sidebar stats for Visa Team Head (counts of pending items) */
export const getVisaHeadSidebarStats = async () => {
  const res = await fetchData({
    endpoint: `${BASE}/visa-team-head/sidebar-stats`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** LE Workorder: get all POEA-only LE batches (paginated) */
export const getPoeaLeBatches = async (params?: {
  page?: number;
  limit?: number;
  status?: "all" | "OPEN" | "CLOSED";
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.status && params.status !== "all")
    searchParams.set("status", params.status);
  searchParams.set("candidateScope", "POEA_ONLY");
  const res = await fetchData({
    endpoint: `${BASE}/le-work-order-batches?${searchParams.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Get presigned download URLs for job order and visa guarantee letter of an LE batch */
export const getLeBatchDocumentUrls = async (batchId: string) => {
  const res = await fetchData({
    endpoint: `${BASE}/le-batch/${batchId}/document-urls`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Generate Visa Guarantee letter for a POEA LE batch */
export const generateVisaGuaranteeLetter = async (batchId: string) => {
  const res = await fetchData({
    endpoint: `${BASE}/le-batch/${batchId}/generate-visa-guarantee`,
    method: "POST",
    cache: "no-store",
  });
  return res;
};

/** Generate Job Order letter for a POEA LE batch */
export const generateJobOrderLetter = async (batchId: string) => {
  const res = await fetchData({
    endpoint: `${BASE}/le-batch/${batchId}/generate-job-order`,
    method: "POST",
    cache: "no-store",
  });
  return res;
};

/** Generate Visa Process Contract for an LE Reapply batch */
export const generateLeReapplyVisaProcessContract = async (batchId: string) => {
  const res = await fetchData({
    endpoint: `${BASE}/le-batch/${batchId}/generate-visa-process-contract`,
    method: "POST",
    cache: "no-store",
  });
  return res;
};

/** Generate LE Petty Cash for a closed LE batch */
export const generateLePettyCash = async (batchId: string) => {
  const res = await fetchData({
    endpoint: `${BASE}/le-batch/${batchId}/generate-petty-cash`,
    method: "POST",
    cache: "no-store",
  });
  return res;
};

/** Generate Recommendation Letter for an LE Reapply batch */
export const generateLeReapplyRecommendationLetter = async (batchId: string) => {
  const res = await fetchData({
    endpoint: `${BASE}/le-batch/${batchId}/generate-recommendation-letter`,
    method: "POST",
    cache: "no-store",
  });
  return res;
};

/** Download C-1 monthly report as Excel blob (active or inactive expat employees) */
export const downloadC1Report = async (status: "active" | "inactive"): Promise<Blob> => {
  const blob = await fetchData({
    endpoint: `/employee-master-data/c1-report?status=${status}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  });
  return blob as Blob;
};

/** GET all active divisions with subdivisions for filter dropdowns. */
export const getAllDivisionsForFilter = async (): Promise<{
  success: boolean;
  data: Array<{
    id: string;
    companyName: string;
    productCode: string;
    subDivisions: Array<{ id: string; lobCode: string; lobName: string }>;
  }>;
}> => {
  return await fetchData({
    endpoint: "/users/divisions/get-all",
    method: "GET",
    cache: "no-store",
  });
};

/* -------------------------------------------------------------------------- */
/*                     LE REAPPLY APPROVAL WORKFLOW                           */
/* -------------------------------------------------------------------------- */

export const getLeReapplyEventsForApproval = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{ success: boolean; events: import("@/api/division-er").LeReapplyEvent[]; pagination: import("@/api/division-er").PaginationMeta }> => {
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
}): Promise<{ success: boolean; events: import("@/api/division-er").LeReapplyEvent[]; pagination: import("@/api/division-er").PaginationMeta }> => {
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

/* -------------------------------------------------------------------------- */
/*                               RV PENALTIES                                 */
/* -------------------------------------------------------------------------- */

export type VisaPenaltyType = "RV" | "RRV" | "BALANCE_PERIOD";

export type VisaPenalty = {
  id: string;
  penaltyType: VisaPenaltyType;
  status: "ACTIVE" | "WAIVED" | "CHARGED";
  arrivalDate: string | null;
  passportAcknowledgementDate: string | null;
  /** Empty while the penalty is only from the passport submission */
  passportDieSubmissionDate: string | null;
  /** RRV: the RV being renewed; BALANCE_PERIOD: the 6-month RV. RV rows are based on the arrival date instead */
  visaExpiryDate: string | null;
  /** Arrival + 30 days for RV, visa expiry for RRV / BALANCE_PERIOD */
  deadline: string | null;
  overdueDays: number;
  /** Always USD */
  penaltyAmount: number;
  isAmountOverridden: boolean;
  suggestedWaiverReason: "VISA_TEAM_DELAY" | null;
  remarks: string | null;
  waivedBy: string | null;
  waivedByName: string | null;
  waivedAt: string | null;
  isBilled: boolean;
  billedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** List only */
  divisionName?: string | null;
  subdivisionName?: string | null;
  employee: {
    id: string;
    fullName: string;
    employeeNo: string | null;
    divisionCode: string;
    subdivisionCode: string | null;
  };
  visaImmigration: {
    id: string;
    passportFullName: string;
    passportNumber: string;
    relationWithCandidate: string | null;
  };
};

/** Save the passport DIE submission date for one person and run the penalty engine - PUT /visa/rv-penalty/die-submission/:visaImmigrationId */
export const setDieSubmissionDate = async (
  visaImmigrationId: string,
  passportDieSubmissionDate: string,
): Promise<{
  success: boolean;
  message?: string;
  data?: { penalty: VisaPenalty | null; warning: string | null };
}> =>
  fetchData({
    endpoint: `/visa/rv-penalty/die-submission/${visaImmigrationId}`,
    method: "PUT",
    cache: "no-store",
    data: { passportDieSubmissionDate },
  });

export type VisaPenaltyFilterOptions = {
  divisions: { code: string; name: string }[];
  subdivisions: { code: string; name: string; divisionCode: string }[];
};

/** List RV penalties (paginated) - GET /visa/rv-penalty */
export const getVisaPenalties = async (params: {
  page: number;
  limit: number;
  /** Name, EPF, NIC/passport no., email or the visa holder's passport */
  search?: string;
  /** CLEARED = an active penalty billed to the division */
  status?: "ACTIVE" | "CLEARED" | "WAIVED";
  penaltyType?: VisaPenaltyType;
  holder?: "EMPLOYEE" | "DEPENDANT";
  divisionCode?: string;
  subdivisionCode?: string;
  minAmount?: number;
  maxAmount?: number;
}): Promise<{
  data: VisaPenalty[];
  pagination: { totalCount: number; totalPages: number };
  holderCounts?: { all: number; employee: number; dependant: number };
  filterOptions?: VisaPenaltyFilterOptions;
}> => {
  const searchParams = new URLSearchParams({
    page: String(params.page),
    limit: String(params.limit),
  });
  if (params.search?.trim()) searchParams.set("search", params.search.trim());
  if (params.status) searchParams.set("status", params.status);
  if (params.penaltyType) searchParams.set("penaltyType", params.penaltyType);
  if (params.holder) searchParams.set("holder", params.holder);
  if (params.divisionCode) searchParams.set("divisionCode", params.divisionCode);
  if (params.subdivisionCode) searchParams.set("subdivisionCode", params.subdivisionCode);
  if (params.minAmount !== undefined) searchParams.set("minAmount", String(params.minAmount));
  if (params.maxAmount !== undefined) searchParams.set("maxAmount", String(params.maxAmount));
  return fetchData({
    endpoint: `/visa/rv-penalty?${searchParams.toString()}`,
    method: "GET",
    cache: "no-store",
  });
};

export type PenaltyResidenceVisa = {
  visaNumber: string | null;
  issuedDate: string | null;
  expiryDate: string | null;
};

export type VisaPenaltyDetails = Omit<VisaPenalty, "employee" | "visaImmigration"> & {
  employee: VisaPenalty["employee"] & {
    email: string | null;
    contactNumber: string | null;
    nationality: string | null;
    commencementDate: string | null;
    contractEndDate: string | null;
    designation: { title: string } | null;
  };
  visaImmigration: VisaPenalty["visaImmigration"] & {
    passportNationality: string | null;
    passportDateExpiry: string | null;
  };
  /** RV issued in this penalty's cycle (number is null until it is issued). BALANCE_PERIOD: the 6-month RV. */
  residenceVisa: PenaltyResidenceVisa;
  /** RRV only: the RV that was being renewed. */
  renewedResidenceVisa: PenaltyResidenceVisa | null;
  /** BALANCE_PERIOD only: the balance period stamp, null until it is stamped. */
  balancePeriodVisa: PenaltyResidenceVisa | null;
  division: { code: string; name: string | null };
  subdivision: { code: string; name: string | null } | null;
  rvRequest: {
    requestNo: string;
    rvBatchNo: string;
    batchType: "EMPLOYEE" | "DEPENDANT";
    purpose: "ONBOARDING" | "RENEWAL";
  } | null;
};

/** Penalty details - GET /visa/rv-penalty/:penaltyId */
export const getVisaPenaltyDetails = async (
  penaltyId: string,
): Promise<{ success: boolean; data: VisaPenaltyDetails }> =>
  fetchData({
    endpoint: `/visa/rv-penalty/${penaltyId}`,
    method: "GET",
    cache: "no-store",
  });

/** Edit a penalty's amount and/or status - PATCH /visa/rv-penalty/:penaltyId */
export const updateVisaPenalty = async (
  penaltyId: string,
  data: {
    penaltyAmount?: number;
    /** CHARGED needs billedAt; WAIVED needs remarks */
    status?: "ACTIVE" | "WAIVED" | "CHARGED";
    billedAt?: string;
    remarks?: string;
  },
) =>
  fetchData({
    endpoint: `/visa/rv-penalty/${penaltyId}`,
    method: "PATCH",
    cache: "no-store",
    data,
  });

/** Waive a penalty - POST /visa/rv-penalty/:penaltyId/waive */
export const waiveVisaPenalty = async (penaltyId: string, remarks: string) =>
  fetchData({
    endpoint: `/visa/rv-penalty/${penaltyId}/waive`,
    method: "POST",
    cache: "no-store",
    data: { remarks },
  });

export type PenaltyPersonOption = {
  visaImmigrationId: string;
  name: string;
  relationWithCandidate: string | null;
  detectedPenaltyType: "RV" | "RRV";
  arrivalDate: string | null;
  rvExpiryDate: string | null;
  passportDieSubmissionDate: string | null;
  balancePeriodStatus: BalancePeriodStatus;
  /** The 6-month RV's expiry, only while the balance period is pending */
  balancePeriodRvExpiryDate: string | null;
  balancePeriodDieSubmissionDate: string | null;
};

export type PenaltyEmployeeOption = {
  id: string;
  fullName: string;
  employeeNo: string | null;
  divisionCode: string;
  subdivisionCode: string | null;
  /** False when resigned / terminated / discontinued: no penalty can be added */
  isActive: boolean;
  people: PenaltyPersonOption[];
};

/** Super Admin: employees + their visa holders to add a penalty for - GET /visa/rv-penalty/people */
export const searchPenaltyPeople = async (
  search: string,
): Promise<{ success: boolean; data: PenaltyEmployeeOption[] }> =>
  fetchData({
    endpoint: `/visa/rv-penalty/people?${new URLSearchParams({ search: search.trim() }).toString()}`,
    method: "GET",
    cache: "no-store",
  });

export type ManualPenaltyInput = {
  visaImmigrationId: string;
  penaltyType: VisaPenaltyType;
  passportDieSubmissionDate: string;
  /** Only used when the person's record has no arrival date */
  arrivalDate?: string;
  /** Only used when the person's record has no RV expiry (BALANCE_PERIOD: the 6-month RV's) */
  rvExpiryDate?: string;
  /** Optional starting state. CHARGED is always billed and needs billedAt; WAIVED needs remarks */
  status?: "ACTIVE" | "WAIVED" | "CHARGED";
  isBilled?: boolean;
  billedAt?: string;
  remarks?: string;
};

export type ManualPenaltyPreview = {
  penaltyType: VisaPenaltyType;
  deadline: string | null;
  arrivalDate: string | null;
  rvExpiryDate: string | null;
  arrivalDateFromRecord: boolean;
  rvExpiryDateFromRecord: boolean;
  passportAcknowledgementDate: string | null;
  overdueDays: number | null;
  penaltyAmount: number | null;
  suggestedWaiverReason: "VISA_TEAM_DELAY" | null;
  existingPenaltyId: string | null;
  /** Why it can't be added; null when it can */
  blockedReason: string | null;
};

/** Super Admin: calculate a penalty without saving - POST /visa/rv-penalty/preview */
export const previewManualPenalty = async (
  data: ManualPenaltyInput,
): Promise<{ success: boolean; data: ManualPenaltyPreview }> =>
  fetchData({
    endpoint: `/visa/rv-penalty/preview`,
    method: "POST",
    cache: "no-store",
    data,
  });

/** Super Admin: add a penalty (records the DIE date on the person) - POST /visa/rv-penalty */
export const createManualPenalty = async (
  data: ManualPenaltyInput,
): Promise<{ success: boolean; message?: string; data: VisaPenalty }> =>
  fetchData({
    endpoint: `/visa/rv-penalty`,
    method: "POST",
    cache: "no-store",
    data,
  });

/** Undo a waiver - POST /visa/rv-penalty/:penaltyId/reactivate */
export const reactivateVisaPenalty = async (penaltyId: string) =>
  fetchData({
    endpoint: `/visa/rv-penalty/${penaltyId}/reactivate`,
    method: "POST",
    cache: "no-store",
  });

/* -------------------------------------------------------------------------- */
/*                               BALANCE PERIOD                               */
/* -------------------------------------------------------------------------- */

export type BalancePeriodStatus = "NOT_REQUIRED" | "REQUIRED" | "STAMPED";

export type BalancePeriodItem = {
  visaImmigrationId: string;
  relationWithCandidate: string | null;
  passportFullName: string;
  passportNumber: string;
  passportNationality: string | null;
  residenceVisaNumber: string | null;
  residenceVisaIssuedDate: string | null;
  /** The 6-month RV's expiry: the balance period DIE deadline */
  residenceVisaExpiryDate: string | null;
  balancePeriodPassportSubmissionDate: string | null;
  balancePeriodDieSubmissionDate: string | null;
  /** Balance period passport acknowledgement PDF, once the passport date is saved */
  passportAcknowledgementFileKey: string | null;
  balancePeriodStatus: BalancePeriodStatus;
  /** STAMPED: the 6-month RV (its expiry was the deadline); the current RV is then the balance stamp */
  sixMonthRv: { visaNumber: string; issuedDate: string; expiryDate: string } | null;
  /** STAMPED: the balance period stamp document */
  stampFileKey: string | null;
  employee: {
    id: string;
    fullName: string;
    employeeNo: string | null;
    divisionCode: string;
    subdivisionCode: string | null;
  };
  divisionName: string | null;
  subdivisionName: string | null;
  /** This balance period's penalty, if one applies */
  penalty: {
    id: string;
    overdueDays: number;
    penaltyAmount: number;
    status: "ACTIVE" | "WAIVED" | "CHARGED";
    isBilled: boolean;
  } | null;
};

/** Pending balance period stamping (paginated) - GET /visa/balance-period */
export const getBalancePeriodPending = async (params: {
  page: number;
  limit: number;
  /** UPCOMING: RV expiring within 3 months (or overdue), passport not yet sent to DIE. STAMPED: already stamped */
  view: "UPCOMING" | "ALL" | "STAMPED";
  holder: "EMPLOYEE" | "DEPENDANT";
  search?: string;
  divisionCode?: string;
  subdivisionCode?: string;
}): Promise<{
  data: BalancePeriodItem[];
  pagination: { totalCount: number; totalPages: number };
  holderCounts?: { employee: number; dependant: number };
  viewCounts?: { upcoming: number; all: number; stamped: number };
  filterOptions?: VisaPenaltyFilterOptions;
}> => {
  const searchParams = new URLSearchParams({
    page: String(params.page),
    limit: String(params.limit),
    view: params.view,
    holder: params.holder,
  });
  if (params.search?.trim()) searchParams.set("search", params.search.trim());
  if (params.divisionCode) searchParams.set("divisionCode", params.divisionCode);
  if (params.subdivisionCode) searchParams.set("subdivisionCode", params.subdivisionCode);
  return fetchData({
    endpoint: `/visa/balance-period?${searchParams.toString()}`,
    method: "GET",
    cache: "no-store",
  });
};

/** Save the balance period passport submission date and generate the acknowledgement - PUT /visa/balance-period/:visaImmigrationId/passport-submission */
export const setBalancePeriodPassportSubmissionDate = async (
  visaImmigrationId: string,
  balancePeriodPassportSubmissionDate: string,
): Promise<{ success: boolean; message?: string; data?: { fileKey: string; penalty?: VisaPenalty | null } }> =>
  fetchData({
    endpoint: `/visa/balance-period/${visaImmigrationId}/passport-submission`,
    method: "PUT",
    cache: "no-store",
    data: { balancePeriodPassportSubmissionDate },
  });

/** Save the balance period DIE submission date and run the penalty engine - PUT /visa/rv-penalty/balance-period/die-submission/:visaImmigrationId */
export const setBalancePeriodDieSubmissionDate = async (
  visaImmigrationId: string,
  balancePeriodDieSubmissionDate: string,
): Promise<{
  success: boolean;
  message?: string;
  data?: { penalty: VisaPenalty | null; warning: string | null };
}> =>
  fetchData({
    endpoint: `/visa/rv-penalty/balance-period/die-submission/${visaImmigrationId}`,
    method: "PUT",
    cache: "no-store",
    data: { balancePeriodDieSubmissionDate },
  });

/** Upload the balance period stamp; the person becomes STAMPED - POST /visa/balance-period/:visaImmigrationId/stamp */
export const uploadBalancePeriodStamp = async (
  visaImmigrationId: string,
  data: {
    stamp: File;
    residenceVisaIssuedDate: string;
    residenceVisaExpiryDate: string;
    residenceVisaNumber?: string;
  },
): Promise<{ success: boolean; message?: string }> => {
  const formData = new FormData();
  formData.append("stamp", data.stamp);
  formData.append("residenceVisaIssuedDate", data.residenceVisaIssuedDate);
  formData.append("residenceVisaExpiryDate", data.residenceVisaExpiryDate);
  if (data.residenceVisaNumber) formData.append("residenceVisaNumber", data.residenceVisaNumber);
  const res = await submitFormData({
    endpoint: `/visa/balance-period/${visaImmigrationId}/stamp`,
    formData,
  });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(res.data?.message || "Failed to upload the balance period stamp");
  }
  return res.data;
};

export type VisaTeamPeriodCounts = {
  received: number;
  pending: number;
  approved: number;
  reverted: number;
  leWorkorder: number;
};

/** Visa Team dashboard stats: counts for a date, per month of a year, per year. */
export type VisaTeamPeriodStats = {
  day: VisaTeamPeriodCounts & { date: string };
  year: string;
  months: Array<VisaTeamPeriodCounts & { month: string }>;
  years: Array<VisaTeamPeriodCounts & { year: string }>;
  lastUpdated: string;
};

/** GET Visa Team date-based stats. date = YYYY-MM-DD, year = YYYY; both default to today on the server. */
export const getVisaTeamPeriodStats = async (params: {
  date?: string;
  year?: string;
}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  const qs = query.toString();
  const res = await fetchData({
    endpoint: `/visa/visa-team/dashboard-stats${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: VisaTeamPeriodStats };
};

/** GET Visa Team Head date-based stats (same shape as the Visa Team's). */
export const getVisaTeamHeadPeriodStats = async (params: {
  date?: string;
  year?: string;
}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  const qs = query.toString();
  const res = await fetchData({
    endpoint: `/visa/visa-team-head/dashboard-stats${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: VisaTeamPeriodStats };
};

export {
  getBatchEntryLimitConfig,
  updateBatchEntryLimitConfig,
} from "@/api/super-admin";
