import { fetchData, submitFormData } from "..";

/**
 * HRIS Module API
 * Base path: /hris
 * Used by HR Ops, HR Manager, Division Head
 */

/** Division head / HR approval dashboard response */
export type HrisApprovalDashboard = {
  reviews: unknown[];
  pips: unknown[];
  confirmations: unknown[];
  subordinates?: unknown[];
  counts: {
    subordinateCount?: number;
    reviewCount: number;
    pipCount: number;
    confirmationCount: number;
  };
  recentActivity?: Array<{
    id: string;
    type: "REVIEW" | "PIP" | "CONFIRMATION";
    title: string;
    action: string;
    employeeName: string;
    date: string;
  }>;
};

// Types for Confirmed Employees
export type ConfirmedEmployeeDesignation = {
  title: string;
  level: string;
};

export type ConfirmedEmployeeDepartment = {
  name: string;
};

export type EmployeeConfirmation = {
  id: string;
  isSalaryIncrement: boolean;
  isPromotion: boolean;
  recommendedDesignationId?: string | null;
  recommendedDesignation?: {
    title: string;
    level: string;
  } | null;
  effectiveDate?: string | null;
  salaryIncrementAmount?: number | null;
  review?: {
    evaluationData: any;
    isSalaryAdjustmentRecommended: boolean;
    isPromotionRecommended: boolean;
    salaryIncrementAmount?: number | null;
    type: string;
  } | null;
  changeLogs?: { id: string, documentFileKey?: string | null, signedDocumentFileKey?: string | null }[];
};

export type ConfirmedEmployee = {
  id: string;
  employeeId: string;
  employeeNo?: string | null;
  fullName: string;

  email: string;
  basicSalary: string;
  currencyType: string;
  grade: string;
  employmentStatus: string;
  designation: ConfirmedEmployeeDesignation;
  department: ConfirmedEmployeeDepartment;
  employeeConfirmations: EmployeeConfirmation[];
};

export type ConfirmedEmployeesResponse = {
  success: boolean;
  message: string;
  data: {
    items: ConfirmedEmployee[];
    totalCount: number;
  };
};

// Types for Apply Changes
export type ApplyChangesPayload = {
  salaryIncrementAmount: number;
  newLevel: string;
  documentType: string;
  effectiveDate?: string; // ISO date string
};

export type ApplyChangesResponse = {
  success: boolean;
  message: string;
  data: ConfirmedEmployee;
};

/** GET confirmed employees */
export const getConfirmedEmployees = async (params: {
  page?: number;
  limit?: number;
  search?: string;
  division?: string;
  level?: string;
  type?: string;
}): Promise<ConfirmedEmployeesResponse> => {
  const sp = new URLSearchParams();
  if (params.page) sp.set("page", String(params.page));
  if (params.limit) sp.set("limit", String(params.limit));
  if (params.search) sp.set("search", params.search);
  if (params.division && params.division !== "all")
    sp.set("division", params.division);
  if (params.level && params.level !== "all") sp.set("level", params.level);
  if (params.type && params.type !== "all") sp.set("type", params.type);

  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/confirmations/confirmed${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as ConfirmedEmployeesResponse;
};

/** GET Service Letter PDF blob (Restricted to LWD) */
export const getServiceLetterPdf = async (discontinuationId: string): Promise<Blob> => {
  const blob = await fetchData({
    endpoint: `/hris/discontinuations/${discontinuationId}/service-letter`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
    headers: { Accept: "application/pdf" },
  });
  return blob as Blob;
};

/** POST apply changes to confirmed employee */
export const applyConfirmationChanges = async (
  confirmationId: string,
  payload: ApplyChangesPayload,
): Promise<ApplyChangesResponse> => {
  const res = await fetchData({
    endpoint: `/hris/confirmations/${confirmationId}/apply-changes`,
    method: "POST",
    params: payload,
    cache: "no-store",
  });
  return res as ApplyChangesResponse;
};

/** Change log entry for salary/promotion tracking */
export type ConfirmationChangeLogEntry = {
  id: string;
  confirmationId: string;
  employeeId: string;
  previousSalary: string;
  newSalary: string;
  salaryIncrementAmount: number | null;
  previousLevel: string | null;
  previousDesignationTitle: string | null;
  newLevel: string | null;
  newDesignationTitle: string | null;
  appliedAt: string;
  documentFileKey?: string | null;
  documentType?: string | null;
  approvedBySeniorManagerId?: string | null;
  approvedBySeniorManagerAt?: string | null;
  signedDocumentFileKey?: string | null;
  employee?: {
    id: string;
    employeeId: string | null;
    employeeNo: string | null;
    fullName: string;
    email: string;
    currencyType: string;
    isExpat?: boolean;
  };
  confirmation?: {
    review: {
      type: string;
    };
  };
};

/** GET confirmation change log (salary & promotion history) */
export const getConfirmationChangeLog = async (params: {
  page?: number;
  limit?: number;
  search?: string;
}) => {
  const sp = new URLSearchParams();
  if (params.page) sp.set("page", String(params.page));
  if (params.limit) sp.set("limit", String(params.limit));
  if (params.search) sp.set("search", params.search);

  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/confirmations/change-log${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: {
      items: ConfirmationChangeLogEntry[];
      totalCount: number;
    };
  };
};

/** GET presigned URL for salary increment confirmation document (GM/executive view). */
export const getSalaryIncrementDocumentUrl = async (
  changeLogId: string,
): Promise<{ url: string | null }> => {
  const res = await fetchData({
    endpoint: `/hris/confirmations/change-log/${changeLogId}/document-url`,
    method: "GET",
    cache: "no-store",
  });
  const data = (res as { success?: boolean; data?: { url?: string | null } })
    ?.data;
  return { url: data?.url ?? null };
};

/** GET salary increment confirmation document as PDF blob (for modal inline view). 
 * Now uses the standardized /file/view API.
 */
export const getSalaryIncrementDocumentPdf = async (
  fileKey: string,
): Promise<Blob> => {
  const blob = await fetchData({
    endpoint: `/file/view?key=${encodeURIComponent(fileKey)}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
    headers: { Accept: "application/pdf" },
  });
  return blob as Blob;
};

/** Senior Manager HR: approve salary increment letter (Ok To Proceed). Signature from profile or optional file. */
export const approveSalaryIncrementLetter = async (
  changeLogId: string,
  signatureFile?: File,
): Promise<{
  success: boolean;
  data?: { success: boolean; signedDocumentFileKey?: string };
}> => {
  const formData = new FormData();
  if (signatureFile) formData.append("signature", signatureFile);

  const res = await submitFormData({
    endpoint: `/hris/confirmations/change-log/${changeLogId}/approve`,
    formData,
  });

  return {
    success: res.status === 200 || res.status === 201,
    data: res.data as { success: boolean; signedDocumentFileKey?: string },
  };
};

/** GET all departments with designations (from onboarding division controller) */
export const getDepartments = async () => {
  const res = await fetchData({
    endpoint: "/onboarding/division/get-department",
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: Array<{
      id: string;
      name: string;
      designations: Array<{
        id: string;
        title: string;
        level: string;
        departmentId: string;
      }>;
    }>;
  };
};


/** GET HRIS approval dashboard (pending reviews, PIPs, confirmations) */
export const getHrisApprovalDashboard = async () => {
  const res = await fetchData({
    endpoint: "/hris/division-head-approvals/dashboard",
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: HrisApprovalDashboard };
};

/** GET HRIS sidebar stats — counts only, lightweight (no full records) */
export const getHrisSidebarStats = async () => {
  const res = await fetchData({
    endpoint: "/hris/division-head-approvals/sidebar-stats",
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: {
      pendingReviews: number;
      pendingPips: number;
      pendingConfirmations: number;
      pendingOffers: number;
      pendingLocalContractRenewals: number;
      pendingAdhocReviews: number;
      pendingBehavioralIssues: number;
    };
  };
};

/** Pagination meta from reviews API */
export type ReviewsPagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

/** GET pending performance reviews (with pagination, search, filters) */
/** Dashboard stat card + day: only the requests behind that number. */
type HrisStatsCardParams = {
  statsCard?: string;
  statsDate?: string;
  statsDivisionCode?: string;
  statsSubdivisionCode?: string;
};

const setStatsCardParams = (sp: URLSearchParams, params?: HrisStatsCardParams) => {
  if (!params?.statsCard || !params.statsDate) return;
  sp.set("statsCard", params.statsCard);
  sp.set("statsDate", params.statsDate);
  if (params.statsDivisionCode) sp.set("statsDivisionCode", params.statsDivisionCode);
  if (params.statsSubdivisionCode)
    sp.set("statsSubdivisionCode", params.statsSubdivisionCode);
};

export const getHrisPendingReviews = async (params?: HrisStatsCardParams & {
  page?: number;
  limit?: number;
  search?: string;
  rating?: number;
  reviewPeriod?: string;
}) => {
  const sp = new URLSearchParams();
  setStatsCardParams(sp, params);
  if (params?.page != null) sp.set("page", String(params.page));
  if (params?.limit != null) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  if (params?.rating != null) sp.set("rating", String(params.rating));
  if (params?.reviewPeriod) sp.set("reviewPeriod", params.reviewPeriod);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/division-head-approvals/reviews${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: unknown[];
    pagination?: ReviewsPagination;
  };
};

/** GET approved performance reviews (with pagination, search, filters) */
export const getHrisApprovedReviews = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  rating?: number;
  reviewPeriod?: string;
}) => {
  const sp = new URLSearchParams();
  if (params?.page != null) sp.set("page", String(params.page));
  if (params?.limit != null) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  if (params?.rating != null) sp.set("rating", String(params.rating));
  if (params?.reviewPeriod) sp.set("reviewPeriod", params.reviewPeriod);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/performances/approved${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: unknown[];
    pagination?: ReviewsPagination;
  };
};

/** GET pending PIPs */
export const getHrisPendingPips = async (params?: HrisStatsCardParams & {
  page?: number;
  limit?: number;
  search?: string;
}) => {
  const sp = new URLSearchParams();
  setStatsCardParams(sp, params);
  if (params?.page != null) sp.set("page", String(params.page));
  if (params?.limit != null) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/division-head-approvals/pips${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: unknown[];
    pagination?: ReviewsPagination;
  };
};

/** GET approved PIPs (usually for GM/Head view) */
export const getHrisApprovedPips = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}) => {
  const sp = new URLSearchParams();
  if (params?.page != null) sp.set("page", String(params.page));
  if (params?.limit != null) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/pips/approved${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: unknown[];
    pagination?: ReviewsPagination;
  };
};


/** GET pending confirmations */
export const getHrisPendingConfirmations = async (params?: HrisStatsCardParams & {
  page?: number;
  limit?: number;
  search?: string;
}) => {
  const sp = new URLSearchParams();
  setStatsCardParams(sp, params);
  if (params?.page != null) sp.set("page", String(params.page));
  if (params?.limit != null) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/division-head-approvals/confirmations${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: unknown[];
    pagination?: ReviewsPagination;
  };
};

/** GET approved confirmations */
export const getHrisApprovedConfirmations = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}) => {
  const sp = new URLSearchParams();
  if (params?.page != null) sp.set("page", String(params.page));
  if (params?.limit != null) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/confirmations/approved${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: unknown[];
    pagination?: ReviewsPagination;
  };
};

/** GET user notifications */
export const getHrisNotifications = async () => {
  const res = await fetchData({
    endpoint: "/hris/notifications",
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/* -------------------------------------------------------------------------- */
/*                    SUPERVISOR APIs (for Employee as Supervisor)             */
/* Base path: /hris/supervisor                                                 */
/* -------------------------------------------------------------------------- */

/** Pagination response for subordinates */
export type SubordinatesPagination = {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

/** Subordinate employee with designation and department */
export type SubordinateEmployee = {
  id: string;
  fullName: string;
  employeeId: string | null;
  employeeNo: string | null;
  email: string;
  designationId?: string;
  departmentId?: string;
  designation?: { id: string; title: string };
  department?: { id: string; name: string };
  /**
   * Additional HRIS fields used in supervisor evaluation modal
   * (pulled from Employee.commencementDate / probationPeriod where available)
   */
  commencementDate?: string | null;
  probationPeriod?: number | null;
  contractEndDate?: string | null;
  isExpat?: boolean;
  employeeReviews?: { id: string; status: string; createdAt: string }[];
  adhocReviews?: { id: string; status: string; createdAt: string; isFinished?: boolean }[];
  isReviewBlocked?: boolean;
  exitReason?: "RESIGNED" | "TERMINATED" | null;
  activeCarder?: boolean;
};

/** GET my subordinates (with optional search & pagination) */
export const getMySubordinates = async (params?: {
  search?: string;
  page?: number;
  limit?: number;
}) => {
  const sp = new URLSearchParams();
  if (params?.search) sp.set("search", params.search);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.limit) sp.set("limit", String(params.limit));
  const qs = sp.toString();
  const endpoint = `/hris/supervisor/my-subordinates${qs ? `?${qs}` : ""}`;
  const res = await fetchData({
    endpoint,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: SubordinateEmployee[];
    pagination?: SubordinatesPagination;
  };
};

/** GET specific subordinate details */
export const getSubordinateById = async (employeeId: string) => {
  const res = await fetchData({
    endpoint: `/hris/supervisor/subordinates/${employeeId}`,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: SubordinateEmployee | null;
    message?: string;
  };
};

/** GET my reviews (as supervisor) */
export const getMyReviews = async () => {
  const res = await fetchData({
    endpoint: "/hris/supervisor/my-reviews",
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** GET my PIPs (as supervisor) */
export const getMyPips = async () => {
  const res = await fetchData({
    endpoint: "/hris/supervisor/my-pips",
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** GET my confirmations (as supervisor) */
export const getMyConfirmations = async () => {
  const res = await fetchData({
    endpoint: "/hris/supervisor/my-confirmations",
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** GET supervisor dashboard summary */
export const getSupervisorDashboard = async () => {
  const res = await fetchData({
    endpoint: "/hris/supervisor/dashboard",
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/* -------------------------------------------------------------------------- */
/*                    PERFORMANCE REVIEW (Employee / Division Head)            */
/* Base path: /hris/performances                                              */
/* -------------------------------------------------------------------------- */

export type PerformanceEvaluationCriteria = {
  attendance: number;
  punctuality: number;
  knowledgeOfWork: number;
  acceptingResponsibilities: number;
  teamwork: number;
  willingnessToImprove: number;
  adherenceToRules: number;
  contributionToCompanyProgress: number;
};

export type PerformanceEvaluationOutcome = {
  promotionRecommended: boolean;
  salaryAdjustmentRecommended: boolean;
  salaryIncrementAmount?: number; // 🔥 NEW
  probationStatus: "CONFIRMED" | "EXTENDED" | "NOT_CONFIRMED" | null;
  contractAction?: "RENEW" | "DISCONTINUE" | "TERMINATE" | null;
  contractPeriod?: number; // Renewal period in years
  recommendedDesignationId?: string;
  effectiveDate?: string;
};


export type PerformanceEvaluationMeta = {
  evaluationDate: string; // ISO date (YYYY-MM-DD)
  periodLabel: string; // e.g. "Two Weeks", "One Month", etc.
  periodOtherText?: string;
  feedback?: string;
  evaluatorName?: string;
  evaluatorDesignation?: string;
};

export type CreatePerformanceReviewPayload = {
  employeeId: string;
  rating: number;
  reviewPeriod: string;
  type?: "PROBATION" | "CONTRACT_RENEWAL" | "ANNUAL_PERFORMANCE";
  remarks?: string;
  /**
   * Full evaluation payload, aligned with Employee Performance Evaluation form.
   * Persisted on the backend via the `remarks` field for now.
   */
  evaluation: {
    criteria: PerformanceEvaluationCriteria;
    outcome: PerformanceEvaluationOutcome;
    meta: PerformanceEvaluationMeta;
  };
};

/** POST create performance review (Employee as supervisor) */
export const createPerformanceReview = async (
  payload: CreatePerformanceReviewPayload,
) => {
  const res = await fetchData({
    endpoint: "/hris/performances",
    method: "POST",
    params: payload,
    cache: "no-store",
  });
  return res;
};

/** GET my performance reviews (Employee - reviews I created) */
export const getPerformanceMyReviews = async () => {
  const res = await fetchData({
    endpoint: "/hris/performances/my-reviews",
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** POST create PIP from review (Employee as supervisor) */
export const createPipFromReview = async (
  reviewId: string,
  payload: {
    reason?: string;
    durationDays: number;
    performanceGaps?: string;
    objectives?: string;
    goals?: string;
    successCriteria?: string;
    supportingResources?: string;
  },
) => {
  const res = await fetchData({
    endpoint: `/hris/pips/${reviewId}`,
    method: "POST",
    params: payload,
    cache: "no-store",
  });
  return res;
};

/** PATCH review and close PIP (Employee as supervisor) */
export const reviewPip = async (
  pipId: string,
  payload: {
    improved: boolean;
    notes?: string;
    rating?: number;
    remarks?: string;
    reviewPeriod?: string;
  },
) => {
  const res = await fetchData({
    endpoint: `/hris/pips/${pipId}/review`,
    method: "PATCH",
    params: payload,
    cache: "no-store",
  });
  return res;
};

/** PATCH extend PIP (Employee as supervisor) */
export const extendPip = async (
  pipId: string,
  payload: { extendDays: number },
) => {
  const res = await fetchData({
    endpoint: `/hris/pips/${pipId}/extend`,
    method: "PATCH",
    params: payload,
    cache: "no-store",
  });
  return res;
};

/** PATCH division approve PIP outcome */
export const divisionApprovePip = async (pipId: string, comment?: string) => {
  const res = await fetchData({
    endpoint: `/hris/pips/${pipId}/division-approve`,
    method: "PATCH",
    params: { comment: comment ?? "" },
    cache: "no-store",
  });
  return res;
};

/** PATCH update PIP progress (Supervisor) */
export const updatePipProgress = async (
  pipId: string,
  payload: { note: string },
) => {
  const res = await fetchData({
    endpoint: `/hris/pips/${pipId}/progress`,
    method: "PATCH",
    params: payload,
    cache: "no-store",
  });
  return res;
};

/** PATCH add mid-point review feedback (Supervisor) */
export const addMidPointReview = async (
  pipId: string,
  payload: { notes: string },
) => {
  const res = await fetchData({
    endpoint: `/hris/pips/${pipId}/mid-point-review`,
    method: "PATCH",
    params: payload,
    cache: "no-store",
  });
  return res;
};

/** GET single PIP by ID */
export const getPipById = async (pipId: string) => {
  const res = await fetchData({
    endpoint: `/hris/pips/${pipId}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any };
};

/** POST push review to confirmation (Employee as supervisor) */
export const pushReviewToConfirmation = async (
  reviewId: string,
  payload?: {
    comment?: string;
    salaryIncrement?: boolean;
    promotion?: boolean;
    autoApprove?: boolean;
  },
) => {
  const res = await fetchData({
    endpoint: `/hris/confirmations/${reviewId}`,
    method: "POST",
    params: payload ?? {},
    cache: "no-store",
  });
  return res;
};

/** PATCH division approve performance review */
export const divisionApproveReview = async (
  reviewId: string,
  comment?: string,
) => {
  const res = await fetchData({
    endpoint: `/hris/performances/${reviewId}/division-approve`,
    method: "PATCH",
    params: { comment: comment ?? "" },
    cache: "no-store",
  });
  return res;
};

/** PATCH division head request correction for performance review */
export const requestPerformanceCorrection = async (
  reviewId: string,
  comment?: string,
) => {
  const res = await fetchData({
    endpoint: `/hris/performances/${reviewId}/request-correction`,
    method: "PATCH",
    params: { comment: comment ?? "" },
    cache: "no-store",
  });
  return res;
};

/** GET single performance review by ID */
export const getPerformanceReviewById = async (reviewId: string) => {
  const res = await fetchData({
    endpoint: `/hris/performances/${reviewId}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any };
};

/* -------------------------------------------------------------------------- */
/*                    ADHOC PERFORMANCE REVIEW APIs                           */
/* -------------------------------------------------------------------------- */

/** POST create an Adhoc Performance Review for a subordinate (Supervisor) */
export const createAdhocReview = async (payload: {
  employeeId: string;
  rating: number;
  reviewPeriod: string;
  remarks?: string;
  isPromotionRecommended: boolean;
  isSalaryAdjustmentRecommended: boolean;
  salaryIncrementAmount?: number;
  recommendedDesignationId?: string;
  effectiveDate?: string;
  evaluation?: any;
}) => {
  const res = await fetchData({
    endpoint: "/hris/adhoc-reviews",
    method: "POST",
    params: payload,
    cache: "no-store",
  });
  return res;
};

/** GET adhoc reviews I created as supervisor, filtered by status group and paginated server-side */
export const getMyAdhocReviews = async (params?: {
  status?: "IN_PROGRESS" | "APPROVED" | "CANCELLED" | "ALL";
  page?: number;
  limit?: number;
  search?: string;
}) => {
  const sp = new URLSearchParams();
  if (params?.status) sp.set("status", params.status);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.limit) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/adhoc-reviews/my-reviews${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: any[];
    pagination?: { total: number; page: number; limit: number; totalPages: number };
  };
};

/** GET pending adhoc reviews for Division Head approval */
export const getPendingAdhocReviews = async () => {
  const res = await fetchData({
    endpoint: "/hris/adhoc-reviews/pending-approvals",
    method: "GET",
    cache: "no-store",
  });
  return (res as any)?.data ?? [];
};

/** GET approved adhoc reviews for Division Head */
export const getApprovedAdhocReviews = async () => {
  const res = await fetchData({
    endpoint: "/hris/adhoc-reviews/approved-approvals",
    method: "GET",
    cache: "no-store",
  });
  return (res as any)?.data ?? [];
};

/** PATCH Division Head approve adhoc review (first or final) */
export const divisionApproveAdhocReview = async (
  reviewId: string,
  comment?: string,
) => {
  const res = await fetchData({
    endpoint: `/hris/adhoc-reviews/${reviewId}/approve`,
    method: "PATCH",
    params: { comment: comment ?? "" },
    cache: "no-store",
  });
  return res;
};

/** PATCH Employee final sign-off on adhoc review after correction */
export const adhocEmployeeFinalSignOff = async (
  reviewId: string,
  comment?: string,
) => {
  const res = await fetchData({
    endpoint: `/hris/adhoc-reviews/${reviewId}/final-sign-off`,
    method: "PATCH",
    params: { comment: comment ?? "" },
    cache: "no-store",
  });
  return res;
};

/** POST employee initial acknowledge adhoc review */
export const acknowledgeAdhocReview = async (
  reviewId: string,
  comment: string,
  isOneOnOneDiscussion?: boolean,
) => {
  const res = await fetchData({
    endpoint: `/hris/adhoc-reviews/${reviewId}/acknowledge`,
    method: "POST",
    params: { comment, isOneOnOneDiscussion: isOneOnOneDiscussion ?? false },
    cache: "no-store",
  });
  return res;
};

/** GET adhoc reviews pending for current employee */
export const getEmployeePendingAdhocReviews = async () => {
  const res = await fetchData({
    endpoint: "/hris/adhoc-reviews/pending-for-me",
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any[] };
};

/** PATCH Division Head request correction for adhoc review */
export const requestAdhocCorrection = async (
  reviewId: string,
  correctionDetails: string,
) => {
  const res = await fetchData({
    endpoint: `/hris/adhoc-reviews/${reviewId}/request-correction`,
    method: "PATCH",
    params: { correctionDetails },
    cache: "no-store",
  });
  return res;
};

/** POST request to cancel/withdraw an adhoc review (Supervisor/Employee requests it; Division Head/HR Ops/HR Manager can act on behalf) */
export const requestAdhocCancelWithdraw = async (
  reviewId: string,
  reason: string,
  type: "CANCEL" | "WITHDRAW" = "CANCEL",
) => {
  const res = await fetchData({
    endpoint: `/hris/adhoc-reviews/${reviewId}/cancel-or-withdraw`,
    method: "POST",
    params: { reason, type },
    cache: "no-store",
  });
  return res;
};

/** GET adhoc review cancel/withdraw requests for Division Head — pending + decided, paginated */
export const getAdhocCancelWithdrawals = async (params?: { page?: number; limit?: number; search?: string }) => {
  const sp = new URLSearchParams();
  if (params?.page != null) sp.set("page", String(params.page));
  if (params?.limit != null) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/adhoc-reviews/cancel-withdrawals${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: any[];
    pagination?: ReviewsPagination;
    pendingCount?: number;
  };
};

/** PATCH Division Head approves a pending cancel/withdraw request */
export const approveAdhocCancelWithdraw = async (
  reviewId: string,
  comment?: string,
) => {
  const res = await fetchData({
    endpoint: `/hris/adhoc-reviews/${reviewId}/cancel-withdraw/approve`,
    method: "PATCH",
    params: { comment: comment ?? "" },
    cache: "no-store",
  });
  return res;
};

/** PATCH Division Head rejects a pending cancel/withdraw request */
export const rejectAdhocCancelWithdraw = async (
  reviewId: string,
  comment?: string,
) => {
  const res = await fetchData({
    endpoint: `/hris/adhoc-reviews/${reviewId}/cancel-withdraw/reject`,
    method: "PATCH",
    params: { comment: comment ?? "" },
    cache: "no-store",
  });
  return res;
};

/** PATCH supervisor resubmit adhoc review */
export const resubmitAdhocReview = async (
  reviewId: string,
  payload: any,
) => {
  const res = await fetchData({
    endpoint: `/hris/adhoc-reviews/${reviewId}/resubmit`,
    method: "PATCH",
    params: payload,
    cache: "no-store",
  });
  return res;
};


/** PATCH supervisor resubmit performance review */
export const resubmitPerformanceReview = async (
  reviewId: string,
  payload: { 
    rating: number; 
    remarks?: string; 
    reviewPeriod?: string; 
    type?: string; 
    evaluation?: any 
  },
) => {
  const res = await fetchData({
    endpoint: `/hris/performances/${reviewId}/resubmit`,
    method: "PATCH",
    params: payload,
    cache: "no-store",
  });
  return res;
};

/** POST request to cancel/withdraw a performance review (Supervisor/Employee requests it; Division Head/HR Ops/HR Manager can act on behalf) */
export const requestPerformanceReviewCancelWithdraw = async (
  reviewId: string,
  reason: string,
  type: "CANCEL" | "WITHDRAW" = "CANCEL",
) => {
  const res = await fetchData({
    endpoint: `/hris/performances/${reviewId}/cancel-or-withdraw`,
    method: "POST",
    params: { reason, type },
    cache: "no-store",
  });
  return res;
};

/** GET performance review cancel/withdraw requests for Division Head — pending + decided, paginated */
export const getPerformanceReviewCancelWithdrawals = async (params?: { page?: number; limit?: number; search?: string }) => {
  const sp = new URLSearchParams();
  if (params?.page != null) sp.set("page", String(params.page));
  if (params?.limit != null) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/performances/cancel-withdrawals${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: any[];
    pagination?: ReviewsPagination;
    pendingCount?: number;
  };
};

/** PATCH Division Head approves a pending performance review cancel/withdraw request */
export const approvePerformanceReviewCancelWithdraw = async (
  reviewId: string,
  comment?: string,
) => {
  const res = await fetchData({
    endpoint: `/hris/performances/${reviewId}/cancel-withdraw/approve`,
    method: "PATCH",
    params: { comment: comment ?? "" },
    cache: "no-store",
  });
  return res;
};

/** PATCH Division Head rejects a pending performance review cancel/withdraw request */
export const rejectPerformanceReviewCancelWithdraw = async (
  reviewId: string,
  comment?: string,
) => {
  const res = await fetchData({
    endpoint: `/hris/performances/${reviewId}/cancel-withdraw/reject`,
    method: "PATCH",
    params: { comment: comment ?? "" },
    cache: "no-store",
  });
  return res;
};

/** POST employee acknowledge performance review */
export const acknowledgePerformanceReview = async (
  reviewId: string,
  comment: string,
  isOneOnOneDiscussion?: boolean,
) => {
  const res = await fetchData({
    endpoint: `/hris/performances/${reviewId}/acknowledge`,
    method: "POST",
    params: { comment, isOneOnOneDiscussion: isOneOnOneDiscussion ?? false },
    cache: "no-store",
  });
  return res;
};




/** PATCH division approve confirmation */
export const divisionApproveConfirmation = async (
  confirmationId: string,
  divisionComment?: string,
) => {
  const res = await fetchData({
    endpoint: `/hris/confirmations/${confirmationId}/division-approve`,
    method: "PATCH",
    params: { divisionComment: divisionComment ?? "" },
    cache: "no-store",
  });
  return res;
};

/** PATCH division head final approval for performance review */
export const divisionFinalApprovePerformanceReview = async (
  reviewId: string,
  comment?: string,
) => {
  const res = await fetchData({
    endpoint: `/hris/performances/${reviewId}/division-final-approve`,
    method: "PATCH",
    params: { comment: comment ?? "" },
    cache: "no-store",
  });
  return res as { success: boolean; message: string; data: any };
};

export const requestConfirmationCorrections = async (
  confirmationId: string,
  divisionComment?: string,
) => {
  const res = await fetchData({
    endpoint: `/hris/confirmations/${confirmationId}/request-corrections`,
    method: "PATCH",
    params: { divisionComment: divisionComment ?? "" },
    cache: "no-store",
  });
  return res;
};

export const resubmitConfirmation = async (confirmationId: string) => {
  const res = await fetchData({
    endpoint: `/hris/confirmations/${confirmationId}/resubmit`,
    method: "PATCH",
    params: {},
    cache: "no-store",
  });
  return res;
};

/* -------------------------------------------------------------------------- */
/*                    EMPLOYEE ACKNOWLEDGEMENTS (My Performance)               */
/* -------------------------------------------------------------------------- */

/** GET employee's pending performance reviews for acknowledgement */
export const getEmployeePendingReviews = async () => {
  const res = await fetchData({
    endpoint: "/hris/performances/employee/pending-acknowledgements",
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any[] };
};

/** GET employee's performance history (acknowledged reviews, PIPs, etc.) */
export const getEmployeePerformanceHistory = async () => {
  const res = await fetchData({
    endpoint: "/hris/performances/employee/history",
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: {
      reviews: any[];
      confirmations: any[];
      pips: any[];
      adhocReviews: any[];
    };
  };
};

/** GET employee's pending confirmations for acknowledgement */
export const getEmployeePendingConfirmations = async () => {
  const res = await fetchData({
    endpoint: "/hris/confirmations/employee/pending-acknowledgements",
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any[] };
};

/** POST employee acknowledge their confirmation review */
export const employeeAcknowledgeConfirmation = async (
  confirmationId: string,
  comment: string,
  isOneOnOneDiscussion?: boolean,
) => {
  const res = await fetchData({
    endpoint: `/hris/confirmations/${confirmationId}/acknowledge`,
    method: "POST",
    params: { comment, isOneOnOneDiscussion: isOneOnOneDiscussion ?? false },
    cache: "no-store",
  });
  return res;
};

/** GET employee's pending PIPs for acknowledgement */
export const getEmployeePendingPips = async () => {
  const res = await fetchData({
    endpoint: "/hris/pips/employee/pending-pip-acknowledge",
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any[] };
};

/** POST employee acknowledge their PIP */
export const employeeAcknowledgePip = async (
  pipId: string,
  comment: string,
) => {
  const res = await fetchData({
    endpoint: `/hris/pips/${pipId}/employee-acknowledge`,
    method: "POST",
    params: { comment },
    cache: "no-store",
  });
  return res;
};

/** GET employee performance sidebar stats (pending confirmations & PIPs) */
export const getEmployeePerformanceSidebarStats = async () => {
  const res = await fetchData({
    endpoint: "/hris/performances/sidebar-stats",
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: {
      pendingConfirmations: number;
      pendingPips: number;
      totalPending: number;
    };
  };
};

/* -------------------------------------------------------------------------- */
/*                    CONTRACT ALLOWANCE LETTERS (HR Ops)                      */
/* -------------------------------------------------------------------------- */

export type ContractAllowanceLetter = {
  id: string;
  reviewId: string;
  employeeId: string;
  allowanceType: string;
  allowanceAmount: number;
  effectiveDate: string;
  documentFileKey: string | null;
  signedDocumentFileKey: string | null;
  isApprovedByGm: boolean;
  approvedByGmAt: string | null;
  createdAt: string;
};

/** GET – all approved contract renewal reviews (HR Ops dashboard) */
export const getContractRenewalAllowances = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  hasAllowanceLetter?: boolean;
}) => {
  const sp = new URLSearchParams();
  if (params?.page != null) sp.set("page", String(params.page));
  if (params?.limit != null) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  if (params?.hasAllowanceLetter != null) sp.set("hasAllowanceLetter", String(params.hasAllowanceLetter));
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/contract-allowances${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: any[];
    pagination?: ReviewsPagination;
  };
};

/** POST – HR Ops generates allowance letter for a review */
export const generateContractAllowanceLetter = async (
  reviewId: string,
  payload: {
    date: string;
    fullName: string;
    addressLine1: string;
    employeeId: string;
    salutationName: string;
    allowanceType: string;
    allowanceAmount: number;
    effectiveDate: string;
  },
) => {
  const res = await fetchData({
    endpoint: `/hris/contract-allowances/${reviewId}/generate`,
    method: "POST",
    params: payload,
    cache: "no-store",
  });
  return res as { success: boolean; data: ContractAllowanceLetter };
};

/** GET – inline PDF view using centralized viewer */
export const getContractAllowanceLetterPdf = async (
  fileKey: string,
): Promise<Blob> => {
  const blob = await fetchData({
    endpoint: `/file/view?key=${encodeURIComponent(fileKey)}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
    headers: { Accept: "application/pdf" },
  });
  return blob as Blob;
};

/** POST – GM approves allowance letter (with optional signature upload) */
export const approveContractAllowanceLetter = async (
  reviewId: string,
  signatureFile?: File,
) => {
  const { submitFormData } = await import("..");
  const formData = new FormData();
  if (signatureFile) formData.append("signature", signatureFile);
  const res = await submitFormData({
    endpoint: `/hris/contract-allowances/${reviewId}/approve`,
    formData,
  });
  return {
    success: res.status === 200 || res.status === 201,
    data: res.data,
  };
};

/** GET – employee's own approved allowance letters */
export const getMyAllowances = async () => {
  const res = await fetchData({
    endpoint: "/hris/performances/my-allowances",
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: { activeAllowances: any[], allowanceLetters: any[] } };
};

/** GET – download allowance letter PDF */
export const getAllowanceLetterByReviewId = async (reviewId: string): Promise<string> => {
  const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(`${BASE_URL}/hris/contract-allowances/${reviewId}/document`, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error("Failed to fetch document");
  }

  const blob = await response.blob();
  return URL.createObjectURL(blob);
};

/* -------------------------------------------------------------------------- */
/*                    RESIGNATION APIs                                        */
/* -------------------------------------------------------------------------- */

/** POST – submit resignation for employee */
export const submitResignation = async (employeeId: string, formData: FormData) => {
  return submitFormData({
    endpoint: `/hris/resignations/employee/${employeeId}`,
    formData,
  });
};

/** GET – employee's resignations */
export const getEmployeeResignations = async (employeeId: string) => {
  const res = await fetchData({
    endpoint: `/hris/resignations/employee/${employeeId}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any[] };
};

/** GET – pending resignations for Division ER */
export const getPendingDivisionErResignations = async (params?: { page?: number, limit?: number, search?: string }) => {
  const sp = new URLSearchParams();
  if (params?.page) sp.set("page", String(params.page));
  if (params?.limit) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/resignations/division-er/pending${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any[]; pagination?: ReviewsPagination };
};

/** PATCH – Division ER review resignation */
export const reviewResignationByDivisionEr = async (resignationId: string) => {
  const res = await fetchData({
    endpoint: `/hris/resignations/review/${resignationId}/division-er`,
    method: "POST",
  });
  return res as { success: boolean; data: any; message?: string };
};

/** GET – pending resignations for Supervisor */
export const getPendingSupervisorResignations = async (params?: { page?: number, limit?: number, search?: string }) => {
  const sp = new URLSearchParams();
  if (params?.page) sp.set("page", String(params.page));
  if (params?.limit) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/resignations/supervisor/pending${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any[]; pagination?: ReviewsPagination; message?: string };
};

/** PATCH – Supervisor review resignation */
export const reviewResignationBySupervisor = async (resignationId: string, payload: { action: "APPROVE" | "REJECT", confirmedLwd: string, effectiveDate: string, comment?: string }) => {
  const res = await fetchData({
    endpoint: `/hris/resignations/review/${resignationId}/supervisor`,
    method: "POST",
    params: payload,
  });
  return res as { success: boolean; data: any; message?: string };
};

/** GET – pending resignations for Division Head */
export const getPendingDivisionHeadResignations = async (params?: { page?: number, limit?: number, search?: string }) => {
  const sp = new URLSearchParams();
  if (params?.page) sp.set("page", String(params.page));
  if (params?.limit) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/resignations/division-head/pending${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any[]; pagination?: ReviewsPagination; message?: string };
};

/** PATCH – Division Head review resignation */
export const reviewResignationByDivisionHead = async (resignationId: string, payload: { action: "APPROVE" | "REJECT", comment?: string }) => {
  const res = await fetchData({
    endpoint: `/hris/resignations/review/${resignationId}/division-head`,
    method: "POST",
    params: payload,
  });
  return res as { success: boolean; data: any; message?: string };
};

/** GET – all resignations for Division ER scope */
export const getDivisionErResignations = async (params?: { page?: number, limit?: number, search?: string }) => {
  const sp = new URLSearchParams();
  if (params?.page) sp.set("page", String(params.page));
  if (params?.limit) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/resignations/division-er${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any[]; pagination?: ReviewsPagination; message?: string };
};

/** GET – all resignations for Supervisor subordinates */
export const getSupervisorResignations = async (params?: { page?: number, limit?: number, search?: string }) => {
  const sp = new URLSearchParams();
  if (params?.page) sp.set("page", String(params.page));
  if (params?.limit) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/resignations/supervisor${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any[]; pagination?: ReviewsPagination; message?: string };
};

/** GET – all resignations for Division Head scope */
export const getDivisionHeadResignations = async (params?: { page?: number, limit?: number, search?: string }) => {
  const sp = new URLSearchParams();
  if (params?.page) sp.set("page", String(params.page));
  if (params?.limit) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/resignations/division-head${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any[]; pagination?: ReviewsPagination; message?: string };
};

/** POST request to cancel/withdraw a resignation (Employee/Supervisor requests it; Division Head/Division ER/HRBP/HR Ops/HR Manager can act on behalf) */
export const requestResignationCancelWithdraw = async (
  resignationId: string,
  reason: string,
  type: "CANCEL" | "WITHDRAW" = "CANCEL",
) => {
  const res = await fetchData({
    endpoint: `/hris/resignations/${resignationId}/cancel-or-withdraw`,
    method: "POST",
    params: { reason, type },
    cache: "no-store",
  });
  return res;
};

/** GET resignation cancel/withdraw requests — pending + decided, paginated */
export const getResignationCancelWithdrawals = async (params?: { page?: number; limit?: number; search?: string }) => {
  const sp = new URLSearchParams();
  if (params?.page != null) sp.set("page", String(params.page));
  if (params?.limit != null) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/resignations/cancel-withdrawals${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    data: any[];
    pagination?: ReviewsPagination;
    pendingCount?: number;
  };
};

/** PATCH Division Head approves a pending resignation cancel/withdraw request */
export const approveResignationCancelWithdraw = async (resignationId: string, comment?: string) => {
  const res = await fetchData({
    endpoint: `/hris/resignations/${resignationId}/cancel-withdraw/approve`,
    method: "PATCH",
    params: { comment: comment ?? "" },
    cache: "no-store",
  });
  return res;
};

/** PATCH Division Head rejects a pending resignation cancel/withdraw request */
export const rejectResignationCancelWithdraw = async (resignationId: string, comment?: string) => {
  const res = await fetchData({
    endpoint: `/hris/resignations/${resignationId}/cancel-withdraw/reject`,
    method: "PATCH",
    params: { comment: comment ?? "" },
    cache: "no-store",
  });
  return res;
};

/** GET – all discontinuations (HR Ops) */
export const getDiscontinuations = async (params?: { page?: number, limit?: number, search?: string, status?: string, isServiceLetterGenerated?: boolean }) => {
  const sp = new URLSearchParams();
  if (params?.page) sp.set("page", String(params.page));
  if (params?.limit) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  if (params?.status) sp.set("status", params.status);
  if (params?.isServiceLetterGenerated !== undefined) sp.set("isServiceLetterGenerated", String(params.isServiceLetterGenerated));
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/discontinuations${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any[]; pagination?: ReviewsPagination };
};

/** GET – Division ER discontinuations still awaiting checklist completion (paginated) */
export const getDivisionErPendingOffboarding = async (params?: { page?: number, limit?: number, search?: string }) => {
  const sp = new URLSearchParams();
  if (params?.page) sp.set("page", String(params.page));
  if (params?.limit) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/discontinuations/division-er/pending${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any[]; pagination?: ReviewsPagination };
};

/** GET – Division ER discontinuations completed or past the checklist stage (paginated) */
export const getDivisionErOffboardingHistory = async (params?: { page?: number, limit?: number, search?: string }) => {
  const sp = new URLSearchParams();
  if (params?.page) sp.set("page", String(params.page));
  if (params?.limit) sp.set("limit", String(params.limit));
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/discontinuations/division-er/history${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any[]; pagination?: ReviewsPagination };
};

/** GET – single discontinuation by ID */
export const getDiscontinuationById = async (id: string) => {
  const res = await fetchData({
    endpoint: `/hris/discontinuations/${id}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any };
};

/** PATCH – update discontinuation checklist */
export const updateDiscontinuationChecklist = async (id: string, payload: any) => {
  const res = await fetchData({
    endpoint: `/hris/discontinuations/${id}/checklist`,
    method: "PATCH",
    params: payload,
  });
  return res as { success: boolean; data: any };
};

/** POST – generate service letter */
export const generateServiceLetter = async (id: string) => {
  const res = await fetchData({
    endpoint: `/hris/discontinuations/${id}/generate-letter`,
    method: "POST",
  });
  return res as { success: boolean; data: any; message?: string };
};

/** POST – GM approve service letter */
export const approveServiceLetter = async (id: string, signatureFile?: File) => {
  const { submitFormData } = await import("..");
  const formData = new FormData();
  if (signatureFile) formData.append("signature", signatureFile);
  const res = await submitFormData({
    endpoint: `/hris/discontinuations/${id}/approve`,
    formData,
  });
  return {
    success: res.status === 200 || res.status === 201,
    data: res.data,
    message: res.data?.message
  };
};

/** POST – finalize discontinuation (mark as inactive) */
export const finalizeDiscontinuation = async (id: string) => {
  const res = await fetchData({
    endpoint: `/hris/discontinuations/${id}/finalize`,
    method: "POST",
  });
  return res as { success: boolean; data: any; message?: string };
};

/** GET – eligible expats for visa cancellation batch */
export const getEligibleExpatEmployees = async () => {
  const res = await fetchData({
    endpoint: "/hris/visa-cancellations/eligible-employees",
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any[] };
};

/** POST – create visa cancellation batch */
export const createVisaCancellationBatch = async (discontinuationIds: string[]) => {
  const res = await fetchData({
    endpoint: "/hris/visa-cancellations/create-batch",
    method: "POST",
    params: { discontinuationIds },
  });
  return res as { success: boolean; data: any; message?: string };
};

/** GET – all visa cancellation batches */
export const getVisaCancellationBatches = async (params?: { page?: number, limit?: number }) => {
  const sp = new URLSearchParams();
  if (params?.page) sp.set("page", String(params.page));
  if (params?.limit) sp.set("limit", String(params.limit));
  const qs = sp.toString();
  const res = await fetchData({
    endpoint: `/hris/visa-cancellations/batches${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any[]; pagination?: ReviewsPagination };
};

/** GET – visa cancellation batch pdf */
export const getVisaCancellationBatchPdf = async (batchId: string): Promise<void> => {
  const { viewFileByKey } = await import("@/utils/view-file");
  const res = await fetchData({
    endpoint: "/hris/visa-cancellations/batches",
    method: "GET",
    cache: "no-store",
  });

  const batch = (res as any)?.data?.find((b: any) => b.id === batchId);
  const fileKey = batch?.signedDocumentFileKey || batch?.documentPdfFileKey || batch?.documentFileKey;
  if (!fileKey) throw new Error("Document not generated yet");

  await viewFileByKey(fileKey);
};

/** POST – GM approve visa cancellation batch */
export const approveVisaCancellationBatch = async (batchId: string, signatureFile?: File) => {
  const { submitFormData } = await import("..");
  const formData = new FormData();
  if (signatureFile) formData.append("signature", signatureFile);
  const res = await submitFormData({
    endpoint: `/hris/visa-cancellations/batch/${batchId}/approve`,
    formData,
  });
  return {
    success: res.status === 200 || res.status === 201,
    data: res.data,
    message: res.data?.message
  };
};



export type HrManagerPeriodCounts = {
  pendingReviews: number;
  pendingPips: number;
  pendingConfirmations: number;
};

/** HR Manager dashboard stats: counts for a date, per month of a year, per year. */
export type HrManagerPeriodStats = {
  day: HrManagerPeriodCounts & { date: string };
  year: string;
  months: Array<HrManagerPeriodCounts & { month: string }>;
  years: Array<HrManagerPeriodCounts & { year: string }>;
  lastUpdated: string;
};

/** GET HR Manager date-based stats. date = YYYY-MM-DD, year = YYYY; both default to today on the server. */
export const getHrManagerPeriodStats = async (params: {
  date?: string;
  year?: string;
}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  const qs = query.toString();
  const res = await fetchData({
    endpoint: `/hris/division-head-approvals/dashboard-stats${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: HrManagerPeriodStats };
};

export type HrOpsPeriodCounts = {
  pendingReviews: number;
  employees: number;
};

/** HR Ops dashboard stats: counts for a date, per month of a year, per year. */
export type HrOpsPeriodStats = {
  day: HrOpsPeriodCounts & { date: string };
  year: string;
  months: Array<HrOpsPeriodCounts & { month: string }>;
  years: Array<HrOpsPeriodCounts & { year: string }>;
  lastUpdated: string;
};

/** GET HR Ops date-based stats. date = YYYY-MM-DD, year = YYYY; both default to today on the server. */
export const getHrOpsPeriodStats = async (params: {
  date?: string;
  year?: string;
}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  const qs = query.toString();
  const res = await fetchData({
    endpoint: `/hris/division-head-approvals/hr-ops/dashboard-stats${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: HrOpsPeriodStats };
};
