// api/candidate.ts or wherever your fetchData is
import { fetchData, submitFormData } from "..";

import { CandidateOnboardingStatus } from "@/types/candidate-onboarding-status";

/** Executive dashboard summary response (SENIOR_MANAGER_HR, GM). */
export type ExecutiveDashboardSummary = {
  counts: {
    total: number;
    pending: number;
    approved: number;
    reverted: number;
    smHrPending?: number;
    gmPending?: number;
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

/** GET executive dashboard summary (counts, recent activity). */
export const getExecutiveDashboardSummary = async () => {
  try {
    const res = await fetchData({
      endpoint: "/onboarding/executive/dashboard-summary",
      method: "GET",
      cache: "no-store",
    });
    return res as {
      success: boolean;
      data: ExecutiveDashboardSummary;
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export interface Candidate {
  id: string;
  name: string;
  email: string;
  position: string;
  department: string;
  status: CandidateOnboardingStatus;
  appliedDate: string;
  division: string;
  // Add more fields as needed
}

export interface ExecutiveCandidatesParams {
  /** Dashboard stat card + day: only the candidates behind that number. */
  statsCard?: string;
  statsDate?: string;
  status?: CandidateOnboardingStatus;
  page?: number;
  limit?: number;
  search?: string;
  employmentType?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  isExpat?: "LOCAL" | "EXPAT" | "all";
  formStatus?: string;
  /** Filter pending candidates to a specific workflow step role (e.g. "SENIOR_MANAGER_HR" or "GM") */
  pendingAtRole?: string;
  createdFrom?: string;
  createdTo?: string;
}

export interface ExecutiveCandidatesResponse {
  success: boolean;
  data: unknown[];
  pagination?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  filterOptions?: {
    divisions: string[];
    employmentTypes: string[];
    statuses: string[];
  };
}

export interface ExecutiveDivision {
  id: string;
  companyName: string;
  productCode: string;
  isActive: boolean;
}

export interface ExecutiveSubdivision {
  id: string;
  lobCode: string;
  lobName: string;
}

/** GET all divisions from the DB (for filter dropdowns). */
export const getExecutiveDivisions = async (): Promise<ExecutiveDivision[]> => {
  try {
    const res = await fetchData({
      endpoint: "/onboarding/executive/get-all-divisions",
      method: "GET",
      cache: "no-store",
    });
    const data = (res as { data?: ExecutiveDivision[] })?.data;
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
};

/** GET subdivisions under a division by its productCode. */
export const getExecutiveSubdivisions = async (productCode: string): Promise<ExecutiveSubdivision[]> => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/executive/get-subdivisions-by-division?productCode=${encodeURIComponent(productCode)}`,
      method: "GET",
      cache: "no-store",
    });
    const data = (res as { data?: ExecutiveSubdivision[] })?.data;
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
};

export interface PendingSignatoryDocument {
  id: string;
  fullName: string;
  employeeId?: string | null;
  email?: string | null;
  nicOrPassport?: string | null;
  positionAppliedFor?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  isExpat: boolean;
  basicSalary?: string;
  currencyType?: string;
  documentType: string;
  fileKey?: string | null;
  resolvedSignatory: string | null;
  matchedRuleId: string | null;
  approvedAt?: string | null;
  [key: string]: unknown;
}

export interface SignatoryDocumentQueryParams {
  search?: string;
  documentType?: string;
  page?: number;
  limit?: number;
}

export interface SignatoryDocumentPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface SignatoryDocumentsResult {
  data: PendingSignatoryDocument[];
  pagination: SignatoryDocumentPagination;
  documentTypes: string[];
}

const buildSignatoryQueryString = (params?: SignatoryDocumentQueryParams): string => {
  const usp = new URLSearchParams();
  if (params?.search) usp.set("search", params.search);
  if (params?.documentType && params.documentType !== "all") {
    usp.set("documentType", params.documentType);
  }
  if (params?.page) usp.set("page", String(params.page));
  if (params?.limit) usp.set("limit", String(params.limit));
  const qs = usp.toString();
  return qs ? `?${qs}` : "";
};

const fallbackSignatoryResult = (params?: SignatoryDocumentQueryParams): SignatoryDocumentsResult => ({
  data: [],
  pagination: { page: params?.page ?? 1, limit: params?.limit ?? 10, total: 0, totalPages: 1 },
  documentTypes: [],
});

/**
 * GET candidates pending at this workflow step whose Document Signatory Rule
 * resolves to the current user's role — re-evaluated live against
 * DocumentSignatoryRule, so it stays in sync with rule changes. Search, document-type
 * filtering, and pagination are all applied server-side.
 */
export const getPendingSignatoryDocuments = async (
  params?: SignatoryDocumentQueryParams,
): Promise<SignatoryDocumentsResult> => {
  const res = await fetchData({
    endpoint: `/onboarding/executive/pending-signatory-documents${buildSignatoryQueryString(params)}`,
    method: "GET",
    cache: "no-store",
  });
  const data = (res as { data?: PendingSignatoryDocument[] })?.data;
  const pagination = (res as { pagination?: SignatoryDocumentPagination })?.pagination;
  const documentTypes = (res as { documentTypes?: string[] })?.documentTypes;
  if (!Array.isArray(data) || !pagination) return fallbackSignatoryResult(params);
  return { data, pagination, documentTypes: Array.isArray(documentTypes) ? documentTypes : [] };
};

/**
 * GET documents this role has already signed off on — ground-truthed against the
 * actual approver's current role, not the resolved Document Signatory Rule. Search,
 * document-type filtering, and pagination are all applied server-side.
 */
export const getApprovedSignatoryDocuments = async (
  params?: SignatoryDocumentQueryParams,
): Promise<SignatoryDocumentsResult> => {
  const res = await fetchData({
    endpoint: `/onboarding/executive/approved-signatory-documents${buildSignatoryQueryString(params)}`,
    method: "GET",
    cache: "no-store",
  });
  const data = (res as { data?: PendingSignatoryDocument[] })?.data;
  const pagination = (res as { pagination?: SignatoryDocumentPagination })?.pagination;
  const documentTypes = (res as { documentTypes?: string[] })?.documentTypes;
  if (!Array.isArray(data) || !pagination) return fallbackSignatoryResult(params);
  return { data, pagination, documentTypes: Array.isArray(documentTypes) ? documentTypes : [] };
};

/**
 * Bulk signs and approves multiple pending signatory documents.
 * items: array of { id, documentType }
 * signedImg is optional — if omitted, the signature saved on the profile is used.
 */
export const bulkSignAndApproveSignatoryDocuments = async (
  items: { id: string; documentType: string }[],
  signedImg?: File,
) => {
  const formData = new FormData();
  if (signedImg) formData.append("signedImg", signedImg);
  formData.append("items", JSON.stringify(items));

  const res = await submitFormData({
    endpoint: "/onboarding/executive/pending-signatory-documents/bulk-sign",
    formData,
  });
  return res;
};

/**
 * Bulk sign & approve signatory documents in small sequential batches (5 per request),
 * so a large selection doesn't outlive proxy/load-balancer timeouts.
 * Returns the summed succeeded/failed counts; `error` is set if a batch was rejected
 * outright, in which case later batches were not sent.
 */
export const bulkSignAndApproveSignatoryDocumentsInBatches = async (
  items: { id: string; documentType: string }[],
  signedImg: File | undefined,
  onProgress?: (processed: number, total: number) => void,
  batchSize = 5,
): Promise<{ succeeded: number; skipped: number; failed: number; error?: string }> => {
  const result = { succeeded: 0, skipped: 0, failed: 0 };
  const total = items.length;
  onProgress?.(0, total);

  for (let i = 0; i < total; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    let res: any;
    try {
      res = await bulkSignAndApproveSignatoryDocuments(batch, signedImg);
    } catch (err) {
      return {
        ...result,
        error: err instanceof Error ? err.message : "Failed to sign and approve documents",
      };
    }
    if (res?.status >= 400 || (res?.data?.success === false && !res?.data?.data)) {
      return { ...result, error: res?.data?.message ?? "Failed to sign and approve documents" };
    }
    result.succeeded += res?.data?.data?.succeeded ?? 0;
    result.skipped += res?.data?.data?.skipped ?? 0; // already signed (e.g. retry after a timeout)
    result.failed += res?.data?.data?.failed ?? 0;
    onProgress?.(Math.min(i + batchSize, total), total);
  }

  return result;
};

export const getAllCandidateByExecutive = async (
  statusOrParams?: CandidateOnboardingStatus | ExecutiveCandidatesParams
) => {
  try {
    const params: ExecutiveCandidatesParams =
      typeof statusOrParams === "object" && statusOrParams !== null
        ? statusOrParams
        : { status: statusOrParams };

    const searchParams = new URLSearchParams();
    if (params.status) searchParams.set("status", params.status);
    if (params.page != null) searchParams.set("page", String(params.page));
    if (params.limit != null) searchParams.set("limit", String(params.limit));
    if (params.search?.trim()) searchParams.set("search", params.search.trim());
    if (params.employmentType?.trim())
      searchParams.set("employmentType", params.employmentType.trim());
    if (params.divisionCode?.trim())
      searchParams.set("divisionCode", params.divisionCode.trim());
    if (params.subdivisionCode?.trim())
      searchParams.set("subdivisionCode", params.subdivisionCode.trim());
    if (params.isExpat && params.isExpat !== "all")
      searchParams.set("isExpat", params.isExpat);
    if (params.formStatus?.trim())
      searchParams.set("formStatus", params.formStatus.trim());
    if (params.pendingAtRole?.trim())
      searchParams.set("pendingAtRole", params.pendingAtRole.trim());
    if (params.createdFrom) searchParams.set("createdFrom", params.createdFrom);
    if (params.createdTo) searchParams.set("createdTo", params.createdTo);
    if (params.statsCard && params.statsDate) {
      searchParams.set("statsCard", params.statsCard);
      searchParams.set("statsDate", params.statsDate);
    }

    const query = searchParams.toString();
    const endpoint = `/onboarding/executive/get-all-candidates${query ? `?${query}` : ""}`;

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

// Get single candidate by ID
export const getCandidateById = async (id: string) => {
  try {
    const endpoint = `/onboarding/candidate/${id}`;

    const res = await fetchData({
      endpoint,
      method: "GET",
      cache: "no-store",
    });

    return res;
  } catch (error) {
    console.error("Error fetching candidate by id:", error);
    throw error;
  }
};

// Get offer letter PDF for candidate (executive / senior manager HR view)
export const getOfferLetterPdf = async (
  candidateId: string,
  _designation?: string
): Promise<Blob> => {
  const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(
    `${BASE_URL}/onboarding/${candidateId}/senior-manager-hr/get-offer-letter`,
    {
      method: "GET",
      headers: {
        Accept: "application/pdf",
      },
      credentials: "include",
    }
  );

  if (!response.ok) {
    const text = await response.text();
    let message = "Offer letter could not be loaded.";
    try {
      const json = JSON.parse(text);
      if (json?.message) message = json.message;
    } catch {
      if (text) message = text.slice(0, 200);
    }
    throw new Error(message);
  }

  const blob = await response.blob();

  // Only reject if empty; be permissive on type (browser may vary)
  if (!blob || blob.size === 0) {
    throw new Error(
      "Offer letter is not available yet for this candidate. It may not have been generated."
    );
  }

  return blob;
};

/** Senior Manager HR approval. signedImg is optional - if not provided, sign is auto-fetched from profile. */
export const approveCandidateWithSignature = async (
  candidateId: string,
  comment: string,
  signedImg?: File
) => {
  try {
    const formData = new FormData();
    formData.append("comment", comment || "");
    if (signedImg) formData.append("signedImg", signedImg);

    const endpoint = `/onboarding/${candidateId}/senior-manager-hr/approve`;

    const res = await submitFormData({
      endpoint,
      formData,
    });

    return res;
  } catch (error) {
    console.error("Error approving candidate:", error);
    throw error;
  }
};

export const getContractLetterPdf = async (candidateId: string) => {
  try {
    const endpoint = `/onboarding/${candidateId}/gm/get-employee-contract`;

    const res = await fetchData({
      endpoint,
      method: "GET",
      cache: "no-store",
      responseType: "blob",
      headers: { Accept: "application/pdf" },
    });

    if (res && typeof res === "object" && "size" in res && res.size > 0) {
      return res as Blob;
    }
    throw new Error(
      "Contract letter is not available yet for this candidate. It may not have been generated."
    );
  } catch (error) {
    console.error("Error fetching contract letter:", error);
    throw error;
  }
};

/** GM contract approval. signedImg is optional – if not provided, sign is auto-fetched from profile. */
export const approveContractWithSignature = async (
  candidateId: string,
  signedImg: File | undefined,
  comment: string
) => {
  try {
    const formData = new FormData();
    if (signedImg) formData.append("signedImg", signedImg);
    formData.append("comment", comment);

    const endpoint = `/onboarding/${candidateId}/gm/approve`;
    const res = await submitFormData({
      endpoint,
      formData,
    });

    return res;
  } catch (error) {
    console.error("Error approving contract:", error);
    throw error;
  }
};

/** Senior Manager HR: get users by role for HR assignment dropdowns */
export const getExecutiveUsersByRole = async (role: string) => {
  const res = await fetchData({
    endpoint: `/onboarding/executive/get-users-by-role/${role}`,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success?: boolean;
    data: Array<{ id: string; name: string; email?: string }>;
  };
};

/** DIE Request Batches - Senior Manager HR: fetch DIE batches (paginated, filterable) */
export const getDieRequestBatches = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: "all" | "OPEN" | "CLOSED";
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page != null) searchParams.set("page", String(params.page));
  if (params?.limit != null) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.status && params.status !== "all")
    searchParams.set("status", params.status);
  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `/visa/die-request-batch${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** DIE Request Batch - download request letter */
export const downloadDieRequestBatch = async (
  batchId: string,
  pcecRefNo: string
): Promise<Blob> => {
  const blob = await fetchData({
    endpoint: `/visa/die-request-batch/${batchId}/download`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  });
  return blob as Blob;
};

/** DIE Request Batch - approve with Senior Manager signature (base64) or use profile signature */
export const approveDieRequestBatch = async (
  batchId: string,
  signatureBase64?: string | null,
  useProfileSignature?: boolean
) => {
  const params: { signatureBase64?: string; useProfileSignature?: boolean } =
    {};
  if (signatureBase64) params.signatureBase64 = signatureBase64;
  if (useProfileSignature) params.useProfileSignature = true;
  const res = await fetchData({
    endpoint: `/visa/die-request-batch/${batchId}/approve`,
    method: "POST",
    cache: "no-store",
    params,
  });
  return res;
};

/** LE Visa issued candidates with PENDING invitation letter – for Senior Manager approval (paginated, filterable) */
export const getLeVisaIssuedPendingInviteLetter = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  designation?: string;
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.designation?.trim()) searchParams.set("designation", params.designation.trim());

  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `/onboarding/candidate/le-visa-issued-pending-approval${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  const data = (res as { data?: unknown })?.data;
  return data as {
    items: Array<{
      id: string;
      fullName?: string;
      nameWithInitials?: string;
      email?: string;
      employeeId?: string;
      positionAppliedFor?: string;
      designation?: { id: string; title: string } | string;
      documents?: Array<{
        id: string;
        documentType: string;
        fileName: string;
        fileKey?: string;
        isApproved: boolean;
        uploadedAt?: string;
      }>;
      visaImmigration?: Array<{
        id: string;
        relationWithCandidate?: string;
        passportFullName?: string;
        passportNumber?: string;
        passportNationality?: string;
        isLeVisaIssued?: boolean;
        documents?: Array<{
          id: string;
          documentType: string;
          fileName: string;
          fileKey?: string;
          isApproved: boolean;
          uploadedAt?: string;
        }>;
      }>;
      [key: string]: unknown;
    }>;
    totalCount: number;
    page: number;
    limit: number;
    totalPages: number;
  };
};

/** LE Visa issued candidates with APPROVED invitation letter – for Senior Manager (paginated, filterable) */
export const getLeVisaIssuedApprovedInviteLetter = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  designation?: string;
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.designation?.trim()) searchParams.set("designation", params.designation.trim());

  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `/onboarding/candidate/le-visa-issued-approved-invite-letters${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  const data = (res as { data?: unknown })?.data;
  return data as {
    items: Array<{
      id: string;
      fullName?: string;
      nameWithInitials?: string;
      email?: string;
      employeeId?: string;
      positionAppliedFor?: string;
      designation?: { id: string; title: string };
      documents?: Array<{
        id: string;
        documentType: string;
        fileName: string;
        fileKey: string;
        isApproved: boolean;
        uploadedAt: string;
      }>;
      [key: string]: unknown;
    }>;
    totalCount: number;
    page: number;
    limit: number;
    totalPages: number;
  };
};

/** Stream a document by S3 key via the authenticated /file/view endpoint */
export const viewDocumentByKey = async (fileKey: string): Promise<string> => {
  const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(
    `${BASE_URL}/file/view?key=${encodeURIComponent(fileKey)}`,
    {
      method: "GET",
      credentials: "include",
    }
  );

  if (!response.ok) {
    throw new Error("Could not load document");
  }

  const blob = await response.blob();
  if (!blob || blob.size === 0) {
    throw new Error("Document is empty or not available");
  }

  return URL.createObjectURL(blob);
};

/**
 * Download a file via the authenticated /file/download endpoint.
 * Accepts fileName without extension — the backend appends .pdf or .docx
 * based on the actual content type from S3.
 * Returns a Blob ready for triggering a browser download.
 */
export const downloadDocumentByKey = async (
  fileKey: string,
  fileName: string,
): Promise<Blob> => {
  const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(
    `${BASE_URL}/file/download?key=${encodeURIComponent(fileKey)}&fileName=${encodeURIComponent(fileName)}`,
    {
      method: "GET",
      credentials: "include",
    },
  );

  if (!response.ok) {
    throw new Error("Could not download document");
  }

  return response.blob();
};

/** Get presigned URL to view/download invitation letter PDF */
export const getInvitationLetterPdfUrl = async (candidateId: string) => {
  const res = await fetchData({
    endpoint: `/onboarding/candidate/${candidateId}/invitation-letter-url`,
    method: "GET",
    cache: "no-store",
  });
  const data = (res as { data?: { url?: string } })?.data;
  return data?.url ?? "";
};

/** RV Visa issued candidates with PENDING approval – for Senior Manager HR */
export const getRvVisaIssuedPendingApproval = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  designation?: string;
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.designation?.trim()) searchParams.set("designation", params.designation.trim());
  const query = searchParams.toString();

  const res = await fetchData({
    endpoint: `/employee-master-data/rv-visa-issued-pending-approval${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  const data = (res as { data?: unknown })?.data;
  let items: unknown[] = [];
  let totalCount = 0;
  if (Array.isArray(data)) {
    items = data;
    totalCount = data.length;
  } else if (data && typeof data === "object" && "items" in data) {
    const obj = data as { items?: unknown[]; totalCount?: number };
    items = Array.isArray(obj.items) ? obj.items : [];
    totalCount = obj.totalCount ?? items.length;
  }
  return { items, totalCount } as {
    items: Array<{
      id: string;
      fullName?: string;
      nameWithInitials?: string;
      email?: string;
      employeeId?: string;
      employeeNo?: string;
      positionAppliedFor?: string;
      designation?: { id: string; title: string } | string;
      documents?: Array<{
        id: string;
        documentType: string;
        fileName: string;
        fileKey?: string;
        isApproved: boolean;
      }>;
      [key: string]: unknown;
    }>;
    totalCount: number;
  };
};

/** RV Visa issued candidates with APPROVED RV requests – for Senior Manager HR */
export const getRvVisaIssuedApproved = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  designation?: string;
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.designation?.trim()) searchParams.set("designation", params.designation.trim());
  const query = searchParams.toString();

  const res = await fetchData({
    endpoint: `/employee-master-data/rv-visa-issued-approved${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  const data = (res as { data?: unknown })?.data;
  const obj = data as { items?: unknown[]; totalCount?: number; page?: number; limit?: number; totalPages?: number } | undefined;
  const items = Array.isArray(obj?.items) ? obj.items : [];
  return {
    items,
    totalCount: obj?.totalCount ?? 0,
    page: obj?.page ?? 1,
    limit: obj?.limit ?? 10,
    totalPages: obj?.totalPages ?? 1,
  };
};

/** General contract employees – CEO/COO/GM (status: pending | approved) */
export const getGeneralContractCandidates = async (
  status: "pending" | "approved",
  opts?: { page?: number; limit?: number; search?: string },
): Promise<{
  items: GeneralContractItem[];
  totalCount: number;
  page: number;
  limit: number;
  totalPages: number;
}> => {
  const query = new URLSearchParams({ status });
  if (opts?.page) query.set("page", String(opts.page));
  if (opts?.limit) query.set("limit", String(opts.limit));
  if (opts?.search) query.set("search", opts.search);
  const res = await fetchData({
    endpoint: `/visa/general-contract/employees?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  const data = (res as { success?: boolean; data?: unknown })?.data as {
    items?: GeneralContractItem[];
    totalCount?: number;
    page?: number;
    limit?: number;
    totalPages?: number;
  } | null;
  return {
    items: data?.items ?? [],
    totalCount: data?.totalCount ?? 0,
    page: data?.page ?? 1,
    limit: data?.limit ?? 10,
    totalPages: data?.totalPages ?? 1,
  };
};

type GeneralContractItem = Record<string, unknown>;

/** Get presigned URL to view/download general contract PDF */
export const getGeneralContractPdfUrl = async (employeeId: string) => {
  const res = await fetchData({
    endpoint: `/visa/general-contract/${employeeId}/pdf-url`,
    method: "GET",
    cache: "no-store",
  });
  const data = (res as { data?: { url?: string } })?.data;
  return data?.url ?? "";
};

/** Approve general contracts – CEO/COO/GM. signatureFile optional – if not provided, sign is auto-fetched from profile. */
export const approveGeneralContracts = async (
  employeeIds: string[],
  signatureFile?: File
) => {
  const formData = new FormData();
  formData.append("employeeIds", JSON.stringify(employeeIds));
  if (signatureFile) formData.append("signature", signatureFile);

  const res = await submitFormData({
    endpoint: "/visa/general-contract/approve",
    formData,
  });
  return res;
};

/** Approve RV requests – Senior Manager HR. signatureFile optional – if not provided, sign is auto-fetched from profile. */
export const approveRvRequests = async (
  candidateIds: string[],
  signatureFile?: File
) => {
  const formData = new FormData();
  formData.append("candidateIds", JSON.stringify(candidateIds));
  if (signatureFile) formData.append("signature", signatureFile);

  const res = await submitFormData({
    endpoint: "/visa/rv-request/approve",
    formData,
  });
  return res;
};

/** Senior Manager HR / General HR Manager: approve RV requests, 5 per request. */
export const approveRvRequestsInBatches = (
  candidateIds: string[],
  signatureFile: File | undefined,
  onProgress?: (processed: number, total: number) => void,
) =>
  approveInBatches(
    candidateIds,
    (batch) => approveRvRequests(batch, signatureFile),
    onProgress,
    {
      isOk: (res) => res?.status === 200 && res?.data?.success !== false,
      catchMessage: "Failed to approve RV requests",
    },
  );

/** Approve invitation letters – Senior Manager HR. signatureFile optional – if not provided, sign is auto-fetched from profile. */
export const approveInvitationLetters = async (
  candidateIds: string[],
  signatureFile?: File
) => {
  const formData = new FormData();
  formData.append("candidateIds", JSON.stringify(candidateIds));
  if (signatureFile) formData.append("signature", signatureFile);

  const res = await submitFormData({
    endpoint: "/visa/invitation-letters/approve",
    formData,
  });
  return res;
};

/** Dependants (employee visa immigration) with PENDING invitation letter approval – for Senior Manager HR / General HR Manager */
export const getDependantsWithPendingInviteLetter = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());

  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `/visa/dependant-invitation-letters/pending${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  const data = (res as { data?: { items?: unknown[]; totalCount?: number } })?.data;
  return { items: data?.items ?? [], totalCount: data?.totalCount ?? 0 };
};

/** Dependants (employee visa immigration) with APPROVED invitation letters – for Senior Manager HR / General HR Manager */
export const getDependantsWithApprovedInviteLetter = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());

  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `/visa/dependant-invitation-letters/approved${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  const data = (res as { data?: { items?: unknown[]; totalCount?: number } })?.data;
  return { items: data?.items ?? [], totalCount: data?.totalCount ?? 0 };
};

/** Approve dependant invitation letters – Senior Manager HR / General HR Manager. signatureFile optional – if not provided, sign is auto-fetched from profile. */
export const approveDependantInvitationLetters = async (
  visaImmigrationIds: string[],
  signatureFile?: File
) => {
  const formData = new FormData();
  formData.append("visaImmigrationIds", JSON.stringify(visaImmigrationIds));
  if (signatureFile) formData.append("signature", signatureFile);

  const res = await submitFormData({
    endpoint: "/visa/dependant-invitation-letters/approve",
    formData,
  });
  return res;
};

/**
 * Sends `ids` to an invitation-letter approve endpoint in small sequential batches
 * (5 per request), so a large selection doesn't outlive proxy/load-balancer timeouts.
 * Returns how many ids went through; `error` is set if a batch failed, in which case
 * later batches were not sent.
 */
const approveInBatches = async (
  ids: string[],
  send: (batch: string[]) => Promise<any>,
  onProgress?: (processed: number, total: number) => void,
  {
    isOk = (res: any) => res?.status === 200 && res?.data?.success,
    catchMessage = "Failed to approve invitation letters",
    countFailed = () => 0,
    countSkipped = () => 0,
  }: {
    isOk?: (res: any) => boolean;
    catchMessage?: string;
    /** How many items in a successful response were individually not approved. */
    countFailed?: (res: any) => number;
    /** How many items in a successful response were already approved (e.g. retry after a timeout). */
    countSkipped?: (res: any) => number;
  } = {},
  batchSize = 5,
): Promise<{ processed: number; failed: number; skipped: number; error?: string }> => {
  const total = ids.length;
  let failed = 0;
  let skipped = 0;
  onProgress?.(0, total);

  for (let i = 0; i < total; i += batchSize) {
    const batch = ids.slice(i, i + batchSize);
    let res: any;
    try {
      res = await send(batch);
    } catch (err) {
      return {
        processed: i,
        failed,
        skipped,
        error: err instanceof Error ? err.message : catchMessage,
      };
    }
    if (!isOk(res)) {
      return { processed: i, failed, skipped, error: res?.data?.message || "Approval failed" };
    }
    failed += countFailed(res);
    skipped += countSkipped(res);
    onProgress?.(Math.min(i + batchSize, total), total);
  }

  return { processed: total, failed, skipped };
};

/** Senior Manager HR / General HR Manager: approve candidate invitation letters, 5 per request. */
export const approveInvitationLettersInBatches = (
  candidateIds: string[],
  signatureFile: File | undefined,
  onProgress?: (processed: number, total: number) => void,
) =>
  approveInBatches(
    candidateIds,
    (batch) => approveInvitationLetters(batch, signatureFile),
    onProgress,
    {
      // Response data is one row per candidate:
      // { candidateId, status: "approved" | "skipped" | "failed", error? }
      countFailed: (res) =>
        Array.isArray(res?.data?.data)
          ? res.data.data.filter((r: { status?: string }) => r?.status === "failed").length
          : 0,
      countSkipped: (res) =>
        Array.isArray(res?.data?.data)
          ? res.data.data.filter((r: { status?: string }) => r?.status === "skipped").length
          : 0,
    },
  );

/** Senior Manager HR / General HR Manager: approve dependant invitation letters, 5 per request. */
export const approveDependantInvitationLettersInBatches = (
  visaImmigrationIds: string[],
  signatureFile: File | undefined,
  onProgress?: (processed: number, total: number) => void,
) =>
  approveInBatches(
    visaImmigrationIds,
    (batch) => approveDependantInvitationLetters(batch, signatureFile),
    onProgress,
  );

/** Sign Visa Guarantee Letter for a POEA LE batch – Senior Manager HR. signatureFile optional. */
export const signVisaGuaranteeLetter = async (batchId: string, signatureFile?: File) => {
  const formData = new FormData();
  if (signatureFile) formData.append("signature", signatureFile);
  const res = await submitFormData({
    endpoint: `/visa/le-batch/${batchId}/sign-visa-guarantee`,
    formData,
  });
  return res;
};

/** Sign Job Order Letter for a POEA LE batch – Senior Manager HR. signatureFile optional. */
export const signJobOrderLetter = async (batchId: string, signatureFile?: File) => {
  const formData = new FormData();
  if (signatureFile) formData.append("signature", signatureFile);
  const res = await submitFormData({
    endpoint: `/visa/le-batch/${batchId}/sign-job-order`,
    formData,
  });
  return res;
};

// ─── HR Revenue Summary (Senior Manager HR) ────────────────────────────────

export interface HRRevenueSummaryRow {
  category: string;
  type: "Local" | "Expat";
  employeeCount: number;
  feePerEmployee: number;
  totalRevenue: number;
}

export interface HRRevenueSummary {
  rows: HRRevenueSummaryRow[];
  grandTotal: number;
}

export interface GenerateBillingResult {
  billingPeriodId: string;
  billingMonth: string;
  billingPeriodCreated: boolean;
  created: number;
  skipped: number;
  errors: Array<{ employeeId: string; category: string; error: string }>;
  transactions: any[];
}

/** POST /billing/generate — creates/reuses a billing period and runs the billing engine */
export const generateBillingByDateRange = async (
  startDate: string,
  endDate: string
): Promise<GenerateBillingResult> => {
  const res = await fetchData({
    endpoint: "/billing/generate",
    method: "POST",
    cache: "no-store",
    params: { startDate, endDate },
  });
  const typed = res as { success?: boolean; data?: GenerateBillingResult; message?: string };
  if (!typed?.data) throw new Error(typed?.message ?? "Failed to generate billing");
  return typed.data;
};

/** GET /billing/hr-revenue-summary?billingPeriodId=... */
export const getHRRevenueSummary = async (
  billingPeriodId?: string
): Promise<HRRevenueSummary> => {
  const query = billingPeriodId ? `?billingPeriodId=${billingPeriodId}` : "";
  const res = await fetchData({
    endpoint: `/billing/hr-revenue-summary${query}`,
    method: "GET",
    cache: "no-store",
  });
  const typed = res as { success?: boolean; data?: HRRevenueSummary; message?: string };
  if (!typed?.data) throw new Error(typed?.message ?? "Failed to load HR Revenue Summary");
  return typed.data;
};

export interface HRRevenueReportRow {
  divisionCode: string;
  subdivisionCode: string;
  clientName: string;
  subdivisionName: string;
  /** Total basic salary in USD of the people in this row; HR report only */
  salaries: number;
  onboarding: { local: number; expat: number };
  hrm: { local: number; expat: number };
  /** Visa report only (zeros on the HR report) */
  visa: VisaRevenueCounts;
}

export interface VisaRevenueByYear {
  oneYear: number;
  twoYears: number;
  threeYears: number;
}

/** Visa Revenue Report headcounts, dependants included */
export interface VisaRevenueCounts {
  /** First issuance, 1 to 3 year visas */
  residentVisa: VisaRevenueByYear;
  /** Renewals, 1 to 3 year visas */
  rrv: VisaRevenueByYear;
  /** Resident Visa + RRV */
  residentVisaTotal: number;
  /** People charged any visa penalty in the period */
  penalty: number;
  /** Landing endorsements, entry type LE */
  landingEndorsement: number;
  /** Landing endorsements, entry type Entry Visa or POEA */
  entryVisa: number;
}

export interface HRRevenueReport {
  reportMeta: { runDate: string; runTime: string; reportPeriod: string };
  rows: HRRevenueReportRow[];
  totals: {
    salaries: number;
    onboarding: { local: number; expat: number };
    hrm: { local: number; expat: number };
    visa: VisaRevenueCounts;
  };
}

/** Picks a revenue report by billing month (YYYY-MM) or by the period it was filed under */
export type RevenueReportScope = { billingMonth: string } | { billingPeriodId: string };

const revenueReportQuery = (scope?: RevenueReportScope) =>
  scope ? `?${new URLSearchParams(scope).toString()}` : "";

/** GET /billing/hr-revenue-report?billingMonth=YYYY-MM or ?billingPeriodId=... */
export const getHRRevenueReport = async (
  scope?: RevenueReportScope
): Promise<HRRevenueReport> => {
  const res = await fetchData({
    endpoint: `/billing/hr-revenue-report${revenueReportQuery(scope)}`,
    method: "GET",
    cache: "no-store",
  });
  const typed = res as { success?: boolean; data?: HRRevenueReport; message?: string };
  if (!typed?.data) throw new Error(typed?.message ?? "Failed to load HR Revenue Report");
  return typed.data;
};

/** GET /billing/visa-revenue-report?billingMonth=YYYY-MM or ?billingPeriodId=... */
export const getVisaRevenueReport = async (
  scope?: RevenueReportScope
): Promise<HRRevenueReport> => {
  const res = await fetchData({
    endpoint: `/billing/visa-revenue-report${revenueReportQuery(scope)}`,
    method: "GET",
    cache: "no-store",
  });
  const typed = res as { success?: boolean; data?: HRRevenueReport; message?: string };
  if (!typed?.data) throw new Error(typed?.message ?? "Failed to load Visa Revenue Report");
  return typed.data;
};

// ─── HR Revenue Approval ──────────────────────────────────────────────────────

export interface HRRevenueBillingReport {
  id: string;
  billingPeriodId: string;
  billingCategory: string;
  divisionCode: string;
  subdivisionCode: string;
  status: "DRAFT" | "SUBMITTED" | "IN_PROGRESS" | "APPROVED" | "REJECTED";
  currentStepOrder: number | null;
  totalAmount: string;
  employeeCount: number;
  submittedAt: string | null;
  submittedByName: string | null;
  submittedByRole: string | null;
  rejectionReason: string | null;
}

/**
 * POST /billing/reports/submit-hr-revenue
 * Creates (or returns existing) the HR Revenue BillingReport for approval.
 */
export const submitHRRevenueForApproval = async (
  billingMonth: string
): Promise<HRRevenueBillingReport> => {
  const res = await fetchData({
    endpoint: "/billing/reports/submit-hr-revenue",
    method: "POST",
    cache: "no-store",
    params: { billingMonth },
  });
  const typed = res as { success?: boolean; data?: HRRevenueBillingReport; message?: string };
  if (!typed?.data) throw new Error(typed?.message ?? "Failed to submit HR Revenue report for approval");
  return typed.data;
};

/**
 * GET /billing/reports/hr-revenue-status?billingMonth=YYYY-MM or ?billingPeriodId=...
 * Returns the existing HR Revenue BillingReport for a month or period (or the
 * most recent one when neither is given), or null.
 */
export const getHRRevenueBillingReport = async (
  scope?: RevenueReportScope
): Promise<HRRevenueBillingReport | null> => {
  const res = await fetchData({
    endpoint: `/billing/reports/hr-revenue-status${revenueReportQuery(scope)}`,
    method: "GET",
    cache: "no-store",
  });
  const typed = res as { success?: boolean; data?: HRRevenueBillingReport | null; message?: string };
  return typed?.data ?? null;
};

/**
 * POST /billing/reports/submit-visa-revenue
 * Creates (or returns existing) the Visa Revenue BillingReport for approval.
 */
export const submitVisaRevenueForApproval = async (
  billingMonth: string
): Promise<HRRevenueBillingReport> => {
  const res = await fetchData({
    endpoint: "/billing/reports/submit-visa-revenue",
    method: "POST",
    cache: "no-store",
    params: { billingMonth },
  });
  const typed = res as { success?: boolean; data?: HRRevenueBillingReport; message?: string };
  if (!typed?.data) throw new Error(typed?.message ?? "Failed to submit Visa Revenue report for approval");
  return typed.data;
};

/**
 * GET /billing/reports/visa-revenue-status?billingMonth=YYYY-MM or ?billingPeriodId=...
 * Returns the existing Visa Revenue BillingReport for a month or period (or the
 * most recent one when neither is given), or null.
 */
export const getVisaRevenueBillingReport = async (
  scope?: RevenueReportScope
): Promise<HRRevenueBillingReport | null> => {
  const res = await fetchData({
    endpoint: `/billing/reports/visa-revenue-status${revenueReportQuery(scope)}`,
    method: "GET",
    cache: "no-store",
  });
  const typed = res as { success?: boolean; data?: HRRevenueBillingReport | null; message?: string };
  return typed?.data ?? null;
};

/** Senior Manager HR: bulk update subdivisions (HR assignments) */
export interface SubDivisionBulkUpdateItem {
  id: string;
  lobCode?: string;
  hrbpId?: string | null;
  /** Full HRBP list (multiple); the first one is stored as the primary HRBP. */
  hrbpIds?: string[] | null;
  hrbpHeadId?: string | null;
  clientServiceHeadId?: string | null;
  clientServiceTeamId?: string | null;
  /** Full Client Service Team list (multiple members). */
  clientServiceTeamIds?: string[] | null;
  divisionErId?: string | null;
  divisionHeadId?: string | null;
  shiftTime?: string[];
}

export const bulkUpdateSubdivisions = async (payload: {
  subdivisions: SubDivisionBulkUpdateItem[];
}) => {
  const res = await fetchData({
    endpoint: "/onboarding/executive/subdivisions/bulk-update",
    method: "PATCH",
    cache: "no-store",
    params: payload,
  });
  return res as {
    success: boolean;
    message: string;
    data: {
      success: boolean;
      totalUpdated: number;
      updated: unknown[];
      failed: unknown[];
    };
  };
};

/** GET PCEC batches filtered to EMPLOYEE + RENEWAL – for Senior Manager HR review (paginated). */
export const getPcecRenewalBatches = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: "all" | "OPEN" | "APPROVED";
}) => {
  const searchParams = new URLSearchParams();
  searchParams.set("batchType", "EMPLOYEE");
  searchParams.set("purpose", "RENEWAL");
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.status && params.status !== "all")
    searchParams.set("status", params.status);
  const res = await fetchData({
    endpoint: `/visa/pcec-batches?${searchParams.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** Senior Manager HR: bulk approve multiple candidates */
export const bulkApproveCandidates = async (
  candidateIds: string[],
  comment: string,
  signedImg?: File,
) => {
  const formData = new FormData();
  // Append each ID separately so multer parses req.body.candidateIds as an array
  candidateIds.forEach((id) => formData.append("candidateIds", id));
  formData.append("comment", comment || "");
  if (signedImg) formData.append("signedImg", signedImg);
  return submitFormData({ endpoint: "/onboarding/executive/approve", formData });
};

/** General Manager: bulk approve multiple candidates at the GM contract step */
export const bulkGmApproveCandidates = async (
  candidateIds: string[],
  comment: string,
  signedImg?: File,
) => {
  const formData = new FormData();
  candidateIds.forEach((id) => formData.append("candidateIds", id));
  formData.append("comment", comment || "");
  if (signedImg) formData.append("signedImg", signedImg);
  return submitFormData({ endpoint: "/onboarding/executive/gm/bulk-approve", formData });
};

export interface BulkApprovalResult {
  approved: string[];
  skipped: { candidateId: string; reason: string }[];
  failed: { candidateId: string; reason: string }[];
  /** Set when a batch was rejected outright (e.g. missing signature, session expired); later batches were not sent. */
  error?: string;
}

/**
 * Senior Manager HR: bulk approve in small sequential batches.
 *
 * Approving one candidate takes a few seconds (PDF signing, S3, emails), so a single
 * request for a large selection outlives proxy/load-balancer timeouts while the server
 * keeps working. Short batches stay well inside any timeout; the server skips candidates
 * that are already approved, so a retry of the same selection is always safe.
 */
export const bulkApproveCandidatesInBatches = async (
  candidateIds: string[],
  comment: string,
  signedImg: File | undefined,
  onProgress?: (processed: number, total: number) => void,
  batchSize = 5,
  send: typeof bulkApproveCandidates = bulkApproveCandidates,
): Promise<BulkApprovalResult> => {
  const result: BulkApprovalResult = { approved: [], skipped: [], failed: [] };
  const total = candidateIds.length;
  onProgress?.(0, total);

  for (let i = 0; i < total; i += batchSize) {
    const batch = candidateIds.slice(i, i + batchSize);

    let res: Awaited<ReturnType<typeof bulkApproveCandidates>>;
    try {
      res = await send(batch, comment, signedImg);
    } catch {
      return { ...result, error: "Network error — please check the list and try again" };
    }

    const body = res?.data as
      | { message?: string; data?: Partial<BulkApprovalResult> }
      | undefined;

    if (!res || (res.status && res.status >= 400)) {
      return { ...result, error: body?.message ?? res?.statusText ?? "Approval failed" };
    }

    result.approved.push(...(body?.data?.approved ?? []));
    result.skipped.push(...(body?.data?.skipped ?? []));
    result.failed.push(...(body?.data?.failed ?? []));
    onProgress?.(Math.min(i + batchSize, total), total);
  }

  return result;
};

/** Senior Manager HR: bulk request correction, sending candidates back to a chosen earlier workflow role */
export const bulkRequestCorrection = async (
  candidateIds: string[],
  targetRole: string,
  comment: string,
) => {
  return fetchData({
    endpoint: "/onboarding/executive/request-correction",
    method: "POST",
    cache: "no-store",
    params: { candidateIds, targetRole, comment },
  });
};

/** Senior Manager HR: get sidebar stats */
export const getSeniorManagerSidebarStats = async () => {
  const res = await fetchData({
    endpoint: "/onboarding/executive/sidebar-stats",
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: {
      dieOpenBatches: number;
      invitationLetters: number;
      rvPending: number;
      pendingPettyCash: number;
      pendingBehavioralLetters: number;
    };
  };
};

// ─── LE Batches for Executives ──────────────────────────────────────────────

export interface ExecutiveLeBatch {
  id: string;
  batchNo: string;
  batchDate: string | null;
  status: "OPEN" | "CLOSED";
  purpose: string;
  batchType: string;
  createdAt: string | null;
  hasVisaProcessContracts: boolean;
  isVisaProcessContractSigned: boolean;
  hasRecommendationLetters: boolean;
  division: { id: string; companyName: string; productCode: string } | null;
  _count: { items: number };
}

export const signLeBatchVisaProcessContract = async (batchId: string, signatureFile?: File | null) => {
  const formData = new FormData();
  if (signatureFile) formData.append("signature", signatureFile);
  const res = await submitFormData({
    endpoint: `/visa/le-batch/${batchId}/sign-visa-process-contract`,
    formData,
  });
  return res.data as { success: boolean; data?: { signed: number }; message?: string };
};

export const getExecutiveLeBatches = async (params?: {
  page?: number;
  limit?: number;
  status?: "OPEN" | "CLOSED" | "all";
  search?: string;
}) => {
  const query = new URLSearchParams();
  query.set("purpose", "LE_REAPPLY");
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.status && params.status !== "all") query.set("status", params.status);
  if (params?.search?.trim()) query.set("search", params.search.trim());

  const res = await fetchData({
    endpoint: `/visa/le-work-order-batches?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: ExecutiveLeBatch[];
    pagination: { page: number; limit: number; totalCount: number; totalPages: number };
  };
};

export type ExecutivePeriodCounts = {
  received: number;
  pending: number;
  approved: number;
  reverted: number;
};

/** Executive dashboard stats: counts for a date, per month of a year, per year. */
export type ExecutivePeriodStats = {
  day: ExecutivePeriodCounts & { date: string };
  year: string;
  months: Array<ExecutivePeriodCounts & { month: string }>;
  years: Array<ExecutivePeriodCounts & { year: string }>;
  lastUpdated: string;
};

/** GET executive date-based stats. date = YYYY-MM-DD, year = YYYY; both default to today on the server. */
export const getExecutivePeriodStats = async (params: {
  date?: string;
  year?: string;
}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  const qs = query.toString();
  const res = await fetchData({
    endpoint: `/onboarding/executive/dashboard-stats${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: ExecutivePeriodStats };
};
