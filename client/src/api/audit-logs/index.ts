import { fetchData } from "..";

export interface DeviceInfo {
  browser?: string;
  browserVersion?: string;
  os?: string;
  osVersion?: string;
  deviceType?: string;
  deviceVendor?: string;
  deviceModel?: string;
}

export interface LocationInfo {
  country?: string;
  region?: string;
  city?: string;
  timezone?: string;
  ll?: [number, number];
}

export interface AuditLog {
  _id: string;
  userId: string | null;
  userEmail: string | null;
  role: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  before: Record<string, any> | null;
  after: Record<string, any> | null;
  ipAddress: string | null;
  userAgent: string | null;
  requestPath: string | null;
  method: string | null;
  deviceInfo?: DeviceInfo | null;
  location?: LocationInfo | null;
  createdAt: string;
  resolvedUser?: { name: string | null; email: string } | null;
  resolvedCandidate?: { id: string; name: string; type: string; status: string } | null;
}

export interface AuditLogPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface AuditLogStats {
  totalCount: number;
  todayCount: number;
  byAction: Record<string, number>;
  byEntity: Record<string, number>;
}

export interface AuditLogFilters {
  page?: number;
  limit?: number;
  search?: string;
  entity?: string;
  action?: string;
  role?: string;
  userEmail?: string;
  startDate?: string;
  endDate?: string;
}

export const getAuditLogs = async (
  filters: AuditLogFilters = {}
): Promise<{ data: AuditLog[]; pagination: AuditLogPagination } | null> => {
  const params = new URLSearchParams();
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  if (filters.entity) params.set("entity", filters.entity);
  if (filters.action) params.set("action", filters.action);
  if (filters.role) params.set("role", filters.role);
  if (filters.userEmail?.trim()) params.set("userEmail", filters.userEmail.trim());
  if (filters.startDate) params.set("startDate", filters.startDate);
  if (filters.endDate) params.set("endDate", filters.endDate);

  const query = params.toString();
  const res = await fetchData({
    endpoint: `/audit-logs${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });

  if (res?.success) return { data: res.data, pagination: res.pagination };
  return null;
};

export const getAuditStats = async (
  filters: { startDate?: string; endDate?: string } = {}
): Promise<AuditLogStats | null> => {
  const params = new URLSearchParams();
  if (filters.startDate) params.set("startDate", filters.startDate);
  if (filters.endDate) params.set("endDate", filters.endDate);

  const query = params.toString();
  const res = await fetchData({
    endpoint: `/audit-logs/stats${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  if (res?.success) return res.data as AuditLogStats;
  return null;
};

export const getAuditLogEmails = async (search?: string): Promise<string[]> => {
  const params = new URLSearchParams();
  if (search?.trim()) params.set("search", search.trim());
  const query = params.toString();
  const res = await fetchData({
    endpoint: `/audit-logs/emails${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  if (res?.success) return res.data as string[];
  return [];
};

// ─── User Timeline ────────────────────────────────────────────────────────────

export interface TimelineUser {
  id: string;
  email: string;
  name: string | null;
  role: string;
  isActive: boolean;
  createdAt: string;
}

export interface TimelineCandidate {
  id: string;
  fullName: string;
  email: string;
  positionAppliedFor: string;
  divisionCode: string;
  commencementDate: string;
}

export interface ApprovalTransaction {
  id: string;
  formId: string;
  stepOrder: number;
  stepRole: string | null;
  stepDetails: { stepOrder: number; role: string; conditionField: string | null; conditionValue: string | null } | null;
  action: string;
  actedBy: string;
  actedByUser: { id: string; name: string | null; email: string; role: string } | null;
  comment: string | null;
  actedAt: string;
  form: {
    id: string;
    candidateName: string;
    candidateType: string;
    status: string;
    workflow: {
      steps: { stepOrder: number; role: string; conditionField: string | null; conditionValue: string | null }[];
    };
  } | null;
  candidate: { id: string; email: string; positionAppliedFor: string } | null;
}

export interface PcecCoverLetterApproval {
  id: string;
  candidateId: string;
  divisionCode: string;
  subdivisionCode: string | null;
  uploadedAt: string;
  expiresAt: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedBy: string | null;
  reviewedAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  // included when fetched for a reviewer (non-candidate)
  candidate?: {
    id: string;
    fullName: string;
    email: string;
    positionAppliedFor: string;
  };
}

export interface TransferApprovalTransaction {
  id: string;
  transferRequestId: string;
  stepOrder: number;
  role: string;
  action: string;
  actedBy: string;
  comment: string | null;
  actedAt: string;
  actedByUser: { id: string; name: string | null; email: string; role: string } | null;
}

export interface TransferApproval {
  id: string;
  employeeId: string;
  fromSubdivisionCode: string;
  toSubdivisionCode: string;
  status: string;
  transferDate: string | null;
  transferLetterUrl: string | null;
  remarks: string | null;
  createdAt: string;
  // candidate/employee view — includes nested transactions
  transactions?: TransferApprovalTransaction[];
  // reviewer view — includes transfer request info + enriched candidate
  transferRequest?: {
    id: string;
    employeeId: string;
    fromSubdivisionCode: string;
    toSubdivisionCode: string;
    status: string;
    transferDate: string | null;
  };
  candidate?: { id: string; fullName: string; email: string; positionAppliedFor: string } | null;
}

// Payroll approval — used for both views:
// - Employee/candidate view: item is a PayrollCycle with nested approvals[]
// - Approver view: item is a PayrollApproval with a nested cycle
export interface PayrollApprovalEntry {
  id: string;
  action?: string;          // approver view
  stage?: string;           // approver view — the cycle stage at which action was taken
  actorId?: string;         // approver view
  comment?: string | null;
  createdAt: string;
  // approver view
  cycle?: {
    id: string;
    month: number;
    year: number;
    subdivisionCode: string;
    status: string;
  };
  // employee/candidate view (this IS the cycle)
  month?: number;
  year?: number;
  subdivisionCode?: string;
  status?: string;
  approvals?: {
    id: string;
    stage: string;
    action: string;
    actorId: string;
    comment: string | null;
    createdAt: string;
  }[];
}

export interface PettyCashApprovalEntry {
  id: string;
  pettyCashId: string;
  level: number;
  role: string;
  status: string;
  approvedBy: string | null;
  approvedAt: string | null;
  rejectedBy: string | null;
  rejectedAt: string | null;
  remarks: string | null;
  createdAt: string;
  updatedAt: string;
  pettyCash: {
    id: string;
    pettyCashRefNo: string;
    workOrderType: string;
    amountUsd: string;
    amountLkr: string;
    status: string;
  };
}

export interface EmployeeApprovalTransactionEntry {
  id: string;
  approvalId: string;
  stepOrder: number;
  userId: string;
  action: string;
  actedBy: string;
  comment: string | null;
  actedAt: string;
  user: { id: string; name: string | null; email: string; role: string } | null;
  approval: {
    event: { id: string; eventType: string; status: string; employeeId: string };
  };
  candidate?: { id: string; fullName: string; email: string; positionAppliedFor: string } | null;
}

export interface CandidateApprovalTransactionEntry {
  id: string;
  approvalId: string;
  stepOrder: number;
  userId: string;
  action: string;
  actedBy: string;
  comment: string | null;
  actedAt: string;
  user: { id: string; name: string | null; email: string; role: string } | null;
  approval: {
    event: { id: string; eventType: string; status: string; candidateId: string };
  };
  candidate?: { id: string; fullName: string; email: string; positionAppliedFor: string } | null;
}

export interface PettyCashAuditLog {
  id: string;
  entity: string;
  entityId: string;
  action: string;
  actor: string;
  metadata: Record<string, any> | null;
  createdAt: string;
}

export interface UserTimeline {
  user: TimelineUser;
  candidate: TimelineCandidate | null;
  auditLogs: AuditLog[];
  approvalTransactions: ApprovalTransaction[];
  employeeApprovalTransactions: EmployeeApprovalTransactionEntry[];
  candidateApprovalTransactions: CandidateApprovalTransactionEntry[];
  transferApprovals: TransferApproval[];
  payrollApprovals: PayrollApprovalEntry[];
  pettyCashAuditLogs: PettyCashAuditLog[];
  pettyCashApprovals: PettyCashApprovalEntry[];
  pcecCoverLetterApprovals: PcecCoverLetterApproval[];
}

export const getUserTimeline = async (email: string): Promise<UserTimeline | null> => {
  const params = new URLSearchParams({ email });
  const res = await fetchData({
    endpoint: `/audit-logs/user-timeline?${params.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  if (res?.success) return res.data as UserTimeline;
  return null;
};

// ─── Last Logins ─────────────────────────────────────────────────────────────

export interface LastLoginUser {
  id: string;
  name: string | null;
  email: string;
  role: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface LastLoginFilters {
  page?: number;
  limit?: number;
  search?: string;
  role?: string;
}

export const getLastLogins = async (
  filters: LastLoginFilters = {}
): Promise<{ data: LastLoginUser[]; pagination: AuditLogPagination } | null> => {
  const params = new URLSearchParams();
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  if (filters.role) params.set("role", filters.role);

  const query = params.toString();
  const res = await fetchData({
    endpoint: `/audit-logs/last-logins${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });

  if (res?.success) return { data: res.data, pagination: res.pagination };
  return null;
};

// ─── Login History ───────────────────────────────────────────────────────────

export interface LoginHistoryEntry {
  id: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

export const getLoginHistory = async (
  userId: string,
  filters: { page?: number; limit?: number } = {}
): Promise<{ data: LoginHistoryEntry[]; pagination: AuditLogPagination } | null> => {
  const params = new URLSearchParams({ userId });
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));

  const res = await fetchData({
    endpoint: `/audit-logs/login-history?${params.toString()}`,
    method: "GET",
    cache: "no-store",
  });

  if (res?.success) return { data: res.data, pagination: res.pagination };
  return null;
};

// ─── Billing Audit Logs ──────────────────────────────────────────────────────

export interface BillingAuditLog {
  _id: string;
  userId: string | null;
  userEmail: string | null;
  role: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  billingPeriodId: string | null;
  divisionCode: string | null;
  subdivisionCode: string | null;
  billingCategory: string | null;
  entityEmail: string | null;
  candidateId: string | null;
  employeeId: string | null;
  amount: number | null;
  before: Record<string, any> | null;
  after: Record<string, any> | null;
  ipAddress: string | null;
  requestPath: string | null;
  method: string | null;
  createdAt: string;
}

export interface BillingAuditLogFilters {
  page?: number;
  limit?: number;
  search?: string;
  action?: string;
  entity?: string;
  billingPeriodId?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  billingCategory?: string;
  startDate?: string;
  endDate?: string;
}

export interface BillingAuditLogStats {
  totalCount: number;
  todayCount: number;
  byAction: { _id: string; count: number }[];
}

export const getBillingAuditLogs = async (
  filters: BillingAuditLogFilters = {}
): Promise<{ data: BillingAuditLog[]; pagination: AuditLogPagination } | null> => {
  const params = new URLSearchParams();
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  if (filters.action) params.set("action", filters.action);
  if (filters.entity) params.set("entity", filters.entity);
  if (filters.billingPeriodId) params.set("billingPeriodId", filters.billingPeriodId);
  if (filters.divisionCode) params.set("divisionCode", filters.divisionCode);
  if (filters.subdivisionCode) params.set("subdivisionCode", filters.subdivisionCode);
  if (filters.billingCategory) params.set("billingCategory", filters.billingCategory);
  if (filters.startDate) params.set("startDate", filters.startDate);
  if (filters.endDate) params.set("endDate", filters.endDate);

  const query = params.toString();
  const res = await fetchData({
    endpoint: `/billing/audit-logs${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });

  if (res?.success) return { data: res.data, pagination: res.pagination };
  return null;
};

export const getBillingAuditStats = async (
  filters: { startDate?: string; endDate?: string } = {}
): Promise<BillingAuditLogStats | null> => {
  const params = new URLSearchParams();
  if (filters.startDate) params.set("startDate", filters.startDate);
  if (filters.endDate) params.set("endDate", filters.endDate);

  const query = params.toString();
  const res = await fetchData({
    endpoint: `/billing/audit-logs/stats${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  if (res?.success) return res.data as BillingAuditLogStats;
  return null;
};

export interface BillingSnapshotRowsFilters {
  tab: "employee" | "dependents";
  page?: number;
  limit?: number;
}

export const getBillingReportSnapshotRows = async (
  logId: string,
  filters: BillingSnapshotRowsFilters
): Promise<{ data: any[]; pagination: AuditLogPagination } | null> => {
  const params = new URLSearchParams();
  params.set("tab", filters.tab);
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));

  const res = await fetchData({
    endpoint: `/billing/audit-logs/${logId}/report-snapshot-rows?${params.toString()}`,
    method: "GET",
    cache: "no-store",
  });

  if (res?.success) return { data: res.data, pagination: res.pagination };
  return null;
};

export const getAuditLogById = async (id: string): Promise<AuditLog | null> => {
  const res = await fetchData({
    endpoint: `/audit-logs/${id}`,
    method: "GET",
    cache: "no-store",
  });
  if (res?.success) return res.data as AuditLog;
  return null;
};

export interface EmailLogEvent {
  date: string;
  email: string;
  event: string;
  from?: string;
  ip?: string;
  link?: string;
  messageId: string;
  reason?: string;
  subject?: string;
  tag?: string;
  templateId?: number;
}

export interface EmailLogFilters {
  offset?: number;
  limit?: number;
  email?: string;
  event?: string;
  startDate?: string;
  endDate?: string;
}

export const getEmailLogs = async (
  filters: EmailLogFilters = {}
): Promise<{ data: EmailLogEvent[]; pagination: { limit: number; nextOffset: number; hasMore: boolean } } | null> => {
  const params = new URLSearchParams();
  if (filters.offset) params.set("offset", String(filters.offset));
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.email?.trim()) params.set("email", filters.email.trim());
  if (filters.event) params.set("event", filters.event);
  if (filters.startDate) params.set("startDate", filters.startDate);
  if (filters.endDate) params.set("endDate", filters.endDate);

  const query = params.toString();
  const res = await fetchData({
    endpoint: `/audit-logs/email-logs${query ? `?${query}` : ""}`,
    method: "GET",
    cache: "no-store",
  });

  if (res?.success) return { data: res.data, pagination: res.pagination };
  return null;
};

export interface EmailLogContentEvent {
  name: string;
  time: string;
}

export interface EmailLogContent {
  attachmentCount: number;
  body: string;
  date: string;
  email: string;
  events: EmailLogContentEvent[];
  subject: string;
  templateId?: number;
}

export const getEmailLogContent = async (messageId: string): Promise<EmailLogContent | null> => {
  const res = await fetchData({
    endpoint: `/audit-logs/email-logs/${encodeURIComponent(messageId)}/content`,
    method: "GET",
    cache: "no-store",
  });
  if (res?.success) return res.data as EmailLogContent;
  return null;
};
