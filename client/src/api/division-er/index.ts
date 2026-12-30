import { fetchData, submitFormData } from "..";

export type DivisionErOfferStatus = "accept" | "pending" | "reject" | "all";

/** Division ER dashboard summary response (same shape as division head). */
export type DivisionErDashboardSummary = {
  counts: {
    total: number;
    pending: number;
    inProgress: number;
    approved: number;
    rejected: number;
    cancelled: number;
    reverted: number;
    active: number;
    activeCarder?: number;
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

export type CandidatesPaginatedParams = {
  page?: number;
  limit?: number;
  search?: string;
  type?: "all" | "local" | "expat";
  workflow?: string;
  approvedByCurrentRole?: boolean;
  returnedByCurrentRole?: boolean;
  contractStatus?: "all" | "active" | "inactive";
  activeCarder?: boolean;
  pendingAtStep?: number;
  divisionCode?: string;
  subDivisionCode?: string;
  employmentType?: string;
  formStatus?: string;
  /** ISO date-time strings — inclusive range filter on the candidate's createdAt. */
  createdFrom?: string;
  createdTo?: string;
  /** Dashboard stat card + day (YYYY-MM-DD): only the candidates behind that number. */
  statsCard?: string;
  statsDate?: string;
  /** Division filter selected on the dashboard when the card was clicked. */
  statsDivisionCode?: string;
  statsSubdivisionCode?: string;
};

export type CandidatesPaginatedResult = {
  success: boolean;
  data: Array<{
    id: string;
    employeeId: string | null;
    employeeNo: string | null;
    hrNo: string | null;
    fullName: string;
    nameWithInitials: string;
    email: string;
    contactNumber: string;
    positionAppliedFor: string;
    designation: { id: string; title: string } | null;
    workOrderResubmissions?: { id: string; status: WoResubmissionStatus; triggerAction: string }[];
    divisionCode: string;
    subdivisionCode: string | null;
    isExpat: boolean;
    nicOrPassport: string;
    commencementDate: string | null;
    contractEndDate: string | null;
    workLocation: string | null;
    createdAt: string;
    updatedAt: string;
    activeCarder: boolean | null;
    profilePhotoUrl: string | null;
    status: string | null;
    currentStepOrder: number | null;
  }>;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

/** GET paginated candidates for Division ER / Division Head with server-side search, type, workflow, and contract status filters. */
export const getDivisionErCandidatesPaginated = async (
  params: CandidatesPaginatedParams = {},
): Promise<CandidatesPaginatedResult> => {
  const query = new URLSearchParams();
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.type && params.type !== "all") query.set("type", params.type);
  if (params.workflow && params.workflow !== "all") query.set("workflow", params.workflow);
  if (params.approvedByCurrentRole) query.set("approvedByCurrentRole", "true");
  if (params.returnedByCurrentRole) query.set("returnedByCurrentRole", "true");
  if (params.contractStatus && params.contractStatus !== "all")
    query.set("contractStatus", params.contractStatus);
  if (params.activeCarder) query.set("activeCarder", "true");
  if (params.pendingAtStep !== undefined) query.set("pendingAtStep", String(params.pendingAtStep));
  if (params.divisionCode) query.set("divisionCode", params.divisionCode);
  if (params.subDivisionCode) query.set("subDivisionCode", params.subDivisionCode);
  if (params.employmentType) query.set("employmentType", params.employmentType);
  if (params.formStatus) query.set("formStatus", params.formStatus);
  if (params.createdFrom) query.set("createdFrom", params.createdFrom);
  if (params.createdTo) query.set("createdTo", params.createdTo);
  if (params.statsCard && params.statsDate) {
    query.set("statsCard", params.statsCard);
    query.set("statsDate", params.statsDate);
    if (params.statsDivisionCode)
      query.set("statsDivisionCode", params.statsDivisionCode);
    if (params.statsSubdivisionCode)
      query.set("statsSubdivisionCode", params.statsSubdivisionCode);
  }

  const res = await fetchData({
    endpoint: `/onboarding/division/candidates-paginated?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as CandidatesPaginatedResult;
};

/** GET metadata for the current user's division scope: total count, expat count, unique division codes, unique employment types. */
export const getCandidatesMetadata = async (): Promise<{
  success: boolean;
  data: {
    total: number;
    expatCount: number;
    availableDivisions: string[];
    availableEmploymentTypes: string[];
  };
}> => {
  const res = await fetchData({
    endpoint: "/onboarding/division/candidates-meta",
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** GET the current Division ER user's subdivision range (employeeNoStart, employeeNoEnd, hasRange). */
export const getMySubdivisionRange = async (): Promise<{
  success: boolean;
  data: {
    id: string;
    lobCode: string;
    lobName: string;
    employeeNoStart: number | null;
    employeeNoEnd: number | null;
    hasRange: boolean;
  };
}> => {
  const res = await fetchData({
    endpoint: "/onboarding/division/my-subdivision-range",
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** GET division ER dashboard summary (counts, recent activity). Uses same endpoint as division head; backend returns data scoped to current user. */
export const getDivisionErDashboardSummary = async () => {
  try {
    const res = await fetchData({
      endpoint: "/onboarding/division/dashboard-summary",
      method: "GET",
      cache: "no-store",
    });
    return res as {
      success: boolean;
      data: DivisionErDashboardSummary;
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export type DivisionErPeriodCounts = {
  received: number;
  activeCandidates: number;
  awaitingCorrections: number;
  inProgress: number;
};

/** Division ER dashboard stats: counts for a date, per month of a year, per year. */
export type DivisionErDashboardStats = {
  day: DivisionErPeriodCounts & { date: string };
  year: string;
  months: Array<DivisionErPeriodCounts & { month: string }>;
  years: Array<DivisionErPeriodCounts & { year: string }>;
  lastUpdated: string;
};

/** GET division ER dashboard stats. date = YYYY-MM-DD, year = YYYY; both default to today on the server. */
export const getDivisionErDashboardStats = async (params: {
  date?: string;
  year?: string;
}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  const qs = query.toString();
  const res = await fetchData({
    endpoint: `/onboarding/division/dashboard-stats${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: DivisionErDashboardStats };
};

/** GET sidebar stats for division er / division head */
export const getDivisionSidebarStats = async () => {
  try {
    const res = await fetchData({
      endpoint: "/onboarding/division/sidebar-stats",
      method: "GET",
      cache: "no-store",
    });
    return res as {
      success: boolean;
      data: {
        pendingOffers: number;
        leArrival: number;
        pendingResignationEr: number;
        pendingResignationHead: number;
        pendingDiscontinuations: number;
        pendingBehavioralIssues: number;
      };
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** GET division ER candidates by offer status. Pass status: accept | pending | reject | all (omit for all). */
export const getDivisionErCandidatesByOfferStatus = async (
  status?: DivisionErOfferStatus,
) => {
  try {
    const endpoint = status?.trim()
      ? `/onboarding/division/division-er/get-all-accepted-candidates?status=${encodeURIComponent(
        status.trim(),
      )}`
      : "/onboarding/division/division-er/get-all-accepted-candidates";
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

/** Check if a person already exists in the candidate or employee DB by email, contactNumber, nicOrPassport, or tinNumber. */
export const checkExistingRecord = async (params: {
  email?: string;
  contactNumber?: string;
  nicOrPassport?: string;
  tinNumber?: string;
}): Promise<{
  success: boolean;
  data: {
    exists: boolean;
    source: "candidate" | "employee" | null;
    fullName: string | null;
    matchedField: string | null;
    candidateId: string | null;
    divisionCode: string | null;
    isActiveStaff: boolean;
  };
}> => {
  const query = new URLSearchParams();
  if (params.email) query.set("email", params.email);
  if (params.contactNumber) query.set("contactNumber", params.contactNumber);
  if (params.nicOrPassport) query.set("nicOrPassport", params.nicOrPassport);
  if (params.tinNumber) query.set("tinNumber", params.tinNumber);

  const res = await fetchData({
    endpoint: `/onboarding/division/check-existing?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** Check if a candidate is blocked by not joined. Pass at least one of email, phoneNumber, nicOrPassport. */
export const checkCoolingPeriod = async (params: {
  email?: string;
  phoneNumber?: string;
  nicOrPassport?: string;
}): Promise<{
  success: boolean;
  data: {
    isBlocked: boolean;
    record: {
      id: string;
      blockedReason: string | null;
      blockedAt: string;
      blockedUntil: string;
    } | null;
  };
}> => {
  const query = new URLSearchParams();
  if (params.email) query.set("email", params.email);
  if (params.phoneNumber) query.set("phoneNumber", params.phoneNumber);
  if (params.nicOrPassport) query.set("nicOrPassport", params.nicOrPassport);

  const res = await fetchData({
    endpoint: `/onboarding/division/cooling-period/check?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** GET not joined records. Division ER / Division Head only. Pass activeOnly=false to include expired records. */
export const getCoolingPeriodCandidates = async (activeOnly = true) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/division/cooling-period?activeOnly=${activeOnly}`,
      method: "GET",
      cache: "no-store",
    });
    return res as {
      success: boolean;
      data: Array<{
        id: string;
        email: string | null;
        phoneNumber: string | null;
        nicOrPassport: string | null;
        isPassport: boolean | null;
        blockedReason: string | null;
        blockedAt: string;
        blockedUntil: string;
        candidateId: string | null;
        divisionCode: string | null;
        subDivisonCode: string | null;
      }>;
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Push a candidate to not joined. Division ER / Division Head only. */
export const pushToCoolingPeriod = async (
  candidateId: string,
  data: { blockedReason: string; blockedUntil?: string }
) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/division/candidates/${candidateId}/cooling-period`,
      method: "POST",
      params: data,
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Mark candidate as joined by candidateId, with the joining date. Division ER only. */
export const markAsJoined = async (candidateId: string, joiningDate: string) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/division/division-er/joined/${candidateId}`,
      method: "POST",
      params: { joiningDate },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Update the joining date of a candidate who has already been marked as joined. */
export const updateJoiningDate = async (candidateId: string, joiningDate: string) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/division/division-er/joined/${candidateId}/joining-date`,
      method: "PATCH",
      params: { joiningDate },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Get pending HCU candidates – includes slot-not-available sent back from Visa Team Head. Used by Division ER to show all candidates needing assignment or update. */
export const getPendingHcuCandidates = async () => {
  try {
    const res = await fetchData({
      endpoint: "/onboarding/division/get-pending-hcu-candidates",
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export type LeVisaIssuedCandidate = {
  id: string;
  fullName: string;
  email: string | null;
  employeeId: string | null;
  designation: { id: string; title: string } | null;
  divisionCode: string | null;
  subdivisionCode: string | null;
  hcuAppointmentConfirm: boolean | null;
  hcuSlotNotAvailable: boolean | null;
  flightNumber: string | null;
  departureDateTime: string | null;
  arrivalDateTime: string | null;
  departureLocation: string | null;
  arrivalLocation: string | null;
  arrivalDateToSriLanka: string | null;
  healthCheckAppointment: string | null;
  healthCheckAppointmentTime: string | null;
  hcuBookedAppointmentTime: string | null;
  healthCheckResultStatus: string | null;
  hcuBookingFileKey: string | null;
  flightApprovalStatus?: string | null;
  flightRejectionReason?: string | null;
  arrivalStatus?: string | null;
  hrbpConfirmed?: boolean | null;
  hrbpRejectionReason?: string | null;
  commencementDate?: string | null;
  landingEndorsementIssuedDate?: string | null;
  landingEndorsementReissuedDate?: string | null;
};

export type LeVisaIssuedEmployee = {
  id: string;
  fullName: string;
  email: string | null;
  employeeNo: string | null;
  divisionCode: string | null;
  subdivisionCode: string | null;
  hcuAppointmentConfirm: boolean | null;
  hcuSlotNotAvailable: boolean | null;
  flightNumber: string | null;
  departureDateTime: string | null;
  arrivalDateTime: string | null;
  departureLocation: string | null;
  arrivalLocation: string | null;
  healthCheckAppointment: string | null;
  healthCheckAppointmentTime: string | null;
  hcuBookedAppointmentTime: string | null;
  flightApprovalStatus?: string | null;
  flightRejectionReason?: string | null;
  arrivalStatus?: string | null;
  hrbpConfirmed?: boolean | null;
  hrbpRejectionReason?: string | null;
  commencementDate?: string | null;
  landingEndorsementIssuedDate?: string | null;
  landingEndorsementReissuedDate?: string | null;
};

/** Get LE visa issued employees – assign arrival date & health check data. Scoped to current user's division. */
export const getLeVisaIssuedEmployees = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  statusFilter?: "all" | "pending" | "booked" | "slot-not-available";
}): Promise<{
  success: boolean;
  scopeAssigned: boolean;
  employees: LeVisaIssuedEmployee[];
  statusCounts: { pending: number; booked: number; slotNotAvailable: number };
  pagination: { page: number; limit: number; totalCount: number; totalPages: number };
}> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search?.trim()) query.set("search", params.search.trim());
  if (params?.statusFilter && params.statusFilter !== "all")
    query.set("statusFilter", params.statusFilter);
  const qs = query.toString();
  const res = await fetchData({
    endpoint: `/onboarding/division/get-all-le-visa-issued-employees${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export type LeVisaIssuedDependant = {
  id: string;
  passportFullName: string;
  passportNumber: string | null;
  relationWithCandidate: string | null;
  hcuAppointmentConfirm: boolean | null;
  hcuSlotNotAvailable: boolean | null;
  flightNumber: string | null;
  departureDateTime: string | null;
  arrivalDateTime: string | null;
  departureLocation: string | null;
  arrivalLocation: string | null;
  healthCheckAppointment: string | null;
  healthCheckAppointmentTime: string | null;
  hcuBookedAppointmentTime: string | null;
  employee: {
    id: string;
    employeeNo: string | null;
    fullName: string;
    divisionCode: string | null;
    subdivisionCode: string | null;
  };
};

/** Get LE visa issued employees' dependants – assign arrival date & health check data. Scoped to current user's division. */
export const getLeVisaIssuedDependants = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  statusFilter?: "all" | "pending" | "booked" | "slot-not-available";
}): Promise<{
  success: boolean;
  scopeAssigned: boolean;
  dependants: LeVisaIssuedDependant[];
  statusCounts: { pending: number; booked: number; slotNotAvailable: number };
  pagination: { page: number; limit: number; totalCount: number; totalPages: number };
}> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search?.trim()) query.set("search", params.search.trim());
  if (params?.statusFilter && params.statusFilter !== "all")
    query.set("statusFilter", params.statusFilter);
  const qs = query.toString();
  const res = await fetchData({
    endpoint: `/onboarding/division/get-all-le-visa-issued-dependants${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** Get LE visa issued candidates – assign arrival date & health check data. Scoped to current user's division. Supports backend pagination, search, and status filter. */
export const getLeVisaIssuedCandidates = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  statusFilter?: "all" | "pending" | "booked" | "slot-not-available";
}): Promise<{
  success: boolean;
  scopeAssigned: boolean;
  candidates: LeVisaIssuedCandidate[];
  statusCounts: { pending: number; booked: number; slotNotAvailable: number };
  pagination: { page: number; limit: number; totalCount: number; totalPages: number };
}> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search?.trim()) query.set("search", params.search.trim());
  if (params?.statusFilter && params.statusFilter !== "all")
    query.set("statusFilter", params.statusFilter);
  const qs = query.toString();
  const res = await fetchData({
    endpoint: `/onboarding/division/get-all-le-visa-issued-candidates${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** Get LE completed candidates ready for HCU booking. Visa Team Head only. */
export const getLeCompletedForHcuBooking = async () => {
  const res = await fetchData({
    endpoint: "/onboarding/division/get-le-completed-for-hcu-booking",
    method: "GET",
    cache: "no-store",
  });
  return res;
};

export type HcuSlotConfirmCandidate = {
  id: string;
  employeeId?: string | null;
  employeeNo?: string | null;
  fullName?: string | null;
  nameWithInitials?: string | null;
  email?: string | null;
  contactNumber?: string | null;
  positionAppliedFor?: string | null;
  designation?: string | null;
  divisionCode?: string | null;
  subdivisionCode?: string | null;
  employmentType?: string | null;
  nationality?: string | null;
  isExpat?: boolean | null;
  entryType?: string | null;
  isLeVisaIssued?: boolean | null;
  isEntryVisaIssued?: boolean | null;
  hasPoeaApproval?: boolean | null;
  isHcuCleared?: boolean | null;
  hcuAppointmentConfirm?: boolean | null;
  arrivalDateTime?: string | null;
  departureDateTime?: string | null;
  flightNumber?: string | null;
  arrivalLocation?: string | null;
  departureLocation?: string | null;
  createdAt?: string | null;
  visaImmigration?: Array<{
    id: string;
    relationWithCandidate?: string | null;
    passportFullName?: string | null;
    passportNumber?: string | null;
    healthCheckAppointment?: string | null;
    healthCheckAppointmentTime?: string | null;
    hcuBookedAppointmentTime?: string | null;
    hcuAppointmentConfirm?: boolean | null;
    healthCheckResultStatus?: string | null;
    arrivalDateToSriLanka?: string | null;
  }>;
  documents?: Array<{ fileKey: string }>;
};

export type HcuSlotConfirmEmployee = {
  id: string;
  employeeNo?: string | null;
  fullName?: string | null;
  email?: string | null;
  divisionCode?: string | null;
  subdivisionCode?: string | null;
  hcuAppointmentConfirm?: boolean | null;
  arrivalDateTime?: string | null;
  departureDateTime?: string | null;
  flightNumber?: string | null;
  arrivalLocation?: string | null;
  departureLocation?: string | null;
  createdAt?: string | null;
  visaImmigration?: Array<{
    id: string;
    healthCheckAppointment?: string | null;
    healthCheckAppointmentTime?: string | null;
    hcuBookedAppointmentTime?: string | null;
    hcuAppointmentConfirm?: boolean | null;
  }>;
  documents?: Array<{ fileKey: string }>;
};

/** Paginated employees where Div ER has filled arrival + health check schedule. Visa Team / Head only. */
export const getEmployeesForHcuSlotConfirm = async (params: {
  page?: number;
  limit?: number;
  search?: string;
  statusFilter?: "pending" | "confirmed" | "all";
}): Promise<{
  success: boolean;
  employees: HcuSlotConfirmEmployee[];
  statusCounts: { pending: number; confirmed: number };
  pagination: { page: number; limit: number; totalCount: number; totalPages: number };
  message?: string;
}> => {
  const qs = new URLSearchParams();
  if (params.page) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.search?.trim()) qs.set("search", params.search.trim());
  if (params.statusFilter) qs.set("statusFilter", params.statusFilter);

  const res = await fetchData({
    endpoint: `/onboarding/division/get-employees-for-hcu-slot-confirm?${qs.toString()}`,
    method: "GET",
    cache: "no-store",
  });

  return {
    success: (res as any)?.success ?? false,
    employees: (res as any)?.employees ?? [],
    statusCounts: (res as any)?.statusCounts ?? { pending: 0, confirmed: 0 },
    pagination: (res as any)?.pagination ?? { page: 1, limit: 10, totalCount: 0, totalPages: 1 },
    message: (res as any)?.message,
  };
};

export type HcuSlotConfirmDependant = {
  id: string;
  passportFullName?: string | null;
  passportNumber?: string | null;
  relationWithCandidate?: string | null;
  hcuAppointmentConfirm?: boolean | null;
  arrivalDateTime?: string | null;
  healthCheckAppointment?: string | null;
  healthCheckAppointmentTime?: string | null;
  hcuBookedAppointmentTime?: string | null;
  employee?: {
    id: string;
    employeeNo?: string | null;
    fullName?: string | null;
    divisionCode?: string | null;
    subdivisionCode?: string | null;
  } | null;
  documents?: Array<{ fileKey: string }>;
};

/** Paginated employees' dependants where Div ER has filled arrival + health check schedule. Visa Team / Head only. */
export const getDependantsForHcuSlotConfirm = async (params: {
  page?: number;
  limit?: number;
  search?: string;
  statusFilter?: "pending" | "confirmed" | "all";
}): Promise<{
  success: boolean;
  dependants: HcuSlotConfirmDependant[];
  statusCounts: { pending: number; confirmed: number };
  pagination: { page: number; limit: number; totalCount: number; totalPages: number };
  message?: string;
}> => {
  const qs = new URLSearchParams();
  if (params.page) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.search?.trim()) qs.set("search", params.search.trim());
  if (params.statusFilter) qs.set("statusFilter", params.statusFilter);

  const res = await fetchData({
    endpoint: `/onboarding/division/get-dependants-for-hcu-slot-confirm?${qs.toString()}`,
    method: "GET",
    cache: "no-store",
  });

  return {
    success: (res as any)?.success ?? false,
    dependants: (res as any)?.dependants ?? [],
    statusCounts: (res as any)?.statusCounts ?? { pending: 0, confirmed: 0 },
    pagination: (res as any)?.pagination ?? { page: 1, limit: 10, totalCount: 0, totalPages: 1 },
    message: (res as any)?.message,
  };
};

/** Paginated candidates where Div ER has filled arrival + health check schedule. Visa Team / Head only. */
export const getCandidatesForHcuSlotConfirm = async (params: {
  page?: number;
  limit?: number;
  search?: string;
  statusFilter?: "pending" | "confirmed" | "all";
}): Promise<{
  success: boolean;
  candidates: HcuSlotConfirmCandidate[];
  statusCounts: { pending: number; confirmed: number };
  pagination: { page: number; limit: number; totalCount: number; totalPages: number };
  message?: string;
}> => {
  const qs = new URLSearchParams();
  if (params.page) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.search?.trim()) qs.set("search", params.search.trim());
  if (params.statusFilter) qs.set("statusFilter", params.statusFilter);

  const res = await fetchData({
    endpoint: `/onboarding/division/get-candidates-for-hcu-slot-confirm?${qs.toString()}`,
    method: "GET",
    cache: "no-store",
  });

  return {
    success: (res as { success?: boolean })?.success ?? false,
    candidates: (res as { candidates?: HcuSlotConfirmCandidate[] })?.candidates ?? [],
    statusCounts: (res as { statusCounts?: { pending: number; confirmed: number } })?.statusCounts ?? { pending: 0, confirmed: 0 },
    pagination: (res as { pagination?: { page: number; limit: number; totalCount: number; totalPages: number } })?.pagination ?? {
      page: 1,
      limit: 10,
      totalCount: 0,
      totalPages: 1,
    },
    message: (res as { message?: string })?.message,
  };
};


/** Open HCU booking document in new tab (fetches with auth, creates blob URL) */
export const openHcuBookingDocument = async (fileKey: string) => {
  try {
    const blob = (await fetchData({
      endpoint: `/file/view?key=${encodeURIComponent(fileKey)}`,
      method: "GET",
      cache: "no-store",
      responseType: "blob",
    })) as Blob;

    // Some legacy uploads were stored under .pdf keys while actual content was image.
    // Detect magic bytes and correct blob MIME so browser renders reliably.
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

/** Get candidates with HCU booking confirmed, ready for status update. */
export const getHcuStatusUpdateCandidates = async () => {
  const res = await fetchData({
    endpoint: "/onboarding/division/get-hcu-status-update-candidates",
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** GET candidates in the user's division scope who uploaded ENTRY_VISA_EMBASSY_STAMP. */
export const getCandidatesWithEntryVisaEmbassyStamp = async () => {
  const res = await fetchData({
    endpoint: "/onboarding/division/entry-visa-stamp-candidates",
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    scopeAssigned: boolean;
    candidates: Array<{
      id: string;
      employeeId: string | null;
      employeeNo: string | null;
      fullName: string;
      email: string;
      positionAppliedFor: string | null;
      designation: { id: string; title: string } | null;
    workOrderResubmissions?: { id: string; status: WoResubmissionStatus; triggerAction: string }[];
      divisionCode: string | null;
      subdivisionCode: string | null;
      isExpat: boolean;
      ownDoc: {
        id: string;
        documentType: string;
        fileName: string;
        fileKey: string;
        isApproved: boolean;
        isRejected: boolean;
        visaImmigrationId: string | null;
        uploadedAt: string;
      } | null;
      dependentDocs: Array<{
        id: string;
        documentType: string;
        fileName: string;
        fileKey: string;
        isApproved: boolean;
        isRejected: boolean;
        visaImmigrationId: string | null;
        uploadedAt: string;
        dependent: {
          id: string;
          relationWithCandidate: string | null;
          passportFullName: string | null;
        } | null;
      }>;
    }>;
  };
};

/** POST approve ENTRY_VISA_EMBASSY_STAMP for a candidate (own + dependents). */
export const approveEntryVisaEmbassyStamp = async (candidateId: string) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/entry-visa-stamp-candidates/${candidateId}/approve`,
    method: "POST",
  });
  return res as {
    success: boolean;
    message: string;
    data: { candidateId: string; updated: number };
  };
};

/** POST reject ENTRY_VISA_EMBASSY_STAMP for a candidate (own + dependents). */
export const rejectEntryVisaEmbassyStamp = async (candidateId: string) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/entry-visa-stamp-candidates/${candidateId}/reject`,
    method: "POST",
  });
  return res as {
    success: boolean;
    message: string;
    data: { candidateId: string; updated: number };
  };
};

/** Check if an employee is eligible for RV extension (within the configured weeks before RV expiry, default 6). */
export const checkExtendRvEligibility = async (
  employeeId: string,
): Promise<{
  success: boolean;
  data: { contractEndDate: string };
}> => {
  const res = await fetchData({
    endpoint: `/visa/rv-extension/${encodeURIComponent(employeeId)}/check-eligibility`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** Submit an extend RV request for an employee. */
export const submitExtendRvRequest = async (data: {
  employeeId: string;
  contractEndDate: string;
  /** Renewal length requested (1-4); the passport validity rule depends on it. */
  contractYears: number;
  residenceVisaApplicationType?: string | null;
  residenceVisaValidityPeriod?: string | null;
  residenceVisaExpiryDate?: string | null;
}): Promise<{
  success: boolean;
  data: { batchId: string; requestNo: string; itemId: string };
}> => {
  const res = await fetchData({
    endpoint: `/visa/rv-extension/submit`,
    method: "POST",
    data,
    cache: "no-store",
  });
  return res as any;
};

export type BulkSubmitExtendRvResult = {
  submittedCount: number;
  failedCount: number;
  results: { employeeId: string; success: boolean; message: string }[];
};

/** POST RV extension requests for several employees at once (max 50); failures don't stop the rest. */
export const bulkSubmitExtendRvRequests = async (
  items: { employeeId: string; contractEndDate: string; contractYears: number }[],
): Promise<BulkSubmitExtendRvResult> => {
  const res = await fetchData({
    endpoint: `/visa/rv-extension/bulk-submit`,
    method: "POST",
    data: { items },
    cache: "no-store",
  });
  return res.data;
};

/** GET HCU batches scoped to the current Division ER user's division. */
export const getDivisionHcuBatches = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: "all" | "OPEN" | "CLOSED";
}) => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search) query.set("search", params.search);
  if (params?.status) query.set("status", params.status);
  const res = await fetchData({
    endpoint: `/onboarding/division/hcu-batches?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    scopeAssigned: boolean;
    data: Array<{
      id: string;
      batchNo: string;
      batchDate: string;
      batchType: "CANDIDATE" | "EMPLOYEE";
      status: "OPEN" | "CLOSED";
      totalAmount: number;
      divisionId: string;
      division: { id: string; companyName: string; productCode: string } | null;
      _count: { items: number };
      createdAt: string;
    }>;
    pagination: {
      page: number;
      limit: number;
      totalCount: number;
      totalPages: number;
    };
  };
};

/** GET candidates/employees in an HCU batch for Division ER view. */
export const getDivisionHcuBatchCandidates = async (
  batchId: string,
  params?: {
    page?: number;
    limit?: number;
    search?: string;
    statusFilter?: "all" | "pending" | "booked" | "hcu-cleared";
  },
) => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search) query.set("search", params.search);
  if (params?.statusFilter) query.set("statusFilter", params.statusFilter);
  const res = await fetchData({
    endpoint: `/onboarding/division/hcu-batches/${batchId}/candidates?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** POST restamp passport for a specific visa immigration record. Sends multipart/form-data. */
export const submitRestamping = async (
  employeeId: string,
  visaImmigrationId: string,
  fields: {
    passportNumber: string;
    passportFullName: string;
    passportNationality: string;
    passportPlaceIssued: string;
    passportDateIssued: string;
    passportDateExpiry: string;
    passportComments?: string | null;
  },
  passportFile?: File | null,
) => {
  const formData = new FormData();
  formData.append("passportNumber", fields.passportNumber);
  formData.append("passportFullName", fields.passportFullName);
  formData.append("passportNationality", fields.passportNationality);
  formData.append("passportPlaceIssued", fields.passportPlaceIssued);
  formData.append("passportDateIssued", fields.passportDateIssued);
  formData.append("passportDateExpiry", fields.passportDateExpiry);
  if (fields.passportComments) formData.append("passportComments", fields.passportComments);
  if (passportFile) formData.append("passportDocument", passportFile);

  const res = await submitFormData({
    endpoint: `/onboarding/division/employees/${employeeId}/visa-immigration/${visaImmigrationId}/restamp`,
    formData,
    responseType: "json",
  });
  return res?.data ?? res;
};

/** POST restamp passport for a candidate's specific visa immigration record. */
export const submitCandidateRestamping = async (
  candidateId: string,
  visaImmigrationId: string,
  fields: {
    passportNumber: string;
    passportFullName: string;
    passportNationality: string;
    passportPlaceIssued: string;
    passportDateIssued: string;
    passportDateExpiry: string;
    passportComments?: string | null;
  },
  passportFile?: File | null,
) => {
  const formData = new FormData();
  formData.append("passportNumber", fields.passportNumber);
  formData.append("passportFullName", fields.passportFullName);
  formData.append("passportNationality", fields.passportNationality);
  formData.append("passportPlaceIssued", fields.passportPlaceIssued);
  formData.append("passportDateIssued", fields.passportDateIssued);
  formData.append("passportDateExpiry", fields.passportDateExpiry);
  if (fields.passportComments) formData.append("passportComments", fields.passportComments);
  if (passportFile) formData.append("passportDocument", passportFile);

  const res = await submitFormData({
    endpoint: `/onboarding/division/candidates/${candidateId}/visa-immigration/${visaImmigrationId}/restamp`,
    formData,
    responseType: "json",
  });
  return res?.data ?? res;
};

/** GET employees in an EMPLOYEE-type HCU batch. */
export const getDivisionHcuBatchEmployees = async (batchId: string) => {
  const res = await fetchData({
    endpoint: `/visa/hcu-batch/${batchId}/employees`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

// ─── Restamping types ────────────────────────────────────────────────────────

export type PreviousPassport = {
  id: string;
  passportNumber: string;
  dateIssued: string;
  dateExpiry: string;
  placeIssued: string;
  createdAt: string;
};

export type VisaImmigrationSnapshot = {
  id: string;
  relationWithCandidate: string | null;
  passportNumber: string;
  passportFullName: string;
  passportNationality: string;
  passportPlaceIssued: string;
  passportDateIssued: string;
  passportDateExpiry: string;
  passportComments: string | null;
  previousPassports: PreviousPassport[];
};

export type RestampRequest = {
  id: string;
  visaImmigrationId: string;
  // requested new passport details (staged, not yet applied to DB)
  passportNumber: string;
  passportFullName: string;
  passportNationality: string;
  passportPlaceIssued: string;
  passportDateIssued: string;
  passportDateExpiry: string;
  passportComments: string | null;
  documentFileKey: string | null;
  isApplied: boolean;
  createdAt: string;
  // current actual passport data + history
  visaImmigration: VisaImmigrationSnapshot;
};

export type ApprovalTransaction = {
  id: string;
  stepOrder: number;
  action: string;
  comment: string | null;
  actedAt: string;
  user: { name: string | null; email: string; role: string } | null;
};

export type RestampingApproval = {
  id: string;
  currentStep: number;
  status: string;
  pendingAt: {
    stepOrder: number;
    role: { name: string; displayName: string | null };
  };
  transactions: ApprovalTransaction[];
} | null;

export type RestampingEvent = {
  id: string;
  eventType: string;
  status: string;
  createdAt: string;
  employee: {
    id: string;
    fullName: string;
    employeeNo: string | null;
    divisionCode: string;
    subdivisionCode: string | null;
  };
  restampRequests: RestampRequest[];
  approval: RestampingApproval;
};

/** PUT update staged restamp request passport details (only when event is REJECTED). */
export const updateRestampRequest = async (
  eventId: string,
  requestId: string,
  payload: {
    passportNumber: string;
    passportFullName: string;
    passportNationality: string;
    passportPlaceIssued: string;
    passportDateIssued: string;
    passportDateExpiry: string;
    passportComments?: string | null;
  },
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/division/restamping-events/${eventId}/restamp-requests/${requestId}`,
    method: "PUT",
    params: payload,
  });
  return res as any;
};

/** POST reapply a rejected restamping event — resets approval to step 1. */
export const reapplyRestampingEvent = async (
  eventId: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/division/restamping-events/${eventId}/reapply`,
    method: "POST",
  });
  return res as any;
};

export type PaginationMeta = {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
};

/** GET all RESTAMPING events scoped to the division ER's division. */
export const getRestampingEvents = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{
  success: boolean;
  events: RestampingEvent[];
  scopeAssigned: boolean;
  pagination: PaginationMeta;
}> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search) query.set("search", params.search);
  const res = await fetchData({
    endpoint: `/onboarding/division/restamping-events?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export type CandidateRestampingEvent = {
  id: string;
  eventType: string;
  status: string;
  createdAt: string;
  candidate: {
    id: string;
    fullName: string;
    divisionCode: string;
    subdivisionCode: string | null;
  };
  restampRequests: RestampRequest[];
  approval: RestampingApproval;
};

/** GET all RESTAMPING events for candidates scoped to the division ER's division. */
export const getCandidateRestampingEvents = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{
  success: boolean;
  events: CandidateRestampingEvent[];
  scopeAssigned: boolean;
  pagination: PaginationMeta;
}> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search) query.set("search", params.search);
  const res = await fetchData({
    endpoint: `/onboarding/division/candidate-restamping-events?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** POST reapply a rejected candidate restamping event — resets approval to step 1. */
export const reapplyCandidateRestampingEvent = async (
  eventId: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/division/candidate-restamping-events/${eventId}/reapply`,
    method: "POST",
  });
  return res as any;
};

// ─── RV Renewal types ────────────────────────────────────────────────────────

export type PreviousResidenceVisa = {
  id: string;
  visaNumber: string;
  issuedDate: string;
  expiryDate: string;
  createdAt: string;
};

export type RenewalVisaImmigration = {
  id: string;
  relationWithCandidate: string | null;
  residenceVisaNumber: string | null;
  residenceVisaIssuedDate: string | null;
  residenceVisaExpiryDate: string | null;
  residenceVisaApplicationType: string | null;
  residenceVisaValidityPeriod: string | null;
  previousResidenceVisas: PreviousResidenceVisa[];
};

export type RenewalApproval = {
  id: string;
  currentStep: number;
  status: string;
  pendingAt: {
    stepOrder: number;
    role: { name: string; displayName: string | null };
  };
  transactions: ApprovalTransaction[];
} | null;

export type RenewalEvent = {
  id: string;
  eventType: string;
  status: string;
  createdAt: string;
  employee: {
    id: string;
    fullName: string;
    employeeNo: string | null;
    divisionCode: string;
    subdivisionCode: string | null;
    contractEndDate: string | null;
    visaImmigration: RenewalVisaImmigration[];
  };
  approval: RenewalApproval;
};

/** GET all RENEWAL events scoped to the division ER's division. */
export const getRenewalEvents = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{
  success: boolean;
  events: RenewalEvent[];
  pagination: PaginationMeta;
}> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search) query.set("search", params.search);
  const res = await fetchData({
    endpoint: `/visa/rv-renewal/events?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** POST resubmit a rejected renewal event — resets approval to step 1. */
export const reapplyRenewalEvent = async (
  eventId: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/visa/rv-renewal/events/${eventId}/resubmit`,
    method: "POST",
  });
  return res as any;
};

// ─── RV renewal tracker (Division ER / Division Head / Visa Team) ─────────────

/** Mirrors RENEWAL_STAGES in backend onboarding/utils/renewalReport.ts. */
export type RenewalTrackerStage =
  | "RV_EXPIRED"
  | "RV_EXPIRING"
  | "PENDING_DIVISION_SUBMIT"
  | "PENDING_DIVISION_HEAD"
  | "PENDING_VISA_REVIEW"
  | "PENDING_VISA_APPROVAL"
  | "PENDING_VISA_HEAD"
  | "PENDING_OTHER_APPROVAL"
  | "CORRECTION_WITH_DIVISION"
  | "PENDING_VISA_TEAM"
  | "PENDING_PCEC"
  | "PENDING_DIE"
  | "RENEWED";

export type RenewalTrackerRow = {
  employeeId: string;
  name: string;
  employeeNo: string | null;
  passportNumber: string | null;
  divisionCode: string;
  divisionName: string;
  subdivisionCode: string;
  subdivisionName: string;
  stages: RenewalTrackerStage[];
  /** Who has the renewal now, e.g. "Pending Visa Review" */
  currentWith: string | null;
  approvalStatus: string | null;
  rvNumber: string | null;
  rvExpiryDate: string | null;
  /** Negative once expired */
  daysToExpiry: number | null;
  contractEndDate: string | null;
  renewalSubmittedDate: string | null;
  pcecRequestNo: string | null;
  correctionReason: string | null;
  /** Days since the renewal last moved; null when none is in flight */
  agingDays: number | null;
  /** Why an RV extension can't be requested now; null when eligible */
  extensionBlockedReason: string | null;
};

export type RenewalTrackerResponse = {
  rows: RenewalTrackerRow[];
  totals: Record<RenewalTrackerStage, number>;
  totalEmployees: number;
  progressCounts: { all: number; upcoming: number; inProgress: number };
  /** RV or contract ending within this many months counts as upcoming (System Config) */
  upcomingMonths: number;
  filterOptions: {
    divisions: { code: string; name: string }[];
    subdivisions: { code: string; name: string; divisionCode: string }[];
  };
  pagination: { page: number; limit: number; totalCount: number; totalPages: number };
};

export type RenewalTrackerProgress = "ALL" | "UPCOMING" | "IN_PROGRESS";

/** GET upcoming / in-flight RV renewals — division roles see their division, visa roles all. */
export const getRenewalTracker = async (params: {
  page: number;
  limit: number;
  search?: string;
  stage?: RenewalTrackerStage;
  /** UPCOMING: RV / contract due within the period, no renewal running; IN_PROGRESS: raised, not completed */
  progress?: RenewalTrackerProgress;
  divisionCode?: string;
  subdivisionCode?: string;
}): Promise<RenewalTrackerResponse> => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  const res = await fetchData({
    endpoint: `/visa/rv-renewal/tracker?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res.data;
};

// ─── LE Reapply types ────────────────────────────────────────────────────────

export type LeReapplyVisaImmigration = {
  id: string;
  relationWithCandidate: string | null;
  passportFullName: string | null;
  passportNumber: string | null;
  passportNationality: string | null;
  landingEndorsementIssuedDate: string | null;
  landingEndorsementReissuedDate: string | null;
  landingEndorsementType: string | null;
  arrivalDateToSriLanka: string | null;
};

export type LeReapplyCandidate = {
  id: string;
  fullName: string;
  employeeId: string | null;
  employeeNo: string | null;
  email: string;
  contactNumber: string;
  positionAppliedFor: string;
  divisionCode: string;
  subdivisionCode: string | null;
  entryType: "LE" | "ENTRY_VISA" | "POEA" | null;
  isExpat: boolean;
  nationality: string;
  commencementDate: string;
  createdAt: string;
  visaImmigration: LeReapplyVisaImmigration[];
};

/** GET candidates eligible for LE reapply scoped to the division ER's division. */
export const getLeReapplyCandidates = async (opts?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{
  success: boolean;
  data: LeReapplyCandidate[];
  scopeAssigned: boolean;
  pagination: PaginationInfo;
}> => {
  const query = new URLSearchParams();
  if (opts?.page) query.set("page", String(opts.page));
  if (opts?.limit) query.set("limit", String(opts.limit));
  if (opts?.search) query.set("search", opts.search);
  const res = await fetchData({
    endpoint: `/onboarding/division/le-reapply-candidates?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export type LeReapplyHistoryRecord = {
  id: string;
  candidateName: string;
  email: string;
  entryType: "LE" | "ENTRY_VISA" | "POEA" | null;
  prevLeIssueDate: string | null;
  reapplyDate: string;
  divisionId: string;
  subdivisionId: string | null;
  createdAt: string;
};

export type PaginationInfo = {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
};

/** GET paginated LE reapply history scoped to the division ER's division. */
export const getLeReapplyHistory = async (opts: {
  page?: number;
  limit?: number;
}): Promise<{
  success: boolean;
  data: LeReapplyHistoryRecord[];
  pagination: PaginationInfo;
}> => {
  const query = new URLSearchParams();
  if (opts.page) query.set("page", String(opts.page));
  if (opts.limit) query.set("limit", String(opts.limit));
  const res = await fetchData({
    endpoint: `/onboarding/division/le-reapply-history?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** POST mark a candidate for LE reapply (sets landingEndorsementType = REAPPLY). */
export const markLeReapply = async (
  candidateId: string,
  newCommencementDate: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/division/le-reapply-candidates/${candidateId}/mark-reapply`,
    method: "POST",
    data: { newCommencementDate },
  });
  return res as any;
};

/** Update flight & health check for a candidate or employee. Division ER / Visa Team. */
export const updateFlightAndHealthCheck = async (
  candidateId: string,
  data: {
    flightNumber?: string | null;
    departureDateTime?: string | null;
    arrivalDateTime?: string | null;
    arrivalTime?: string | null;
    departureLocation?: string | null;
    arrivalLocation?: string | null;
    healthCheckAppointment?: string | null;
    /** Three HH:MM slots pipe-separated, e.g. "08:00|09:30|14:00". */
    healthCheckAppointmentTime?: string | null;
    healthCheckResultStatus?: string | null;
    scope?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
  },
) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/update-flight-health/${candidateId}`,
    method: "PUT",
    params: data,
  });
  return res;
};

/** Mark a candidate, employee, or dependant as Arrived in Sri Lanka. */
export const markPersonArrived = async (
  id: string,
  scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT",
  arrivalDateTime?: string,
) => {
  const res = await fetchData({
    endpoint: `/arrival-letters/arrived/${id}`,
    method: "POST",
    params: { scope, arrivalDateTime },
  });
  return res;
};

/** Mark person as Not Arrived, update revised arrival/HC details, or trigger LE reapply */
export const markPersonNotArrived = async (
  id: string,
  data: {
    revisedArrivalDateTime: string;
    revisedHealthCheckAppointment?: string;
    revisedHealthCheckAppointmentTime?: string;
    flightNumber?: string;
    arrivalTime?: string;
    departureDateTime?: string;
    departureLocation?: string;
    arrivalLocation?: string;
    scope?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
  },
) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/arrival-details/${id}/mark-not-arrived`,
    method: "POST",
    params: data,
  });
  return res;
};

/** Division Head approves arrival details */
export const approveArrivalDetails = async (
  id: string,
  scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT" = "CANDIDATE",
) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/arrival-details/${id}/approve`,
    method: "POST",
    params: { scope },
  });
  return res;
};

/** Division Head rejects arrival details with reason */
export const rejectArrivalDetails = async (
  id: string,
  reason: string,
  scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT" = "CANDIDATE",
) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/arrival-details/${id}/reject`,
    method: "POST",
    params: { reason, scope },
  });
  return res;
};

/** HRBP arrivals queue */
export const getHrbpArrivals = async (params?: { search?: string; status?: string }) => {
  const query = new URLSearchParams();
  if (params?.search?.trim()) query.set("search", params.search.trim());
  if (params?.status && params.status !== "ALL") query.set("status", params.status);
  const qs = query.toString();
  const res = await fetchData({
    endpoint: `/arrival-letters/hrbp/arrivals${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** HRBP confirms arrival */
export const confirmHrbpArrival = async (
  id: string,
  scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT" = "CANDIDATE",
) => {
  const res = await fetchData({
    endpoint: `/arrival-letters/hrbp/arrivals/${id}/confirm`,
    method: "POST",
    data: { scope },
  });
  return res;
};

/** HRBP rejects arrival with mandatory reason */
export const rejectHrbpArrival = async (
  id: string,
  reason: string,
  scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT" = "CANDIDATE",
) => {
  const res = await fetchData({
    endpoint: `/arrival-letters/hrbp/arrivals/${id}/reject`,
    method: "POST",
    data: { reason, scope },
  });
  return res;
};

/* -------------------------------------------------------------------------- */
/*                       PCEC COVER LETTER APPROVAL                           */
/* -------------------------------------------------------------------------- */

type PcecDoc = {
  id: string;
  documentType: string;
  fileName: string;
  fileKey: string;
  isApproved: boolean;
  isRejected: boolean;
  visaImmigrationId: string | null;
  uploadedAt: string;
};

export type ResubmissionStatus =
  | "NONE"
  | "PENDING_DIV_HEAD"
  | "PENDING_VISA_HEAD"
  | "REOPENED"
  | "PENDING_FINAL_DIV_HEAD"
  | "APPROVED"
  | "REJECTED";

export type PcecApprovalRecord = {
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
  resubmissionStatus?: ResubmissionStatus;
  resubmissionRequestedAt?: string | null;
  resubmissionReason?: string | null;
  resubmissionNotes?: string | null;
  candidate: {
    id: string;
    fullName: string;
    employeeId: string | null;
    employeeNo: string | null;
    positionAppliedFor: string | null;
    divisionCode: string;
    subdivisionCode: string | null;
    designation: { id: string; title: string } | null;
    workOrderResubmissions?: { id: string; status: WoResubmissionStatus; triggerAction: string }[];
    documents: PcecDoc[];
    visaImmigration: {
      id: string;
      relationWithCandidate: string | null;
      passportFullName: string | null;
      passportNumber: string | null;
      passportNationality: string | null;
      arrivalDateToSriLanka: string | null;
    }[];
  };
  isHold?:boolean;
};

/** GET PCEC cover letter approvals for the signed-in division-er's scope. */
export const getPcecApprovals = async (
  status?: "PENDING" | "APPROVED" | "REJECTED",
  page: number = 1,
  limit: number = 10,
  search?: string,
) => {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  params.set("page", String(page));
  params.set("limit", String(limit));
  if (search?.trim()) params.set("search", search.trim());
  const endpoint = `/onboarding/division/pcec-cover-letter-approvals?${params.toString()}`;
  const res = await fetchData({ endpoint, method: "GET", cache: "no-store" });
  return res as {
    success: boolean;
    scopeAssigned: boolean;
    data: PcecApprovalRecord[];
    total: number;
  };
};

/** POST approve PCEC cover letter for a candidate (marks documents isApproved). */
export const approvePcecCoverLetter = async (candidateId: string) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/pcec-cover-letter-approvals/${candidateId}/approve`,
    method: "POST",
  });
  return res as { success: boolean; message: string; data: { candidateId: string; status: string } };
};

/** POST reject PCEC cover letter for a candidate (optional notes). */
export const rejectPcecCoverLetter = async (
  candidateId: string,
  notes?: string,
) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/pcec-cover-letter-approvals/${candidateId}/reject`,
    method: "POST",
    params: { notes },
  });
  return res as { success: boolean; message: string; data: { candidateId: string; status: string } };
};

//hold
export const holdPcecCoverLetter = async (
  candidateId: string,
  notes?: string,
) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/pcec-cover-letter-approvals/${candidateId}/hold`,
    method: "POST",
    params: { notes },
  });

  return res as {
    success: boolean;
    message: string;
    data: {
      candidateId: string;
      status: string;
    };
  };
};

// Resume
export const resumePcecCoverLetter = async (
  candidateId: string,
) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/pcec-cover-letter-approvals/${candidateId}/resume`,
    method: "POST",
  });

  return res as {
    success: boolean;
    message: string;
    data: {
      candidateId: string;
      status: string;
    };
  };
};

/** Request WO Confirmation resubmission (Division ER) */
export const requestPcecResubmission = async (candidateId: string, reason: string) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/pcec-cover-letter-approvals/${candidateId}/resubmission/request`,
    method: "POST",
    data: { reason },
  });
  return res as { success: boolean; message: string; candidateId: string; resubmissionStatus: ResubmissionStatus };
};

/** Division Head review of resubmission request */
export const reviewPcecResubmissionDivHead = async (
  candidateId: string,
  action: "APPROVE" | "REJECT",
  notes?: string,
) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/pcec-cover-letter-approvals/${candidateId}/resubmission/review-div-head`,
    method: "POST",
    data: { action, notes },
  });
  return res as { success: boolean; candidateId: string; resubmissionStatus: ResubmissionStatus };
};

/** Visa Team Head review of resubmission request */
export const reviewPcecResubmissionVisaHead = async (
  candidateId: string,
  action: "APPROVE" | "REJECT",
  notes?: string,
) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/pcec-cover-letter-approvals/${candidateId}/resubmission/review-visa-head`,
    method: "POST",
    data: { action, notes },
  });
  return res as { success: boolean; candidateId: string; resubmissionStatus: ResubmissionStatus };
};

/** Division ER update info & resubmit once reopened */
export const resubmitPcecByDivisionEr = async (
  candidateId: string,
  payload: { commencementDate?: string; notes?: string },
) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/pcec-cover-letter-approvals/${candidateId}/resubmission/resubmit-er`,
    method: "POST",
    data: payload,
  });
  return res as { success: boolean; candidateId: string; resubmissionStatus: ResubmissionStatus };
};

/** Division Head final approval of resubmitted application */
export const finalApprovePcecResubmissionDivHead = async (
  candidateId: string,
  notes?: string,
) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/pcec-cover-letter-approvals/${candidateId}/resubmission/final-approve-div-head`,
    method: "POST",
    data: { notes },
  });
  return res as { success: boolean; candidateId: string; status: string; resubmissionStatus: ResubmissionStatus };
};

/* -------------------------------------------------------------------------- */
/*                    WORK ORDER RESUBMISSION (NEW TABLE)                     */
/* -------------------------------------------------------------------------- */

export type WoResubmissionStatus =
  | "PENDING_DIV_HEAD"
  | "PENDING_VISA_HEAD"
  | "READY_FOR_RESUBMISSION"
  | "RESUBMISSION_PENDING_DIV_HEAD"
  | "RESUBMISSION_PENDING_VISA_HEAD"
  | "RESUBMISSION_APPROVED"
  | "PENDING_VISA_HEAD_OVER_60"
  | "COMPLETED"
  | "REJECTED";

export interface WorkOrderResubmissionRecord {
  id: string;
  candidateId: string;
  triggerAction: "HOLD" | "REJECT";
  initiatedBy: string;
  initiatedByName?: string | null;
  initiatedRole: string;
  initiatedAt: string;
  divHeadApprovedBy?: string | null;
  divHeadApprovedName?: string | null;
  divHeadApprovedAt?: string | null;
  visaHeadApprovedBy?: string | null;
  visaHeadApprovedName?: string | null;
  visaHeadApprovedAt?: string | null;
  status: WoResubmissionStatus;
  isOver60Days: boolean;
  daysElapsed: number;
  reason?: string | null;
  notes?: string | null;
  newCommencementDate?: string | null;
  oldCoverLetterKey?: string | null;
  sourceDieBatchId?: string | null;
  targetDieBatchId?: string | null;
  leBatchId?: string | null;
  candidate: {
    id: string;
    fullName: string;
    nicOrPassport: string;
    nationality?: string | null;
    entryType?: string | null;
    divisionCode: string;
    subdivisionCode?: string | null;
    commencementDate?: string | null;
    contractEndDate?: string | null;
    designation?: { title?: string | null } | null;
  };
}

export interface MatchingOpenDieBatch {
  id: string;
  pcecRefNo: string;
  batchType: string;
  coverLetterKey?: string | null;
  entryCount: number;
  maxBatchSize: number;
  coverLetterMatches: boolean;
}

export const getWorkOrderResubmissions = async () => {
  const res = await fetchData({
    endpoint: `/onboarding/division/wo-resubmissions`,
    method: "GET",
  });
  return res as { success: boolean; data: WorkOrderResubmissionRecord[] };
};

export const reviewWorkOrderResubmission = async (
  resubmissionId: string,
  action: "APPROVE" | "REJECT",
  notes?: string,
) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/wo-resubmissions/${resubmissionId}/review`,
    method: "POST",
    data: { action, notes },
  });
  return res as { success: boolean; data: WorkOrderResubmissionRecord };
};

export const getMatchingOpenDieBatchesForResubmission = async (resubmissionId: string) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/wo-resubmissions/${resubmissionId}/open-die-batches`,
    method: "GET",
  });
  return res as { success: boolean; data: MatchingOpenDieBatch[] };
};

export const submitWoResubmissionUnder60 = async (
  resubmissionId: string,
  targetDieBatchId: string,
) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/wo-resubmissions/${resubmissionId}/submit-under-60`,
    method: "POST",
    data: { targetDieBatchId },
  });
  return res as { success: boolean; data: { resubmissionId: string; targetDieBatchId: string; status: WoResubmissionStatus } };
};

export const submitWoResubmissionOver60 = async (
  resubmissionId: string,
  payload: { newCommencementDate: string; notes?: string },
) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/wo-resubmissions/${resubmissionId}/submit-over-60`,
    method: "POST",
    data: payload,
  });
  return res as { success: boolean; data: WorkOrderResubmissionRecord };
};

export const initiateStage2WoResubmission = async (
  resubmissionId: string,
  reason: string,
) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/wo-resubmissions/${resubmissionId}/initiate`,
    method: "POST",
    data: { reason },
  });
  return res as { success: boolean; data: WorkOrderResubmissionRecord };
};

export const generateWoResubmissionOver60Letter = async (
  resubmissionId: string,
  type: "CONTRACT" | "RECOMMENDATION",
) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/wo-resubmissions/${resubmissionId}/generate-over-60-letter`,
    method: "POST",
    data: { type },
  });
  return res as { success: boolean; data: { fileKey: string; fileName: string } };
};

export const proceedWoResubmissionOver60ToLe = async (resubmissionId: string) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/wo-resubmissions/${resubmissionId}/proceed-to-le`,
    method: "POST",
  });
  return res as { success: boolean; data: WorkOrderResubmissionRecord & { leBatchNo?: string } };
};

/* -------------------------------------------------------------------------- */
/*                     LE REAPPLY APPROVAL WORKFLOW                           */
/* -------------------------------------------------------------------------- */

export interface LeReapplyRequest {
  id: string;
  eventId: string;
  newCommencementDate: string;
  contractPeriodYears: number;
  newContractEndDate: string;
  isApplied: boolean;
  createdAt: string;
}

export interface LeReapplyEvent {
  id: string;
  status: string;
  createdAt: string;
  candidate: {
    id: string;
    fullName: string;
    divisionCode: string;
    subdivisionCode: string | null;
    commencementDate: string;
    contractEndDate: string;
  };
  leReapplyRequest: LeReapplyRequest | null;
  approval: {
    id: string;
    currentStep: number;
    status: string;
    pendingAt: { stepOrder: number; role: { name: string; displayName: string | null } };
    transactions: ApprovalTransaction[];
  } | null;
}

export const submitLeReapplyForApproval = async (
  candidateId: string,
  payload: { newCommencementDate: string; contractPeriodYears: 1 | 2 | 3 },
): Promise<{ success: boolean; message: string; data: { eventId: string; totalSteps: number } }> => {
  const res = await fetchData({
    endpoint: `/onboarding/division/candidates/${candidateId}/le-reapply/submit`,
    method: "POST",
    params: payload,
  });
  return res as any;
};

export const getLeReapplyApprovalEvents = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{ success: boolean; events: LeReapplyEvent[]; pagination: PaginationMeta }> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search) query.set("search", params.search);
  const res = await fetchData({
    endpoint: `/onboarding/division/le-reapply-approval-events?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export const cancelLeReapplyEvent = async (
  eventId: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/division/le-reapply-approval-events/${eventId}/cancel`,
    method: "POST",
  });
  return res as any;
};

export const reapplyLeReapplyEvent = async (
  eventId: string,
  payload?: { newCommencementDate: string; contractPeriodYears: 1 | 2 | 3 },
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/division/le-reapply-approval-events/${eventId}/reapply`,
    method: "POST",
    params: payload,
  });
  return res as any;
};

/* -------------------------------------------------------------------------- */
/*                     RE-ONBOARDING APPROVAL WORKFLOW                        */
/* -------------------------------------------------------------------------- */

export interface ReOnboardingRequest {
  id: string;
  eventId: string;
  reason: string;
  isApplied: boolean;
  createdAt: string;
}

export interface ReOnboardingEvent {
  id: string;
  status: string;
  createdAt: string;
  candidate: {
    id: string;
    fullName: string;
    divisionCode: string;
    subdivisionCode: string | null;
    commencementDate: string | null;
    joiningDate: string | null;
  };
  reOnboardingRequest: ReOnboardingRequest | null;
  approval: {
    id: string;
    currentStep: number;
    status: string;
    pendingAt: { stepOrder: number; role: { name: string; displayName: string | null } };
    transactions: ApprovalTransaction[];
  } | null;
}

/** POST submit a re-onboarding request for a withdrawn candidate (same division/joining date). */
export const submitReOnboarding = async (
  candidateId: string,
  payload: { reason: string },
): Promise<{ success: boolean; message: string; data: { eventId: string; totalSteps: number } }> => {
  const res = await fetchData({
    endpoint: `/onboarding/division/candidates/${candidateId}/re-onboarding/submit`,
    method: "POST",
    params: payload,
  });
  return res as any;
};

/** GET re-onboarding requests submitted by the division ER's own division. */
export const getReOnboardingEvents = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{ success: boolean; events: ReOnboardingEvent[]; pagination: PaginationMeta }> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search) query.set("search", params.search);
  const res = await fetchData({
    endpoint: `/onboarding/division/re-onboarding-events?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export type PoliceClearanceDocInfo = {
  id: string;
  fileName: string;
  fileKey: string;
  isApproved: boolean;
  isRejected: boolean;
  notes: string | null;
  uploadedAt: string;
  approvedBy: string | null;
  approvedAt: string | null;
};

export type PoliceClearanceDocuments = {
  candidateId: string;
  fullName: string;
  self: { document: PoliceClearanceDocInfo | null };
  dependents: Array<{
    visaImmigrationId: string;
    name: string;
    relation: string | null;
    document: PoliceClearanceDocInfo | null;
  }>;
};

export type PoliceClearanceCandidate = {
  id: string;
  employeeId: string | null;
  employeeNo: string | null;
  hrNo: string | null;
  fullName: string;
  email: string;
  contactNumber: string | null;
  positionAppliedFor: string | null;
  designation: { id: string; title: string } | null;
  divisionCode: string | null;
  subdivisionCode: string | null;
  isExpat: boolean;
  nicOrPassport: string | null;
  nationality: string | null;
  commencementDate: string | null;
  policeClearanceCertificate: boolean | null;
  createdAt: string;
  mainMissingClearance: boolean;
  mainClearanceStatus: "MISSING" | "REJECTED" | "PENDING" | "APPROVED";
  dependentsMissingClearance: Array<{
    id: string;
    name: string;
    relation: string | null;
    status: "MISSING" | "REJECTED" | "PENDING" | "APPROVED";
  }>;
  dependentsClearance: Array<{
    id: string;
    name: string;
    relation: string | null;
    status: "MISSING" | "REJECTED" | "PENDING" | "APPROVED";
  }>;
};

/** GET police clearance documents for a specific candidate (self + dependents). */
export const getPoliceClearanceDocs = async (candidateId: string) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/police-clearance/${candidateId}/documents`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: PoliceClearanceDocuments };
};

/** POST upload a police clearance document for a candidate or dependent. */
export const uploadPoliceClearanceDoc = async (
  candidateId: string,
  file: File,
  visaImmigrationId?: string,
) => {
  const formData = new FormData();
  formData.append("file", file);
  if (visaImmigrationId) formData.append("visaImmigrationId", visaImmigrationId);
  const res = await submitFormData({
    endpoint: `/onboarding/division/police-clearance/${candidateId}/upload`,
    formData,
  });
  return res as { data: { success: boolean; message: string }; status: number };
};

/** POST approve a police clearance document. */
export const approvePoliceClearanceDoc = async (documentId: string) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/police-clearance/documents/${documentId}/approve`,
    method: "POST",
  });
  return res as { success: boolean; message: string };
};

/** POST reject a police clearance document (optionally with notes). */
export const rejectPoliceClearanceDoc = async (documentId: string, notes?: string) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/police-clearance/documents/${documentId}/reject`,
    method: "POST",
    params: { notes },
  });
  return res as { success: boolean; message: string };
};

/** GET candidates in this division who are missing (or have approved) police clearance. */
export const getPoliceClearanceCandidates = async (
  page: number = 1,
  limit: number = 10,
  search?: string,
  status: "missing" | "approved" = "missing",
) => {
  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("limit", String(limit));
  params.set("status", status);
  if (search?.trim()) params.set("search", search.trim());
  const res = await fetchData({
    endpoint: `/onboarding/division/police-clearance-candidates?${params.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as {
    success: boolean;
    scopeAssigned: boolean;
    data: PoliceClearanceCandidate[];
    total: number;
  };
};
