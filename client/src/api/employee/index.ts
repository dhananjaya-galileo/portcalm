import { fetchData, submitFormData } from "..";

export interface EmployeeListParams {
  /** Dashboard stat card + day: only the employees behind that number. */
  statsCard?: string;
  statsDate?: string;
  page?: number;
  limit?: number;
  employmentStatus?: "PROBATION" | "CONFIRMED" | "PIP";
  divisionCode?: string;
  subdivisionCode?: string;
  nationality?: string;
  departmentId?: string;
  activeCarder?: boolean;
  isExpat?: boolean;
  search?: string;
  createdFrom?: string;
  createdTo?: string;
  movementHistory?: "rejoin" | "internal_transfer" | "any";
}

export interface OrgUnitFilterOption {
  code: string;
  name: string;
}

export interface SubdivisionFilterOption extends OrgUnitFilterOption {
  divisionCode: string;
}

export interface EmployeeFilterOptions {
  divisions: OrgUnitFilterOption[];
  subdivisions: SubdivisionFilterOption[];
  nationalities: string[];
}

export interface EmployeeListResponse {
  employees: any[];
  totalCount: number;
  page: number;
  limit: number;
  totalPages: number;
}

/**
 * Fetches paginated employee list from Employee table (for Executive All Employees).
 * Requires executive or division roles.
 */
export const getEmployeeMasterDataList = async (
  params?: EmployeeListParams,
): Promise<{ success: boolean; data: EmployeeListResponse }> => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.employmentStatus)
    searchParams.set("employmentStatus", params.employmentStatus);
  if (params?.divisionCode)
    searchParams.set("divisionCode", params.divisionCode);
  if (params?.subdivisionCode)
    searchParams.set("subdivisionCode", params.subdivisionCode);
  if (params?.nationality) searchParams.set("nationality", params.nationality);
  if (params?.departmentId)
    searchParams.set("departmentId", params.departmentId);
  if (params?.activeCarder !== undefined)
    searchParams.set("activeCarder", String(params.activeCarder));
  if (params?.isExpat !== undefined)
    searchParams.set("isExpat", String(params.isExpat));
  if (params?.search) searchParams.set("search", params.search);
  if (params?.createdFrom) searchParams.set("createdFrom", params.createdFrom);
  if (params?.createdTo) searchParams.set("createdTo", params.createdTo);
  if (params?.movementHistory)
    searchParams.set("movementHistory", params.movementHistory);
  if (params?.statsCard && params.statsDate) {
    searchParams.set("statsCard", params.statsCard);
    searchParams.set("statsDate", params.statsDate);
  }

  const query = searchParams.toString();
  const endpoint = query
    ? `/employee-master-data/list?${query}`
    : "/employee-master-data/list";

  const res = await fetchData({
    endpoint,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: EmployeeListResponse };
};

/**
 * Fetches filter options (divisions, subdivisions, nationalities) for the employee list.
 */
export const getEmployeeFilterOptions = async (): Promise<{
  success: boolean;
  data: EmployeeFilterOptions;
}> => {
  const res = await fetchData({
    endpoint: "/employee-master-data/filter-options",
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: EmployeeFilterOptions };
};

/**
 * Fetches all documents for an employee by ID (with signed S3 URLs).
 * Accessible by SUPER_ADMIN, DIVISION_ER, DIVISION_HEAD, PAYROLL_ANALYST.
 */
export const getEmployeeDocumentsById = async (
  employeeId: string,
): Promise<{ success: boolean; data: { id: string; documentType: string; fileKey: string; fileUrl: string | null; uploadedAt: string }[] }> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${employeeId}/documents`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/**
 * Replaces an employee's document with a new file, keeping the same document
 * type and record. Requires Role.SUPER_ADMIN.
 */
export const replaceEmployeeDocument = async (
  employeeId: string,
  documentId: string,
  formData: FormData,
) => {
  return submitFormData({
    endpoint: `/employee-master-data/${employeeId}/documents/${documentId}`,
    method: "PUT",
    formData,
  });
};

/**
 * Fetches full employee data by ID (for View detail).
 */
export const getEmployeeById = async (
  id: string,
): Promise<{ success: boolean; data: any }> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${id}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any };
};

/**
 * Soft-deletes an employee by ID. Sets isDeleted=true and deactivates the associated user.
 * Requires Role.SUPER_ADMIN.
 */
export const deleteEmployeeById = async (
  id: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${id}`,
    method: "DELETE",
  });
  return res as { success: boolean; message: string };
};

/**
 * Updates employee master data by ID. Requires Role.SUPER_ADMIN.
 */
export const updateEmployeeById = async (
  id: string,
  data: Record<string, any>,
): Promise<{ success: boolean; message: string; data: any }> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${id}`,
    method: "PUT",
    data,
  });
  return res as { success: boolean; message: string; data: any };
};

/**
 * Submits a billing edit for approval: ONB/HRM fields to the Payroll Head, and an HR Data
 * Analyst's LEP/RVP `visas` to the Visa Team Head.
 */
export const updateEmployeeBillingData = async (
  id: string,
  data: Record<string, any>,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${id}/billing-data`,
    method: "PUT",
    data,
  });
  return res as { success: boolean; message: string };
};

export type EmployeeChangeRequestStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface EmployeeChangeRequest {
  id: string;
  changeType: string;
  approverRole: string;
  status: EmployeeChangeRequestStatus;
  payload: Record<string, unknown>;
  previousValues: Record<string, unknown> | null;
  reviewComment: string | null;
  reviewedAt: string | null;
  createdAt: string;
  employee: { id: string; fullName: string | null; employeeNo: string | null } | null;
  candidate: { id: string; fullName: string | null } | null;
  requestedBy: { id: string; name: string | null };
  reviewedBy: { id: string; name: string | null } | null;
}

/**
 * Lists change requests: those routed to the Payroll Head / Visa Team Head, own for an analyst.
 */
export const getEmployeeChangeRequests = async (params: {
  status?: "PENDING" | "REVIEWED";
  page?: number;
  limit?: number;
}) => {
  const query = new URLSearchParams();
  if (params.status) query.set("status", params.status);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const res = await fetchData({
    endpoint: `/employee-change-requests?${query.toString()}`,
    method: "GET",
  });
  return res as {
    success: boolean;
    data: EmployeeChangeRequest[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  };
};

/**
 * Approves a change request, which applies the change. Payroll Head / Visa Team Head.
 */
export const approveEmployeeChangeRequest = async (requestId: string) => {
  const res = await fetchData({
    endpoint: `/employee-change-requests/${requestId}/approve`,
    method: "POST",
    data: {},
  });
  return res as { success: boolean; message: string };
};

/**
 * Rejects a change request. Payroll Head / Visa Team Head.
 */
export const rejectEmployeeChangeRequest = async (requestId: string, comment: string) => {
  const res = await fetchData({
    endpoint: `/employee-change-requests/${requestId}/reject`,
    method: "POST",
    data: { comment },
  });
  return res as { success: boolean; message: string };
};

/**
 * Submits a candidate's LEP data edit for Visa Team Head approval. HR Data Analyst.
 */
export const submitCandidateLeHistory = async (
  candidateId: string,
  visas: {
    id: string;
    landingEndorsementType: string | null;
    landingEndorsementIssuedDate: string | null;
    passportFullName?: string;
    passportNumber?: string;
    leHistories: { id?: string; leIssueDate: string }[];
  }[],
) => {
  const res = await fetchData({
    endpoint: `/employee-change-requests/candidates/${candidateId}/le-history`,
    method: "PUT",
    data: { visas },
  });
  return res as { success: boolean; message: string };
};

export interface HealthCheckHistoryRecord {
  id: string;
  healthCheckPassedDate: string | null;
  healthCheckAppointment: string | null;
  healthCheckAppointmentTime: string | null;
  healthCheckResultStatus: string | null;
  isInitial: boolean;
}

export interface HealthCheckHistoryPayload {
  healthCheckPassedDate: string;
  healthCheckAppointment?: string;
  healthCheckAppointmentTime?: string;
  healthCheckResultStatus?: string;
}

/**
 * Lists an employee's health check history, oldest passed date first.
 * Super Admin / Payroll Analyst / Head.
 */
export const getEmployeeHealthCheckHistories = async (
  id: string,
): Promise<{ success: boolean; data: HealthCheckHistoryRecord[] }> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${id}/health-check-histories`,
    method: "GET",
  });
  return res as { success: boolean; data: HealthCheckHistoryRecord[] };
};

/**
 * Adds a health check history record to an employee. Super Admin / Payroll Analyst / Head.
 */
export const addEmployeeHealthCheckHistory = async (
  id: string,
  data: HealthCheckHistoryPayload,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${id}/health-check-histories`,
    method: "POST",
    data,
  });
  return res as { success: boolean; message: string };
};

/**
 * Replaces a health check history record of an employee. Super Admin / Payroll Analyst / Head.
 */
export const updateEmployeeHealthCheckHistory = async (
  id: string,
  historyId: string,
  data: HealthCheckHistoryPayload,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${id}/health-check-histories/${historyId}`,
    method: "PUT",
    data,
  });
  return res as { success: boolean; message: string };
};

export interface AddEmployeeRejoinPayload {
  employeeNo: string;
  rejoinDate: string;
  previousInactiveDate?: string;
  previousSubdivisionCode?: string;
  previousDesignationId?: string;
  remarks?: string;
}

export interface AddEmployeeInternalTransferPayload {
  groupDateOfJoin: string;
  transferDate: string;
  fromSubdivisionCode?: string;
  toSubdivisionCode?: string;
  fromDesignationId?: string;
  toDesignationId?: string;
  previousInactiveDate?: string;
  remarks?: string;
}

/**
 * Adds a rejoin history record to an employee. Super Admin / Payroll Analyst / Head.
 */
export const addEmployeeRejoin = async (
  id: string,
  data: AddEmployeeRejoinPayload,
): Promise<{ success: boolean; message: string; data: any }> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${id}/rejoins`,
    method: "POST",
    data,
  });
  return res as { success: boolean; message: string; data: any };
};

/**
 * Adds an internal transfer history record to an employee. Super Admin / Payroll Analyst / Head.
 */
export const addEmployeeInternalTransfer = async (
  id: string,
  data: AddEmployeeInternalTransferPayload,
): Promise<{ success: boolean; message: string; data: any }> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${id}/internal-transfers`,
    method: "POST",
    data,
  });
  return res as { success: boolean; message: string; data: any };
};

/**
 * Replaces an existing rejoin record of an employee. Super Admin / Payroll Analyst / Head.
 */
export const updateEmployeeRejoin = async (
  id: string,
  rejoinId: string,
  data: AddEmployeeRejoinPayload,
): Promise<{ success: boolean; message: string; data: any }> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${id}/rejoins/${rejoinId}`,
    method: "PUT",
    data,
  });
  return res as { success: boolean; message: string; data: any };
};

/**
 * Replaces an existing internal transfer record of an employee. Super Admin / Payroll Analyst / Head.
 */
export const updateEmployeeInternalTransfer = async (
  id: string,
  transferId: string,
  data: AddEmployeeInternalTransferPayload,
): Promise<{ success: boolean; message: string; data: any }> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${id}/internal-transfers/${transferId}`,
    method: "PUT",
    data,
  });
  return res as { success: boolean; message: string; data: any };
};

/**
 * Fetches employee master data for the logged-in employee (uses auth token / req.user.email).
 * Requires Role.EMPLOYEE or Role.SUPER_ADMIN.
 * Returns 404 if no employee record exists for the user's email.
 */
export const getEmployeeByEmail = async () => {
  try {
    const res = await fetchData({
      endpoint: "/employee-master-data/by-email",
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/**
 * Uploads documents for the logged-in employee.
 * Accepts: bankDetails, addressProof, BANK_STATEMENT, BANK_PASSBOOK, otherDocuments
 */
export const uploadEmployeeFiles = async (formData: FormData) => {
  return submitFormData({
    endpoint: "/employee-master-data/uploads",
    formData,
  });
};

/**
 * Updates the employee self-service form (bank details, health, skills, etc.).
 * Requires Role.EMPLOYEE.
 */
export const updateEmployeeForm = async (data: Record<string, any>) => {
  return fetchData({
    endpoint: "/employee-master-data/update-form",
    method: "PUT",
    data,
  });
};

/**
 * Fetches self-service requests (document uploads + profile updates) for the
 * logged-in employee, including approval status and rejection comments.
 */
export const getMySelfServiceRequests = async () => {
  return fetchData({
    endpoint: "/employee-master-data/my-self-service-requests",
    method: "GET",
    cache: "no-store",
  });
};

/**
 * Fetches events currently pending approval for the logged-in approver role
 * (Division ER / HRBP) in the employee self-service workflow.
 */
export const getSelfServiceEventsForApproval = async (
  tab: "pending" | "history" = "pending",
) => {
  return fetchData({
    endpoint: `/employee-master-data/self-service-events-for-approval?tab=${tab}`,
    method: "GET",
    cache: "no-store",
  });
};

/**
 * Approves or rejects a self-service event.
 * - REJECT requires a non-empty `comment` (backend enforces this)
 */
export const actOnSelfServiceApproval = async (
  eventId: string,
  action: "APPROVE" | "REJECT",
  comment?: string,
) => {
  return fetchData({
    endpoint: `/employee-master-data/self-service-approval/${eventId}`,
    method: "POST",
    data: { action, comment },
  });
};

export const viewSelfServiceDocumentBlob = async (
  eventId: string,
  fileKey: string,
): Promise<Blob> => {
  const q = new URLSearchParams({ fileKey }).toString();
  return fetchData({
    endpoint: `/employee-master-data/self-service-document/${eventId}?${q}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  }) as Promise<Blob>;
};

/**
 * Fetches all documents for the logged-in employee.
 * Requires Role.EMPLOYEE or Role.SUPER_ADMIN.
 */
export const getEmployeeDocuments = async () => {
  try {
    const res = await fetchData({
      endpoint: "/employee-master-data/my-documents",
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const upsertConveyanceAllowance = async (
  employeeId: string,
  amount: number,
): Promise<{ success: boolean; data: any }> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${employeeId}/allowances/conveyance`,
    method: "PUT",
    cache: "no-store",
    data: { amount },
  });
  return res as { success: boolean; data: any };
};

export type AllowanceType = "CONVEYANCE" | "ATTENDANCE" | "NIGHT_SHIFT" | "LANGUAGE";
export type VariablePayType = "INCENTIVE" | "ATTENDANCE" | "CS_BONUS" | "POSITION_BONUS";

export const upsertAllowance = async (
  employeeId: string,
  allowanceType: AllowanceType,
  amount: number,
): Promise<{ success: boolean; data: any }> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${employeeId}/allowances/${allowanceType.toLowerCase()}`,
    method: "PUT",
    cache: "no-store",
    data: { amount },
  });
  return res as { success: boolean; data: any };
};

export const upsertVariablePay = async (
  employeeId: string,
  variableType: VariablePayType,
  amount: number,
): Promise<{ success: boolean; data: any }> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${employeeId}/variable-pays/${variableType.toLowerCase()}`,
    method: "PUT",
    cache: "no-store",
    data: { amount },
  });
  return res as { success: boolean; data: any };
};

export const deleteAllowance = async (
  employeeId: string,
  allowanceType: AllowanceType,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${employeeId}/allowances/${allowanceType.toLowerCase()}`,
    method: "DELETE",
    cache: "no-store",
  });
  return res as { success: boolean; message: string };
};

export const deleteVariablePay = async (
  employeeId: string,
  variableType: VariablePayType,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/employee-master-data/${employeeId}/variable-pays/${variableType.toLowerCase()}`,
    method: "DELETE",
    cache: "no-store",
  });
  return res as { success: boolean; message: string };
};

export const recalculatePayrollForEmployee = async (
  employeeId: string,
): Promise<{ success: boolean; data: { recalculated: number } }> => {
  const res = await fetchData({
    endpoint: `/payroll/recalculate-for-employee/${employeeId}`,
    method: "POST",
    cache: "no-store",
  });
  return res as { success: boolean; data: { recalculated: number } };
};
