// client/src/api/super-admin/index.ts

import { fetchData, submitFormData } from "..";
import type { CreateBankInput, UpdateBankInput } from "@/types/bank";
import type { PenaltyForRemark } from "@/utils/rvpRemark";

/**
 * Super Admin only: replaces any candidate document, regardless of type
 * (including system-generated cover letters, VISA-PROC-CON, etc.).
 */
export const replaceCandidateDocumentAsSuperAdmin = async (
  candidateId: string,
  documentId: string,
  formData: FormData,
) => {
  return submitFormData({
    endpoint: `/onboarding/candidate/${candidateId}/documents/${documentId}/super-admin-replace`,
    method: "PUT",
    formData,
  });
};

// ============ Dashboard Summary (Super Admin) ============

export interface SuperAdminDashboardSummary {
  counts: {
    users: { total: number; active: number };
    roles: number;
    divisions: number;
    banks: number;
    onboarding: {
      total: number;
      pending: number;
      inProgress: number;
      approved: number;
      rejected: number;
      cancelled: number;
    };
    visa: {
      leWorkOrders: number;
      pcecBatches: number;
    };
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
}

// ============ Candidates (Super Admin) ============

export interface SuperAdminCandidate {
  id: string;
  employeeId: string;
  employeeNo: string | null;
  fullName: string;
  nameWithInitials: string;
  email: string;
  contactNumber: string;
  positionAppliedFor: string;
  designation: string;
  divisionCode: string;
  subdivisionCode: string;
  employmentType: string;
  nationality: string;
  isExpat: boolean;
  entryType: string | null;
  commencementDate: string;
  createdAt: string;
  updatedAt: string;
  status: string | null;
  profilePhotoUrl?: string | null;
  subDivisionName?: string | null;
  divisionName?: string | null;
}

export interface SuperAdminDivision {
  id: string;
  companyName: string;
  productCode: string;
}

export interface GetSuperAdminCandidatesParams {
  divisionCode?: string;
  subdivisionCode?: string;
  nationality?: string;
  employeeType?: "LOCAL" | "EXPAT";
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  createdFrom?: string;
  createdTo?: string;
}

export interface SuperAdminCandidatesResponse {
  data: SuperAdminCandidate[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export const getSuperAdminCandidates = async (
  params?: GetSuperAdminCandidatesParams,
): Promise<SuperAdminCandidatesResponse> => {
  const searchParams = new URLSearchParams();
  if (params?.divisionCode)
    searchParams.set("divisionCode", params.divisionCode);
  if (params?.subdivisionCode)
    searchParams.set("subdivisionCode", params.subdivisionCode);
  if (params?.nationality)
    searchParams.set("nationality", params.nationality);
  if (params?.employeeType)
    searchParams.set("employeeType", params.employeeType);
  if (params?.status) searchParams.set("status", params.status);
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.page != null) searchParams.set("page", String(params.page));
  if (params?.limit != null) searchParams.set("limit", String(params.limit));
  if (params?.sortBy) searchParams.set("sortBy", params.sortBy);
  if (params?.sortOrder) searchParams.set("sortOrder", params.sortOrder);
  if (params?.createdFrom) searchParams.set("createdFrom", params.createdFrom);
  if (params?.createdTo) searchParams.set("createdTo", params.createdTo);

  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `/users/admin/candidates${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  if (res?.success && Array.isArray(res?.data)) {
    return {
      data: res.data as SuperAdminCandidate[],
      pagination: res.pagination ?? {
        total: res.data.length,
        page: 1,
        limit: res.data.length,
        totalPages: 1,
      },
    };
  }
  return {
    data: [],
    pagination: { total: 0, page: 1, limit: 20, totalPages: 0 },
  };
};

export const deleteSuperAdminCandidate = async (id: string): Promise<void> => {
  const res = await fetchData({
    endpoint: `/users/admin/candidates/${id}`,
    method: "DELETE",
  });
  if (!res?.success) {
    throw new Error(res?.message ?? "Failed to delete candidate");
  }
};

export const updateSuperAdminCandidate = async (
  id: string,
  data: Record<string, any>,
): Promise<{ success: boolean; message: string; data: any }> => {
  const res = await fetchData({
    endpoint: `/users/admin/candidates/${id}`,
    method: "PUT",
    data,
  });
  return res as { success: boolean; message: string; data: any };
};

// ============ Deleted Candidates (Recycle Bin) ============

export interface DeletedCandidate {
  id: string;
  employeeId: string | null;
  fullName: string;
  nameWithInitials: string;
  email: string;
  contactNumber: string | null;
  divisionCode: string | null;
  subdivisionCode: string | null;
  nationality: string | null;
  isExpat: boolean;
  designation: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeletedEmployee {
  id: string;
  employeeId: string | null;
  fullName: string;
  nameWithInitials: string;
  email: string;
  contactNumber: string | null;
  divisionCode: string | null;
  subdivisionCode: string | null;
  nationality: string | null;
  isExpat: boolean;
  employmentStatus: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecycleBinPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const getDeletedCandidates = async (params?: {
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: DeletedCandidate[]; pagination: RecycleBinPagination }> => {
  const searchParams = new URLSearchParams();
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.page != null) searchParams.set("page", String(params.page));
  if (params?.limit != null) searchParams.set("limit", String(params.limit));
  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `/users/admin/deleted-candidates${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  if (res?.success && Array.isArray(res?.data)) {
    return {
      data: res.data as DeletedCandidate[],
      pagination: res.pagination ?? { total: res.data.length, page: 1, limit: 20, totalPages: 1 },
    };
  }
  return { data: [], pagination: { total: 0, page: 1, limit: 20, totalPages: 0 } };
};

export const restoreDeletedCandidate = async (id: string): Promise<void> => {
  const res = await fetchData({
    endpoint: `/users/admin/candidates/${id}/restore`,
    method: "POST",
  });
  if (!res?.success) {
    throw new Error(res?.message ?? "Failed to restore candidate");
  }
};

export const getDeletedEmployees = async (params?: {
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: DeletedEmployee[]; pagination: RecycleBinPagination }> => {
  const searchParams = new URLSearchParams();
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.page != null) searchParams.set("page", String(params.page));
  if (params?.limit != null) searchParams.set("limit", String(params.limit));
  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `/employee-master-data/deleted${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  if (res?.success && Array.isArray(res?.data)) {
    return {
      data: res.data as DeletedEmployee[],
      pagination: res.pagination ?? { total: res.data.length, page: 1, limit: 20, totalPages: 1 },
    };
  }
  return { data: [], pagination: { total: 0, page: 1, limit: 20, totalPages: 0 } };
};

export const restoreDeletedEmployee = async (id: string): Promise<void> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${id}/restore`,
    method: "POST",
  });
  if (!res?.success) {
    throw new Error(res?.message ?? "Failed to restore employee");
  }
};

export const getSuperAdminDivisionsForFilter = async (): Promise<
  SuperAdminDivision[]
> => {
  const res = await fetchData({
    endpoint: "/users/admin/divisions-for-filter",
    method: "GET",
    cache: "no-store",
  });
  if (res?.success && Array.isArray(res?.data)) {
    return res.data as SuperAdminDivision[];
  }
  return [];
};

export interface SuperAdminCandidateFilterOptions {
  subdivisions: string[];
  nationalities: string[];
}

export const getSuperAdminCandidateFilterOptions = async (
  divisionCode?: string,
): Promise<SuperAdminCandidateFilterOptions> => {
  const searchParams = new URLSearchParams();
  if (divisionCode) {
    searchParams.set("divisionCode", divisionCode);
  }
  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `/users/admin/candidates/filter-options${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  if (res?.success && res?.data) {
    return {
      subdivisions: Array.isArray(res.data.subdivisions) ? res.data.subdivisions : [],
      nationalities: Array.isArray(res.data.nationalities) ? res.data.nationalities : [],
    };
  }
  return { subdivisions: [], nationalities: [] };
};

// ============ Dashboard Summary (Super Admin) ============

export const getSuperAdminDashboardSummary =
  async (): Promise<SuperAdminDashboardSummary | null> => {
    try {
      const res = await fetchData({
        endpoint: "/users/admin/dashboard-summary",
        method: "GET",
        cache: "no-store",
      });
      if (res?.success && res?.data) {
        return res.data as SuperAdminDashboardSummary;
      }
      return null;
    } catch (error) {
      console.error("getSuperAdminDashboardSummary error:", error);
      throw error;
    }
  };

// ============ Roles ============

export const getAllRoles = async () => {
  try {
    const res = await fetchData({
      endpoint: "/users/admin/get-roles",
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const getRoleById = async (RoleId: string) => {
  try {
    const res = await fetchData({
      endpoint: `/users/admin/get-role/${RoleId}`,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const getAllRoleWithModule = async () => {
  try {
    const res = await fetchData({
      endpoint: "/users/admin/get-roles-with-modules",
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const createUser = async (data: any) => {
  try {
    const res = await fetchData({
      endpoint: "/users/admin",
      method: "POST",
      params: data,
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export type UpdateUserPayload = {
  name?: string;
  email?: string;
  role?: string;
  phone?: string | null;
  team?: string;
  isActive?: boolean;
  tags?: string[];
};

export const updateUser = async (id: string, payload: UpdateUserPayload) => {
  try {
    const res = await fetchData({
      endpoint: `/users/admin/update-user/${id}`,
      method: "PUT",
      params: payload,
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const resendInvitation = async (id: string) => {
  try {
    const res = await fetchData({
      endpoint: `/users/admin/user/${id}/resend-invitation`,
      method: "POST",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export interface UserGroup {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  users: { id: string; name: string | null; email: string; role: string }[];
}

export const createUserGroup = async (data: { name: string; userIds: string[] }) => {
  try {
    const res = await fetchData({
      endpoint: "/users/admin/user-groups",
      method: "POST",
      params: data,
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const getUserGroups = async () => {
  try {
    const res = await fetchData({
      endpoint: "/users/admin/user-groups",
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const addUsersToGroup = async (groupId: string, userIds: string[]) => {
  try {
    const res = await fetchData({
      endpoint: `/users/admin/user-groups/${groupId}/users`,
      method: "POST",
      params: { userIds },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const removeUserFromGroup = async (groupId: string, userId: string) => {
  try {
    const res = await fetchData({
      endpoint: `/users/admin/user-groups/${groupId}/users/${userId}`,
      method: "DELETE",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export interface GetAllUsersParams {
  page?: number;
  limit?: number;
  search?: string;
  role?: string;
  isActive?: boolean;
  status?: "all" | "active" | "inactive" | "pending";
}

export const getAllUsers = async (params?: GetAllUsersParams) => {
  try {
    const searchParams = new URLSearchParams();
    if (params?.page != null) searchParams.set("page", String(params.page));
    if (params?.limit != null) searchParams.set("limit", String(params.limit));
    if (params?.search?.trim())
      searchParams.set("search", params.search.trim());
    if (params?.role) searchParams.set("role", params.role);
    if (params?.isActive !== undefined)
      searchParams.set("isActive", String(params.isActive));
    if (params?.status && params.status !== "all")
      searchParams.set("status", params.status);

    const query = searchParams.toString();
    const res = await fetchData({
      endpoint: `/users/admin/get-users${query ? `?${query}` : ""}`,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const getAllModules = async () => {
  try {
    return await fetchData({
      endpoint: "/users/admin/get-modules",
      method: "GET",
      cache: "no-store",
    });
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const createRoles = async (payload: any) => {
  try {
    return await fetchData({
      endpoint: "/users/admin/create-role",
      method: "POST",
      params: payload,
    });
  } catch (error) {
    console.error(error);
    throw error;
  }
};

// Update your editRolePermissions function to match backend expectations
export const editRolePermissions = async (payload: {
  roleId: string;
  modules: Array<{
    moduleCode: string; // Change from "module" to "moduleCode"
    canRead: boolean;
    canWrite: boolean;
  }>;
}) => {
  try {
    const res = await fetchData({
      endpoint: "/users/admin/edit-permissions",
      method: "POST",
      params: payload,
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const getModules = async () => {
  try {
    const res = await fetchData({
      endpoint: "/users/admin/get-modules",
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

// ============ Banks (Super Admin) ============

export const getAllBanks = async (includeBranches = false) => {
  try {
    const res = await fetchData({
      endpoint: `/users/admin/banks${includeBranches ? "?includeBranches=true" : ""
        }`,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const getBankById = async (id: string) => {
  try {
    const res = await fetchData({
      endpoint: `/users/admin/banks/${id}`,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const createBank = async (payload: CreateBankInput) => {
  try {
    const res = await fetchData({
      endpoint: "/users/admin/banks",
      method: "POST",
      params: payload,
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const updateBank = async (id: string, payload: UpdateBankInput) => {
  try {
    const res = await fetchData({
      endpoint: `/users/admin/banks/${id}`,
      method: "PUT",
      params: payload,
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

// ============ Divisions (Super Admin) ============

export const getSuperAdminDivisionById = async (id: string) => {
  try {
    const res = await fetchData({
      endpoint: `/users/admin/get-division/${id}`,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const markDivisionAsTest = async (id: string, isTest: boolean) => {
  try {
    const res = await fetchData({
      endpoint: `/users/admin/divisions/${id}/mark-test`,
      method: "PATCH",
      params: { isTest },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export interface DivisionTestImpact {
  employeeCount: number;
  candidateCount: number;
}

export const getDivisionTestImpact = async (id: string): Promise<DivisionTestImpact> => {
  try {
    const res = await fetchData({
      endpoint: `/users/admin/divisions/${id}/test-impact`,
      method: "GET",
      cache: "no-store",
    });
    return res?.data;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const updateSubDivisionEmployeeIdRange = async (
  subDivisionId: string,
  employeeNoStart: number,
  employeeNoEnd: number,
) => {
  try {
    const res = await fetchData({
      endpoint: `/users/admin/subdivision/${subDivisionId}/employee-id-range`,
      method: "PUT",
      params: { employeeNoStart, employeeNoEnd },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const updateSubDivisionShiftTime = async (
  subDivisionId: string,
  shiftTime: string[],
) => {
  try {
    const res = await fetchData({
      endpoint: `/users/admin/subdivision/${subDivisionId}/shift-time`,
      method: "PUT",
      params: { shiftTime },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

// ============ Billing Periods (Super Admin) ============

export interface BillingPeriod {
  id: string;
  startDate: string;
  endDate: string;
  billingMonth: string;
  createdAt: string;
  updatedAt: string;
}

export const listBillingPeriods = async (params?: {
  page?: number;
  limit?: number;
  billingMonth?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
}): Promise<{
  data: BillingPeriod[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}> => {
  try {
    const searchParams = new URLSearchParams();
    if (params?.page != null) searchParams.set("page", String(params.page));
    if (params?.limit != null) searchParams.set("limit", String(params.limit));
    if (params?.billingMonth)
      searchParams.set("billingMonth", params.billingMonth);
    if (params?.search) searchParams.set("search", params.search);
    if (params?.startDate) searchParams.set("startDate", params.startDate);
    if (params?.endDate) searchParams.set("endDate", params.endDate);
    const query = searchParams.toString();
    const res = await fetchData({
      endpoint: `/billing/periods${query ? `?${query}` : ""}`,
      method: "GET",
      cache: "no-store",
    });
    if (res?.data) return { data: res.data, pagination: res.pagination };
    return {
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const createBillingPeriod = async (payload: {
  startDate: string;
  endDate: string;
  billingMonth: string;
}) => {
  try {
    const res = await fetchData({
      endpoint: "/billing/periods",
      method: "POST",
      params: payload,
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const updateBillingPeriod = async (
  id: string,
  payload: Partial<{
    startDate: string;
    endDate: string;
    billingMonth: string;
  }>,
) => {
  try {
    const res = await fetchData({
      endpoint: `/billing/periods/${id}`,
      method: "PATCH",
      params: payload,
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const getBillingPeriodById = async (
  id: string,
): Promise<BillingPeriod | null> => {
  try {
    const res = await fetchData({
      endpoint: `/billing/periods/${id}`,
      method: "GET",
      cache: "no-store",
    });
    if (res?.data) return res.data as BillingPeriod;
    return null;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

// ============ Billing Engine (Super Admin) ============

export interface BillingRunResult {
  billingPeriodId: string;
  billingMonth: string;
  created: number;
  skipped: number;
  errors: Array<{ employeeId: string; category: string; error: string }>;
  transactions: any[];
}

export interface BillingSummaryItem {
  category: string;
  totalAmount: string | null;
  count: number;
}

export const runBilling = async (
  billingPeriodId: string,
): Promise<BillingRunResult> => {
  try {
    const res = await fetchData({
      endpoint: "/billing/run",
      method: "POST",
      params: { billingPeriodId },
    });
    if (res?.data) return res.data as BillingRunResult;
    throw new Error(res?.message ?? "Failed to run billing");
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const getBillingSummary = async (
  billingPeriodId?: string,
): Promise<BillingSummaryItem[]> => {
  try {
    const query = billingPeriodId ? `?billingPeriodId=${billingPeriodId}` : "";
    const res = await fetchData({
      endpoint: `/billing/summary${query}`,
      method: "GET",
      cache: "no-store",
    });
    if (res?.data) return res.data as BillingSummaryItem[];
    return [];
  } catch (error) {
    console.error(error);
    throw error;
  }
};

// ============ Billing Reports (Super Admin) ============

export type BillingReportStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "IN_PROGRESS"
  | "APPROVED"
  | "REJECTED";

export type BillingVersionApprovalStatus = "NONE" | "REQUIRED" | "PENDING" | "APPROVED" | "REJECTED";

export interface BillingReport {
  id: string;
  billingPeriodId: string;
  divisionCode: string;
  subdivisionCode: string;
  billingCategory: string;
  status: BillingReportStatus;
  currentStepOrder: number | null;
  currentStepLabel?: string | null;
  totalAmount: string;
  employeeCount: number;
  submittedAt: string | null;
  submittedBy: string | null;
  createdAt: string;
  updatedAt: string;
  billingPeriod: { billingMonth: string; startDate: string; endDate: string };
  rejectionReason?: string | null;
  currentVersion?: number;
  rejectedAtStepOrder?: number | null;
  rejectedAtVersion?: number | null;
  versionApprovalStatus?: BillingVersionApprovalStatus;
  /** Latest rejection only — present on pending-for-me results */
  approvals?: { approverName: string; approverRole: string; stepLabel: string; approvedAt: string }[];
}

export type BillingTrackerCategory = "LEP" | "RVP" | "ONB" | "HRM";
export type BillingSignOffState = "SIGNED_OFF" | "PENDING" | "REJECTED" | "NOT_APPLICABLE";
export type BillingTrackerStatus = "SUBMITTED" | "IN_PROGRESS" | "APPROVED" | "REJECTED";

export interface BillingTrackerSubdivision {
  subdivisionCode: string;
  subdivisionName: string | null;
  reportGenerated: boolean;
  status: BillingTrackerStatus | null;
  signOffs: Partial<
    Record<
      BillingTrackerCategory,
      {
        state: BillingSignOffState;
        approverName: string | null;
        approverRole: string | null;
        approvedAt: string | null;
        rejectionReason: string | null;
      }
    >
  >;
}

export interface BillingTrackerDivision {
  divisionCode: string;
  companyName: string | null;
  reportGenerated: boolean;
  status: BillingTrackerStatus | null;
  finalStatus: "APPROVED" | "NOT_APPROVED";
  signOffs: Record<
    BillingTrackerCategory,
    { state: BillingSignOffState; signedCount: number; rejectedCount: number; totalCount: number }
  >;
  subdivisions: BillingTrackerSubdivision[];
}

export interface BillingTrackerResult {
  data: BillingTrackerDivision[];
  divisionCodes: string[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export const getBillingApprovalTracker = async (params: {
  billingMonth: string;
  page: number;
  limit: number;
  billingCategory?: BillingTrackerCategory;
  divisionCode?: string;
  signOffState?: Exclude<BillingSignOffState, "NOT_APPLICABLE">;
  finalStatus?: BillingTrackerDivision["finalStatus"];
}): Promise<BillingTrackerResult> => {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) searchParams.set(key, String(value));
  }
  const res = await fetchData({
    endpoint: `/billing/reports/approval-tracker?${searchParams.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to load approval tracker");
  return { data: res.data ?? [], divisionCodes: res.divisionCodes ?? [], pagination: res.pagination };
};

export const listBillingReports = async (params?: {
  billingPeriodId?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  status?: BillingReportStatus;
  billingCategory?: string;
  page?: number;
  limit?: number;
}): Promise<{
  data: BillingReport[];
  distinctEmployeeCount: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}> => {
  try {
    const searchParams = new URLSearchParams();
    if (params?.billingPeriodId)
      searchParams.set("billingPeriodId", params.billingPeriodId);
    if (params?.divisionCode)
      searchParams.set("divisionCode", params.divisionCode);
    if (params?.subdivisionCode !== undefined)
      searchParams.set("subdivisionCode", params.subdivisionCode);
    if (params?.status) searchParams.set("status", params.status);
    if (params?.billingCategory)
      searchParams.set("billingCategory", params.billingCategory);
    if (params?.page != null) searchParams.set("page", String(params.page));
    if (params?.limit != null) searchParams.set("limit", String(params.limit));
    const query = searchParams.toString();
    const res = await fetchData({
      endpoint: `/billing/reports${query ? `?${query}` : ""}`,
      method: "GET",
      cache: "no-store",
    });
    if (res?.data)
      return {
        data: res.data,
        distinctEmployeeCount: res.distinctEmployeeCount ?? 0,
        pagination: res.pagination,
      };
    return {
      data: [],
      distinctEmployeeCount: 0,
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

// ============ Billing Transactions (Super Admin) ============

interface BillingEntity {
  id: string;
  fullName: string;
  nameWithInitials?: string;
  employeeId: string | null;
  employeeNo: string | null;
  subdivisionCode: string | null;
  divisionCode: string;
  nicOrPassport: string;
  isPassport: boolean;
  isExpat: boolean;
  epfEtfDeduction: string | null;
  commencementDate: string;
  joiningDate?: string | null;
  contractEndDate?: string | null;
  groupDateOfJoin?: string | null;
  // Employees only: oldest internal-transfer record, present when the employee was transferred.
  internalTransfers?: { groupDateOfJoin: string | null }[];
  visaImmigration: Array<{
    id: string;
    relationWithCandidate: string | null;
    passportNumber: string;
    passportFullName: string | null;
    landingEndorsementIssuedDate: string | null;
    landingEndorsementReissuedDate: string | null;
    healthCheckAppointment: string | null;
    healthCheckPassedDate?: string | null;
    // Employee visas only: oldest health-check-passed history record, if any.
    healthCheckHistories?: { healthCheckPassedDate: string | null }[];
    residenceVisaApplicationType: string | null;
    residenceVisaIssuedDate: string | null;
    residenceVisaValidityPeriod: string | null;
  }>;
}

export interface BillingTransaction {
  id: string;
  candidateId: string | null;
  employeeId: string | null;
  // null = this row is the entity's own (SELF) charge; set = a specific dependent's
  // own charge, billed independently of the entity's own eligibility for the period.
  dependentVisaImmigrationId: string | null;
  billingPeriodId: string;
  divisionCode: string;
  billingCategory: string;
  amount: string;
  createdDate: string;
  candidate: BillingEntity | null;
  employee: BillingEntity | null;
  // Resolved server-side (billing.service.ts#resolveDependent) when dependentVisaImmigrationId
  // is set — same shape as a visaImmigration entry so it can feed the RVP/LEP row builders directly.
  dependent: {
    passportFullName: string;
    passportNumber: string;
    landingEndorsementIssuedDate: string | null;
    landingEndorsementReissuedDate: string | null;
    residenceVisaApplicationType: string | null;
    residenceVisaValidityPeriod: string | null;
  } | null;
  // RVP rows only: the RV record the charge was raised for — the current visa or a
  // renewal-history row (billing.service.ts#enrichTransactions). null = no record matched.
  billedRv?: BilledRvRecord | null;
  // RVP rows only: visa penalties charged within this row's billing period — shown in the Remark.
  penalties?: PenaltyForRemark[];
  // LEP rows only: the LE date the charge was raised for — the current LE date or a
  // re-endorsement history date (billing.service.ts#enrichTransactions). null = no date matched.
  billedLeDate?: string | null;
}

export interface BilledRvRecord {
  source: "CURRENT" | "PREVIOUS";
  residenceVisaApplicationType: string | null;
  residenceVisaValidityPeriod: string | null;
}

const fetchBillingSubdivisions = async (divisionCode: string): Promise<{ lobCode: string; lobName: string }[]> => {
  const searchParams = new URLSearchParams({ divisionCode });
  const res = await fetchData({
    endpoint: `/billing/transactions/subdivisions?${searchParams.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res?.data ?? [];
};

export const getBillingSubdivisions = async (divisionCode: string): Promise<string[]> =>
  (await fetchBillingSubdivisions(divisionCode)).map((s) => s.lobCode);

/** Undefined when the name can't be found; it only labels export files, so a failed lookup must not stop the export. */
export const getBillingSubdivisionName = async (divisionCode: string, lobCode: string): Promise<string | undefined> => {
  try {
    return (await fetchBillingSubdivisions(divisionCode)).find((s) => s.lobCode === lobCode)?.lobName;
  } catch {
    return undefined;
  }
};

export const listBillingTransactions = async (params?: {
  billingPeriodId?: string;
  billingCategory?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  isExpat?: boolean;
  // undefined = all rows; false = entities' own rows only; true = dependent rows only.
  isDependent?: boolean;
  page?: number;
  limit?: number;
}): Promise<{ data: BillingTransaction[]; pagination: any }> => {
  try {
    const searchParams = new URLSearchParams();
    if (params?.billingPeriodId)
      searchParams.set("billingPeriodId", params.billingPeriodId);
    if (params?.billingCategory)
      searchParams.set("billingCategory", params.billingCategory);
    if (params?.divisionCode)
      searchParams.set("divisionCode", params.divisionCode);
    if (params?.subdivisionCode)
      searchParams.set("subdivisionCode", params.subdivisionCode);
    if (params?.isExpat !== undefined)
      searchParams.set("isExpat", String(params.isExpat));
    if (params?.isDependent !== undefined)
      searchParams.set("isDependent", String(params.isDependent));
    if (params?.page != null) searchParams.set("page", String(params.page));
    if (params?.limit != null) searchParams.set("limit", String(params.limit));
    const query = searchParams.toString();
    const res = await fetchData({
      endpoint: `/billing/transactions${query ? `?${query}` : ""}`,
      method: "GET",
      cache: "no-store",
    });
    if (res?.data) return { data: res.data, pagination: res.pagination };
    return {
      data: [],
      pagination: { page: 1, limit: 100, total: 0, totalPages: 0 },
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

// Fetches a single billing transaction with its candidate/employee + visaImmigration
// details — used to resolve NIC/passport on demand for a saved report snapshot
// (billingCategory audit log), since those values are deliberately not persisted
// in the audit log's stored rows.
export const getBillingTransactionById = async (id: string): Promise<BillingTransaction | null> => {
  try {
    const res = await fetchData({
      endpoint: `/billing/transactions/${id}`,
      method: "GET",
      cache: "no-store",
    });
    return res?.data ?? null;
  } catch (error) {
    console.error(error);
    return null;
  }
};

// ============ Billing Report Approvals ============

export type BillingApprovalAction = "APPROVED" | "REJECTED";

export interface BillingApprovalRecord {
  id: string;
  reportId: string;
  stepOrder: number;
  stepLabel: string;
  action: BillingApprovalAction;
  approvedById: string;
  approverName: string | null;
  approverRole: string | null;
  signatureData: string | null;
  notes: string | null;
  approvedAt: string;
  version?: number;
  isVersionApproval?: boolean;
}

// ============ Billing Approval Flow Config ============

export type BillingApprovalFlowType = "LEP" | "RVP" | "ONB" | "HRM" | "HR_REVENUE" | "VISA_REVENUE";

export interface BillingApprovalFlowStep {
  id: string;
  flowType: BillingApprovalFlowType;
  order: number;
  label: string;
  allowedRoles: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export const getApprovalFlow = async (flowType?: BillingApprovalFlowType): Promise<BillingApprovalFlowStep[]> => {
  const query = flowType ? `?flowType=${flowType}` : "";
  const res = await fetchData({ endpoint: `/billing/approval-flow${query}`, method: "GET", cache: "no-store" });
  return res?.data ?? [];
};

export const replaceApprovalFlow = async (
  flowType: BillingApprovalFlowType,
  steps: { order: number; label: string; allowedRoles: string[] }[],
): Promise<BillingApprovalFlowStep[]> => {
  const res = await fetchData({ endpoint: "/billing/approval-flow", method: "PUT", params: { flowType, steps } });
  if (!res?.success) throw new Error(res?.message ?? "Failed to update approval flow");
  return res.data;
};

export const createFlowStep = async (data: {
  flowType: BillingApprovalFlowType;
  order: number;
  label: string;
  allowedRoles: string[];
}): Promise<BillingApprovalFlowStep> => {
  const res = await fetchData({ endpoint: "/billing/approval-flow/steps", method: "POST", params: data });
  if (!res?.success) throw new Error(res?.message ?? "Failed to create flow step");
  return res.data;
};

export const updateFlowStep = async (
  id: string,
  data: { order?: number; label?: string; allowedRoles?: string[]; isActive?: boolean },
): Promise<BillingApprovalFlowStep> => {
  const res = await fetchData({ endpoint: `/billing/approval-flow/steps/${id}`, method: "PATCH", params: data });
  if (!res?.success) throw new Error(res?.message ?? "Failed to update flow step");
  return res.data;
};

export const deleteFlowStep = async (id: string): Promise<void> => {
  const res = await fetchData({ endpoint: `/billing/approval-flow/steps/${id}`, method: "DELETE" });
  if (!res?.success) throw new Error(res?.message ?? "Failed to delete flow step");
};

// ============ RV Billing Date Source Config (per subdivision) ============

export type RvBillingDateField = "RV_ISSUE_DATE" | "RV_PAYMENT_DATE";

// Must mirror DEFAULT_RV_BILLING_DATE_FIELD in
// backend/src/modules/billing/config/rvBillingDateFields.config.ts
export const DEFAULT_RV_BILLING_DATE_FIELD: RvBillingDateField = "RV_PAYMENT_DATE";

export interface SubDivisionRvBillingConfig {
  id: string;
  subdivisionCode: string;
  rvBillingDateField: RvBillingDateField;
  effectiveFrom: string;
  effectiveTo: string | null;
  changedBy: string | null;
  createdAt: string;
}

export const getRvBillingDateFieldHistory = async (
  subdivisionCode: string,
): Promise<SubDivisionRvBillingConfig[]> => {
  const res = await fetchData({
    endpoint: `/billing/subdivisions/${subdivisionCode}/rv-billing-config/history`,
    method: "GET",
    cache: "no-store",
  });
  return res?.data ?? [];
};

export const setRvBillingDateField = async (
  subdivisionCode: string,
  data: { rvBillingDateField: RvBillingDateField; effectiveFromBillingPeriodId: string },
): Promise<SubDivisionRvBillingConfig> => {
  const res = await fetchData({
    endpoint: `/billing/subdivisions/${subdivisionCode}/rv-billing-config`,
    method: "PATCH",
    params: data,
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to update RV billing date source");
  return res.data;
};

// ============ Document Signatory Rules ============

export interface DocumentSignatoryRule {
  id: string;
  documentName: string;
  fromSalary: string;
  toSalary: string | null;
  currencyType: string;
  signatory: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentSignatoryRuleInput {
  documentName: string;
  fromSalary: number;
  toSalary?: number | null;
  currencyType?: string;
  signatory: string;
  isActive?: boolean;
}

export const getDocumentSignatoryRules = async (documentName?: string): Promise<DocumentSignatoryRule[]> => {
  const query = documentName ? `?documentName=${encodeURIComponent(documentName)}` : "";
  const res = await fetchData({ endpoint: `/document-signatory-rules${query}`, method: "GET", cache: "no-store" });
  return res?.data ?? [];
};

export const createDocumentSignatoryRule = async (
  data: DocumentSignatoryRuleInput,
): Promise<DocumentSignatoryRule> => {
  const res = await fetchData({ endpoint: "/document-signatory-rules", method: "POST", params: data });
  if (!res?.success) throw new Error(res?.message ?? "Failed to create document signatory rule");
  return res.data;
};

export const updateDocumentSignatoryRule = async (
  id: string,
  data: Partial<DocumentSignatoryRuleInput>,
): Promise<DocumentSignatoryRule> => {
  const res = await fetchData({ endpoint: `/document-signatory-rules/${id}`, method: "PATCH", params: data });
  if (!res?.success) throw new Error(res?.message ?? "Failed to update document signatory rule");
  return res.data;
};

export const deleteDocumentSignatoryRule = async (id: string): Promise<void> => {
  const res = await fetchData({ endpoint: `/document-signatory-rules/${id}`, method: "DELETE" });
  if (!res?.success) throw new Error(res?.message ?? "Failed to delete document signatory rule");
};

export const getBillingReportApprovals = async (
  reportId: string,
): Promise<{ report: BillingReport; approvals: BillingApprovalRecord[] }> => {
  const res = await fetchData({
    endpoint: `/billing/reports/${reportId}/approvals`,
    method: "GET",
    cache: "no-store",
  });
  return res?.data ?? { report: null, approvals: [] };
};

export interface MyBillingApproval extends BillingApprovalRecord {
  report: {
    id: string;
    billingPeriodId: string;
    divisionCode: string;
    subdivisionCode: string | null;
    billingCategory: string;
    status: BillingReportStatus;
    totalAmount: string;
    employeeCount: number;
    billingPeriod: { billingMonth: string; startDate: string; endDate: string };
  };
}

export const getMyBillingApprovals = async (): Promise<MyBillingApproval[]> => {
  const res = await fetchData({
    endpoint: "/billing/reports/my-approvals",
    method: "GET",
    cache: "no-store",
  });
  return res?.data ?? [];
};

export interface PaginatedResult<T> {
  data: T[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export const getMyBillingApprovalsPaged = async (params: {
  page: number;
  limit: number;
}): Promise<PaginatedResult<MyBillingApproval>> => {
  const searchParams = new URLSearchParams({ page: String(params.page), limit: String(params.limit) });
  const res = await fetchData({
    endpoint: `/billing/reports/my-approvals?${searchParams.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to load approval history");
  return {
    data: res.data ?? [],
    pagination: res.pagination ?? { page: params.page, limit: params.limit, total: 0, totalPages: 0 },
  };
};

export const getPendingApprovalBillingPeriods = async (): Promise<BillingPeriod[]> => {
  const res = await fetchData({
    endpoint: "/billing/periods/pending-for-me",
    method: "GET",
    cache: "no-store",
  });
  return res?.data ?? [];
};

export const getPendingApprovalBillingReports = async (): Promise<BillingReport[]> => {
  const res = await fetchData({
    endpoint: "/billing/reports/pending-for-me",
    method: "GET",
    cache: "no-store",
  });
  return res?.data ?? [];
};

export const getPendingApprovalBillingReportsPaged = async (params: {
  page: number;
  limit: number;
  categories?: string[];
  /** true → only reports returned for correction; false → excludes them */
  returned?: boolean;
}): Promise<PaginatedResult<BillingReport>> => {
  const searchParams = new URLSearchParams({ page: String(params.page), limit: String(params.limit) });
  if (params.categories?.length) searchParams.set("categories", params.categories.join(","));
  if (params.returned !== undefined) searchParams.set("returned", String(params.returned));
  const res = await fetchData({
    endpoint: `/billing/reports/pending-for-me?${searchParams.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to load pending approvals");
  return {
    data: res.data ?? [],
    pagination: res.pagination ?? { page: params.page, limit: params.limit, total: 0, totalPages: 0 },
  };
};

export const approveBillingReport = async (
  reportId: string,
  payload: { signatureBase64?: string; useProfileSignature?: boolean; notes?: string },
): Promise<{ report: BillingReport; approvals: BillingApprovalRecord[] }> => {
  const res = await fetchData({
    endpoint: `/billing/reports/${reportId}/approve`,
    method: "POST",
    params: payload,
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to approve report");
  return res.data;
};

export const rejectBillingReport = async (
  reportId: string,
  payload: { reason: string; signatureBase64?: string; useProfileSignature?: boolean },
): Promise<{ report: BillingReport; approvals: BillingApprovalRecord[] }> => {
  const res = await fetchData({
    endpoint: `/billing/reports/${reportId}/reject`,
    method: "POST",
    params: payload,
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to reject report");
  return res.data;
};

// ============ Billing Report Versions ============

export interface BillingReportVersionMissingRow {
  entityKey: string;
  epf: string;
  name: string;
  reason?: string;
}

export interface BillingReportVersionSummary {
  version: number;
  previousVersion: number | null;
  missingRows: BillingReportVersionMissingRow[] | null;
  totalAmount: string;
  employeeCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface BillingReportVersionRow {
  entityKey: string;
  no: number;
  epf: string;
  name: string;
  nicOrPassport: string;
  doj?: string;
  leIssuedDate?: string;
  expatOrLocal?: string;
  remark?: string;
  visaDuration?: string;
}

export interface BillingReportVersionDetail extends Omit<BillingReportVersionSummary, "missingRows"> {
  missingRows: BillingReportVersionMissingRow[];
  employeeRows: BillingReportVersionRow[];
  dependentRows: BillingReportVersionRow[];
}

export interface BillingBulkDownloadReport {
  id: string;
  divisionCode: string;
  subdivisionCode: string;
  billingCategory: "HRM" | "LEP" | "RVP" | "ONB";
  status: string;
  billingPeriod: { billingMonth: string; startDate: string; endDate: string };
  companyName: string | null;
  subdivisionName: string | null;
  approvals: BillingApprovalRecord[];
  /** Null for a report from before versioning, which exports its live transactions instead. */
  savedVersion: BillingReportVersionDetail | null;
  transactions: BillingTransaction[];
  dependentTransactions: BillingTransaction[];
}

export const getBillingBulkDownloadReports = async (params: {
  billingMonth: string;
  page: number;
  limit: number;
}): Promise<{ data: BillingBulkDownloadReport[]; pagination: { page: number; limit: number; total: number; totalPages: number } }> => {
  const searchParams = new URLSearchParams({
    billingMonth: params.billingMonth,
    page: String(params.page),
    limit: String(params.limit),
  });
  const res = await fetchData({
    endpoint: `/billing/reports/bulk-download?${searchParams.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to load billing reports");
  return { data: res.data ?? [], pagination: res.pagination };
};

export const listBillingReportVersions = async (
  reportId: string,
): Promise<{ currentVersion: number; versions: BillingReportVersionSummary[] }> => {
  const res = await fetchData({ endpoint: `/billing/reports/${reportId}/versions`, method: "GET", cache: "no-store" });
  if (!res?.success) throw new Error(res?.message ?? "Failed to load report versions");
  return res.data;
};

export const getBillingReportVersion = async (reportId: string, version: number): Promise<BillingReportVersionDetail> => {
  const res = await fetchData({ endpoint: `/billing/reports/${reportId}/versions/${version}`, method: "GET", cache: "no-store" });
  if (!res?.success) throw new Error(res?.message ?? "Failed to load report version");
  return res.data;
};

export const regenerateBillingReport = async (
  reportId: string,
): Promise<{ outcome: "UNCHANGED" | "UPDATED" | "NEW_VERSION" | "REVERTED"; report: BillingReport; missing?: BillingReportVersionMissingRow[] }> => {
  const res = await fetchData({ endpoint: `/billing/reports/${reportId}/regenerate`, method: "POST" });
  if (!res?.success) throw new Error(res?.message ?? "Failed to regenerate report");
  return res.data;
};

export const sendBillingReportVersionForApproval = async (reportId: string, reason: string): Promise<BillingReport> => {
  const res = await fetchData({
    endpoint: `/billing/reports/${reportId}/version-approval/send`,
    method: "POST",
    params: { reason },
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to send for approval");
  return res.data;
};

export const approveBillingReportVersion = async (reportId: string, notes?: string): Promise<BillingReport> => {
  const res = await fetchData({
    endpoint: `/billing/reports/${reportId}/version-approval/approve`,
    method: "POST",
    params: notes ? { notes } : {},
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to approve version");
  return res.data;
};

export const rejectBillingReportVersion = async (reportId: string, reason: string): Promise<BillingReport> => {
  const res = await fetchData({
    endpoint: `/billing/reports/${reportId}/version-approval/reject`,
    method: "POST",
    params: { reason },
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to reject version");
  return res.data;
};

// ============ Approval Templates (Super Admin) ============

export type EmployeeEventType =
  | "RENEWAL"
  | "RESTAMPING"
  | "VISA_TRANSFER"
  | "CONTRACT_UPDATE";

export interface ApprovalTemplateStep {
  id: string;
  templateId: string;
  stepOrder: number;
  roleId: string;
  canSendBack: boolean;
  role?: { id: string; name: string; displayName: string };
}

export interface ApprovalTemplate {
  id: string;
  name: string;
  eventType: EmployeeEventType;
  isActive: boolean;
  steps: ApprovalTemplateStep[];
}

export const getApprovalTemplates = async (): Promise<ApprovalTemplate[]> => {
  try {
    const res = await fetchData({
      endpoint: "/users/admin/approval-templates",
      method: "GET",
      cache: "no-store",
    });
    if (res?.success && Array.isArray(res?.data))
      return res.data as ApprovalTemplate[];
    return [];
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const getApprovalTemplateById = async (
  id: string,
): Promise<ApprovalTemplate | null> => {
  try {
    const res = await fetchData({
      endpoint: `/users/admin/approval-templates/${id}`,
      method: "GET",
      cache: "no-store",
    });
    if (res?.success && res?.data) return res.data as ApprovalTemplate;
    return null;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const createApprovalTemplate = async (payload: {
  name: string;
  eventType: EmployeeEventType;
  isActive?: boolean;
}) => {
  try {
    const res = await fetchData({
      endpoint: "/users/admin/approval-templates",
      method: "POST",
      params: payload,
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const createApprovalTemplateStep = async (payload: {
  templateId: string;
  stepOrder: number;
  roleId: string;
  canSendBack?: boolean;
}) => {
  try {
    const res = await fetchData({
      endpoint: "/users/admin/approval-template-steps",
      method: "POST",
      params: payload,
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

// ============ Candidate Approval Templates (Super Admin) ============

export type CandidateEventType =
  | "ONBOARDING"
  | "DOCUMENT_REVIEW"
  | "CONTRACT_UPDATE"
  | "PROFILE_UPDATE"
  | "RESTAMPING"
  | "LE_REAPPLY"
  | "RE_ONBOARDING";

export interface CandidateApprovalTemplateStep {
  id: string;
  templateId: string;
  stepOrder: number;
  roleId: string;
  canSendBack: boolean;
  role?: { id: string; name: string; displayName: string };
}

export interface CandidateApprovalTemplate {
  id: string;
  name: string;
  eventType: CandidateEventType;
  isActive: boolean;
  steps: CandidateApprovalTemplateStep[];
}

export const getCandidateApprovalTemplates = async (): Promise<
  CandidateApprovalTemplate[]
> => {
  try {
    const res = await fetchData({
      endpoint: "/users/admin/candidate-approval-templates",
      method: "GET",
      cache: "no-store",
    });
    if (res?.success && Array.isArray(res?.data))
      return res.data as CandidateApprovalTemplate[];
    return [];
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const getCandidateApprovalTemplateById = async (
  id: string,
): Promise<CandidateApprovalTemplate | null> => {
  try {
    const res = await fetchData({
      endpoint: `/users/admin/candidate-approval-templates/${id}`,
      method: "GET",
      cache: "no-store",
    });
    if (res?.success && res?.data) return res.data as CandidateApprovalTemplate;
    return null;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const createCandidateApprovalTemplate = async (payload: {
  name: string;
  eventType: CandidateEventType;
  isActive?: boolean;
}) => {
  try {
    const res = await fetchData({
      endpoint: "/users/admin/candidate-approval-templates",
      method: "POST",
      params: payload,
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const createCandidateApprovalTemplateStep = async (payload: {
  templateId: string;
  stepOrder: number;
  roleId: string;
  canSendBack?: boolean;
}) => {
  try {
    const res = await fetchData({
      endpoint: "/users/admin/candidate-approval-template-steps",
      method: "POST",
      params: payload,
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const generateBillingReports = async (
  billingPeriodId: string,
): Promise<{ created: number; skipped: number; message?: string }> => {
  try {
    const res = await fetchData({
      endpoint: "/billing/reports/generate",
      method: "POST",
      params: { billingPeriodId },
    });
    if (res?.data) return res.data;
    throw new Error(res?.message ?? "Failed to generate billing reports");
  } catch (error) {
    console.error(error);
    throw error;
  }
};

// ── Security Config ──────────────────────────────────────────────────────

export interface LockedAccount {
  email: string;
  ttlSeconds: number;
}

export interface ForgotPasswordCooldown {
  email: string;
  ttlSeconds: number;
}

export interface SecurityConfigPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface SecurityConfigQuery {
  search?: string;
  page?: number;
  limit?: number;
}

export interface LockedAccountsResponse {
  data: LockedAccount[];
  pagination: SecurityConfigPagination;
}

export interface ForgotPasswordCooldownsResponse {
  data: ForgotPasswordCooldown[];
  pagination: SecurityConfigPagination;
}

export const getLockedAccounts = async (
  query: SecurityConfigQuery = {},
): Promise<LockedAccountsResponse> => {
  const params = new URLSearchParams();
  if (query.search?.trim()) params.set("search", query.search.trim());
  if (query.page) params.set("page", String(query.page));
  if (query.limit) params.set("limit", String(query.limit));
  const qs = params.toString();
  const res = await fetchData({
    endpoint: `/users/admin/config/locked-accounts${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  if (res?.success) {
    return { data: res.data as LockedAccount[], pagination: res.pagination };
  }
  throw new Error(res?.message ?? "Failed to fetch locked accounts");
};

export const unlockAccount = async (email: string): Promise<void> => {
  const res = await fetchData({
    endpoint: `/users/admin/config/locked-accounts/${encodeURIComponent(email)}`,
    method: "DELETE",
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to unlock account");
};

export const getForgotPasswordCooldowns = async (
  query: SecurityConfigQuery = {},
): Promise<ForgotPasswordCooldownsResponse> => {
  const params = new URLSearchParams();
  if (query.search?.trim()) params.set("search", query.search.trim());
  if (query.page) params.set("page", String(query.page));
  if (query.limit) params.set("limit", String(query.limit));
  const qs = params.toString();
  const res = await fetchData({
    endpoint: `/users/admin/config/forgot-password-cooldowns${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  if (res?.success) {
    return { data: res.data as ForgotPasswordCooldown[], pagination: res.pagination };
  }
  throw new Error(res?.message ?? "Failed to fetch forgot-password cooldowns");
};

export const resetForgotPasswordCooldown = async (email: string): Promise<void> => {
  const res = await fetchData({
    endpoint: `/users/admin/config/forgot-password-cooldowns/${encodeURIComponent(email)}`,
    method: "DELETE",
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to reset cooldown");
};

// ============ Auto-Rejected Candidates (Super Admin) ============

export interface AutoRejectedCandidate {
  formId: string;
  candidateName: string;
  email: string | null;
  divisionCode: string | null;
  subdivisionCode: string | null;
  designation: string | null;
  employmentType: string | null;
  contactNumber: string | null;
  employeeId: string | null;
  nationality: string | null;
  status: "REJECTED" | "CANCELLED";
  rejectedAt: string | null;
}

export interface AutoRejectedCandidatesResponse {
  data: AutoRejectedCandidate[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export const reopenAutoRejectedCandidate = async (formId: string): Promise<void> => {
  const res = await fetchData({
    endpoint: `/visa/super-admin/cancelled-and-rejected-candidates/${formId}/reopen`,
    method: "POST",
  });
  if (!res?.success) {
    throw new Error(res?.message ?? "Failed to reopen form");
  }
};

// ============ Departments & Designations (Super Admin) ============

export interface Designation {
  id: string;
  title: string;
  level: "JUNIOR" | "ENTRY_MID" | "SENIOR";
  departmentId: string;
}

export interface Department {
  id: string;
  name: string;
  designations: Designation[];
}

export const getAdminDepartments = async (): Promise<Department[]> => {
  const res = await fetchData({
    endpoint: "/onboarding/division/get-department",
    method: "GET",
    cache: "no-store",
  });
  if (res?.success && Array.isArray(res?.data)) return res.data as Department[];
  return [];
};

export const createAdminDepartment = async (payload: {
  name: string;
}): Promise<Department> => {
  const res = await fetchData({
    endpoint: "/onboarding/division/departments",
    method: "POST",
    params: payload,
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to create department");
  return res.data as Department;
};

export const createAdminDesignation = async (
  departmentId: string,
  payload: { title: string; level: "JUNIOR" | "ENTRY_MID" | "SENIOR" },
): Promise<Designation> => {
  const res = await fetchData({
    endpoint: `/onboarding/division/departments/${departmentId}/designations`,
    method: "POST",
    params: payload,
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to create designation");
  return res.data as Designation;
};

export const updateAdminDesignation = async (
  id: string,
  payload: { title?: string; level?: "JUNIOR" | "ENTRY_MID" | "SENIOR" },
): Promise<Designation> => {
  const res = await fetchData({
    endpoint: `/onboarding/division/designations/${id}`,
    method: "PUT",
    params: payload,
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to update designation");
  return res.data as Designation;
};

export const deleteAdminDesignation = async (id: string): Promise<void> => {
  const res = await fetchData({
    endpoint: `/onboarding/division/designations/${id}`,
    method: "DELETE",
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to delete designation");
};

export const getAutoRejectedCandidates = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: "REJECTED" | "CANCELLED" | "ALL";
}): Promise<AutoRejectedCandidatesResponse> => {
  const searchParams = new URLSearchParams();
  if (params?.page != null) searchParams.set("page", String(params.page));
  if (params?.limit != null) searchParams.set("limit", String(params.limit));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());
  if (params?.status) searchParams.set("status", params.status);
  const query = searchParams.toString();
  const res = await fetchData({
    endpoint: `/visa/super-admin/cancelled-and-rejected-candidates${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  if (res?.success && Array.isArray(res?.data)) {
    return {
      data: res.data as AutoRejectedCandidate[],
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

// ============ Email Management ============

export interface EmailManagementCandidateResult {
  id: string;
  fullName: string;
  email: string;
  employeeNo: string | null;
  positionAppliedFor: string;
}

export interface EmailManagementEmployeeResult {
  id: string;
  fullName: string;
  email: string;
  employeeNo: string | null;
  designation: string | null;
  candidateId: string | null;
}

export interface EmailManagementSearchResponse {
  type: "candidate" | "employee";
  results: EmailManagementCandidateResult[] | EmailManagementEmployeeResult[];
}

export interface CheckEmployeeExistsResponse {
  exists: boolean;
  employee: {
    id: string;
    fullName: string;
    email: string;
    employeeNo: string | null;
  } | null;
}

export const searchEmailManagement = async (
  email: string,
  type: "candidate" | "employee",
): Promise<EmailManagementSearchResponse> => {
  const res = await fetchData({
    endpoint: `/users/admin/email-management/search?email=${encodeURIComponent(email)}&type=${type}`,
    method: "GET",
    cache: "no-store",
  });
  return res?.data ?? { type, results: [] };
};

export const checkEmployeeExistsForCandidate = async (
  email: string,
): Promise<CheckEmployeeExistsResponse> => {
  const res = await fetchData({
    endpoint: `/users/admin/email-management/check-employee?email=${encodeURIComponent(email)}`,
    method: "GET",
    cache: "no-store",
  });
  return res?.data ?? { exists: false, employee: null };
};

export const updateCandidateEmail = async (
  candidateId: string,
  newEmail: string,
  updateEmployee: boolean,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/users/admin/email-management/candidate/${candidateId}/email`,
    method: "PATCH",
    data: { newEmail, updateEmployee },
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to update email");
  return res;
};

export const updateEmployeeEmail = async (
  employeeId: string,
  newEmail: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/users/admin/email-management/employee/${employeeId}/email`,
    method: "PATCH",
    data: { newEmail },
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to update email");
  return res;
};

export const resendOfferLetter = async (
  candidateId: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/users/admin/email-management/candidate/${candidateId}/resend-offer-letter`,
    method: "POST",
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to resend offer letter");
  return res;
};

export const resendPasswordReset = async (
  email: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/users/admin/email-management/resend-password-reset`,
    method: "POST",
    data: { email },
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to send password reset");
  return res;
};

export const adminResetUserPassword = async (
  userId: string,
  newPassword: string,
  confirmPassword: string,
): Promise<{ success: boolean; message: string; data: { userId: string; email: string } }> => {
  const res = await fetchData({
    endpoint: `/users/admin/users/${userId}/reset-password`,
    method: "POST",
    data: { newPassword, confirmPassword },
  });
  if (!res?.success) throw new Error(res?.message ?? "Failed to reset password");
  return res;
};

export interface EmailUpdateHistoryItem {
  id: string;
  entityType: string;
  entityId: string;
  entityName: string;
  oldEmail: string;
  newEmail: string;
  updatedBy: string | null;
  updatedByEmail: string | null;
  createdAt: string;
}

export interface EmailUpdateHistoryResponse {
  data: EmailUpdateHistoryItem[];
  pagination: { total: number; page: number; limit: number; totalPages: number };
}

export const getEmailUpdateHistory = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  entityType?: string;
}): Promise<EmailUpdateHistoryResponse> => {
  const q = new URLSearchParams();
  if (params?.page) q.set("page", String(params.page));
  if (params?.limit) q.set("limit", String(params.limit));
  if (params?.search?.trim()) q.set("search", params.search.trim());
  if (params?.entityType) q.set("entityType", params.entityType);

  const res = await fetchData({
    endpoint: `/users/admin/email-management/history${q.toString() ? `?${q}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return {
    data: res?.data ?? [],
    pagination: res?.pagination ?? { total: 0, page: 1, limit: 20, totalPages: 0 },
  };
};

// ============ System Config (Super Admin) ============

export interface SystemConfig {
  id: string;
  key: string;
  value: string;
  updatedAt: string;
}

/** Shared request-number sequence used when generating candidate/employee request letters. */
export const getRequestNumberConfig = async (): Promise<SystemConfig | null> => {
  try {
    return await fetchData({
      endpoint: `/config/REQUEST_NUMBER`,
      method: "GET",
      cache: "no-store",
    });
  } catch (err) {
    if ((err as Error & { status?: number }).status === 404) return null;
    throw err;
  }
};

export const updateRequestNumberConfig = async (value: string): Promise<SystemConfig> => {
  return fetchData({
    endpoint: `/config/REQUEST_NUMBER`,
    method: "PUT",
    data: { value },
  });
};

/** PCEC batch counter sequence used when generating PCEC batches. */
export const getPcecBatchNumberConfig = async (): Promise<SystemConfig | null> => {
  try {
    return await fetchData({
      endpoint: `/config/PCEC_BATCH_NUMBER`,
      method: "GET",
      cache: "no-store",
    });
  } catch (err) {
    if ((err as Error & { status?: number }).status === 404) return null;
    throw err;
  }
};

export const updatePcecBatchNumberConfig = async (value: string): Promise<SystemConfig> => {
  return fetchData({
    endpoint: `/config/PCEC_BATCH_NUMBER`,
    method: "PUT",
    data: { value },
  });
};

/** Dependant PCEC batch counter sequence used when generating Dependant PCEC batches. */
export const getDependantPcecBatchNumberConfig = async (): Promise<SystemConfig | null> => {
  try {
    return await fetchData({
      endpoint: `/config/DEPENDANT_PCEC_BATCH_NUMBER`,
      method: "GET",
      cache: "no-store",
    });
  } catch (err) {
    if ((err as Error & { status?: number }).status === 404) return null;
    throw err;
  }
};

export const updateDependantPcecBatchNumberConfig = async (value: string): Promise<SystemConfig> => {
  return fetchData({
    endpoint: `/config/DEPENDANT_PCEC_BATCH_NUMBER`,
    method: "PUT",
    data: { value },
  });
};

/** Visa Cancellation batch counter sequence used when generating Visa Cancellation batches. */
export const getVisaCancellationBatchNumberConfig = async (): Promise<SystemConfig | null> => {
  try {
    return await fetchData({
      endpoint: `/config/VISA_CANCELLATION_BATCH_NUMBER`,
      method: "GET",
      cache: "no-store",
    });
  } catch (err) {
    if ((err as Error & { status?: number }).status === 404) return null;
    throw err;
  }
};

export const updateVisaCancellationBatchNumberConfig = async (value: string): Promise<SystemConfig> => {
  return fetchData({
    endpoint: `/config/VISA_CANCELLATION_BATCH_NUMBER`,
    method: "PUT",
    data: { value },
  });
};

/** Weeks before contract end that an RV extension can be requested; 0 / not set = no restriction. */
export const getRvExtensionWindowConfig = async (): Promise<SystemConfig | null> => {
  try {
    return await fetchData({
      endpoint: `/config/RV_EXTENSION_WINDOW_WEEKS`,
      method: "GET",
      cache: "no-store",
    });
  } catch (err) {
    if ((err as Error & { status?: number }).status === 404) return null;
    throw err;
  }
};

export const updateRvExtensionWindowConfig = async (value: string): Promise<SystemConfig> => {
  return fetchData({
    endpoint: `/config/RV_EXTENSION_WINDOW_WEEKS`,
    method: "PUT",
    data: { value },
  });
};

/** Months ahead an RV or contract end shows as an upcoming renewal; not set = 3 months. */
export const getRvUpcomingRenewalConfig = async (): Promise<SystemConfig | null> => {
  try {
    return await fetchData({
      endpoint: `/config/RV_UPCOMING_RENEWAL_MONTHS`,
      method: "GET",
      cache: "no-store",
    });
  } catch (err) {
    if ((err as Error & { status?: number }).status === 404) return null;
    throw err;
  }
};

export const updateRvUpcomingRenewalConfig = async (value: string): Promise<SystemConfig> => {
  return fetchData({
    endpoint: `/config/RV_UPCOMING_RENEWAL_MONTHS`,
    method: "PUT",
    data: { value },
  });
};

/** Visa length in years that has its own minimum passport validity rule. */
export type PassportValidityYears = 1 | 2 | 3 | 4;

/** Defaults (visa period + 6 months) used by the backend until a value is saved. */
export const PASSPORT_VALIDITY_DEFAULT_MONTHS: Record<PassportValidityYears, number> = {
  1: 18,
  2: 30,
  3: 42,
  4: 54,
};

/** Minimum passport validity (months) required for a visa of the given length; null = default. */
export const getPassportValidityConfig = async (
  years: PassportValidityYears,
): Promise<SystemConfig | null> => {
  try {
    return await fetchData({
      endpoint: `/config/PASSPORT_VALIDITY_MONTHS_${years}Y`, method: "GET",
      cache: "no-store",
    });
  } catch (err) {
    if ((err as Error & { status?: number }).status === 404) return null;
    throw err;
  }
};

export const updatePassportValidityConfig = async (
  years: PassportValidityYears,
  value: string,
): Promise<SystemConfig> => {
  return fetchData({
    endpoint: `/config/PASSPORT_VALIDITY_MONTHS_${years}Y`,
    method: "PUT",
    data: { value },
  });
};

/** Batch entry limit (max entries per batch, default 10). Accessible by Super Admin and Visa Team Head. */
export const getBatchEntryLimitConfig = async (): Promise<SystemConfig | null> => {
  try {
    return await fetchData({
      endpoint: `/config/BATCH_ENTRY_LIMIT`,
      method: "GET",
      cache: "no-store",
    });
  } catch (err) {
    if ((err as Error & { status?: number }).status === 404) return null;
    throw err;
  }
};

export const updateBatchEntryLimitConfig = async (value: string): Promise<SystemConfig> => {
  return fetchData({
    endpoint: `/config/BATCH_ENTRY_LIMIT`,
    method: "PUT",
    data: { value },
  });
};
