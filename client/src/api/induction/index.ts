import { BASE_URL, fetchData } from "../index";
import type {
  AvailableCalendarSlot,
  CustomReportColumn,
  InductionBlockedDate,
  InductionDashboardResponse,
  InductionHoliday,
  InductionNotificationTemplate,
  InductionRequestRow,
  InductionSettings,
  InductionSlot,
  InductionVenue,
} from "@/components/modules/induction/types";

export interface InductionPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

function toQueryString(params: Record<string, string | number | boolean | undefined>) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "" && v !== "ALL") {
      sp.set(k, String(v));
    }
  });
  const q = sp.toString();
  return q ? `?${q}` : "";
}

// ─── Settings & Setup ─────────────────────────────────────────────────────────

export const getInductionSettings = () =>
  fetchData({ endpoint: "/induction/settings", method: "GET", cache: "no-store" }) as Promise<{
    success: boolean;
    data: InductionSettings;
  }>;

export const updateInductionSettings = (data: Partial<InductionSettings>) =>
  fetchData({ endpoint: "/induction/settings", method: "PATCH", data });

export const getInductionVenues = (includeInactive = false) =>
  fetchData({
    endpoint: `/induction/venues${includeInactive ? "?includeInactive=true" : ""}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: InductionVenue[] }>;

export const createInductionVenue = (data: {
  name: string;
  description?: string;
  sortOrder?: number;
}) => fetchData({ endpoint: "/induction/venues", method: "POST", data });

export const updateInductionVenue = (
  id: string,
  data: Partial<{ name: string; description: string; isActive: boolean; sortOrder: number }>,
) => fetchData({ endpoint: `/induction/venues/${id}`, method: "PATCH", data });

export const deleteInductionVenue = (id: string) =>
  fetchData({ endpoint: `/induction/venues/${id}`, method: "DELETE" });

export const getInductionHolidays = () =>
  fetchData({ endpoint: "/induction/holidays", method: "GET", cache: "no-store" }) as Promise<{
    success: boolean;
    data: InductionHoliday[];
  }>;

export const createInductionHoliday = (data: {
  date: string;
  name: string;
  type: "PUBLIC_HOLIDAY" | "POYA_DAY" | "OTHER";
}) => fetchData({ endpoint: "/induction/holidays", method: "POST", data });

export const deleteInductionHoliday = (id: string) =>
  fetchData({ endpoint: `/induction/holidays/${id}`, method: "DELETE" });

export const getInductionBlockedDates = () =>
  fetchData({ endpoint: "/induction/blocked-dates", method: "GET", cache: "no-store" }) as Promise<{
    success: boolean;
    data: InductionBlockedDate[];
  }>;

export const blockInductionDates = (data: { dates: string[]; reason?: string }) =>
  fetchData({ endpoint: "/induction/blocked-dates", method: "POST", data });

export const unblockInductionDate = (id: string) =>
  fetchData({ endpoint: `/induction/blocked-dates/${id}`, method: "DELETE" });

export const getInductionTemplates = () =>
  fetchData({ endpoint: "/induction/templates", method: "GET", cache: "no-store" }) as Promise<{
    success: boolean;
    data: InductionNotificationTemplate[];
  }>;

export const updateInductionTemplate = (
  eventKey: string,
  data: {
    subjectTemplate: string;
    emailBodyTemplate: string;
    inAppTitleTemplate: string;
    inAppMessageTemplate: string;
    toRoles?: string[];
    ccRoles?: string[];
    toEmails?: string[];
    ccEmails?: string[];
    isActive?: boolean;
  },
) => fetchData({ endpoint: `/induction/templates/${eventKey}`, method: "PATCH", data });

export const getInductionSlots = (params?: {
  dateFrom?: string;
  dateTo?: string;
  includeInactive?: boolean;
  page?: number;
  limit?: number;
}) =>
  fetchData({
    endpoint: `/induction/slots${toQueryString(params || {})}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{
    success: boolean;
    data: InductionSlot[];
    pagination?: InductionPaginationMeta;
  }>;

export const createInductionSlots = (data: {
  dates: string[];
  timeWindows: { startTime: string; endTime: string }[];
  maxSubDivisions?: number | null;
  notes?: string;
}) => fetchData({ endpoint: "/induction/slots", method: "POST", data });

export const updateInductionSlot = (
  id: string,
  data: { maxSubDivisions?: number | null; isActive?: boolean; notes?: string },
) => fetchData({ endpoint: `/induction/slots/${id}`, method: "PATCH", data });

export const deleteInductionSlot = (id: string) =>
  fetchData({ endpoint: `/induction/slots/${id}`, method: "DELETE" });

// ─── Requests & Available Slots ───────────────────────────────────────────────

export const syncInductionsNow = () =>
  fetchData({ endpoint: "/induction/sync", method: "POST", data: {} });

export const runInductionRemindersNow = () =>
  fetchData({ endpoint: "/induction/run-reminders", method: "POST", data: {} });

export const getInductionRequests = (params?: {
  inductionType?: string;
  employeeStatus?: string;
  bookingStatus?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  employeeType?: string;
  overdueOnly?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}) =>
  fetchData({
    endpoint: `/induction/requests${toQueryString(params || {})}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{
    success: boolean;
    data: InductionRequestRow[];
    pagination?: InductionPaginationMeta;
  }>;

export const manualCreateInductionRequests = (data: {
  targetType: "EMPLOYEE" | "CANDIDATE";
  targetIds: string[];
  inductionType: "NEW_JOINER" | "REFRESHER";
  dueDate?: string;
}) => fetchData({ endpoint: "/induction/requests/manual", method: "POST", data });

export const getAvailableInductionSlots = (params?: {
  dateFrom?: string;
  dateTo?: string;
}) =>
  fetchData({
    endpoint: `/induction/calendar/available-slots${toQueryString(params || {})}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{
    success: boolean;
    data: {
      advanceBookingWindowDays: number;
      cancellationCutoffDays: number;
      holidays: Array<{ date: string; name: string; type: string }>;
      blockedDates: Array<{ date: string; reason: string | null }>;
      slots: AvailableCalendarSlot[];
    };
  }>;

// ─── Booking, Review, Reassignment, Cancellations ─────────────────────────────

export const submitInductionBooking = (data: {
  requestIds: string[];
  slotId: string;
  venueId?: string | null;
  venueName?: string;
  remark?: string;
}) => fetchData({ endpoint: "/induction/bookings", method: "POST", data });

export const reviewInductionBooking = (
  bookingId: string,
  data: {
    action: "CONFIRM" | "REJECT" | "ASSIGN_ANOTHER_SLOT";
    reason?: string;
    newSlotId?: string;
  },
) =>
  fetchData({
    endpoint: `/induction/bookings/${bookingId}/review`,
    method: "POST",
    data,
  });

export const respondToReassignment = (
  bookingId: string,
  data: {
    action: "ACCEPT" | "DECLINE_AND_REBOOK";
    newSlotId?: string;
    venueId?: string | null;
    venueName?: string;
    remark?: string;
  },
) =>
  fetchData({
    endpoint: `/induction/bookings/${bookingId}/reassignment-response`,
    method: "POST",
    data,
  });

export const cancelOrRescheduleBooking = (
  bookingId: string,
  data: {
    action:
      | "CANCEL"
      | "RESCHEDULE"
      | "REQUEST_NOT_COMPLETED_RESCHEDULE"
      | "REVIEWER_CANCEL_FOR_APPROVAL";
    reason: string;
    newSlotId?: string;
    venueId?: string | null;
    venueName?: string;
    remark?: string;
  },
) =>
  fetchData({
    endpoint: `/induction/bookings/${bookingId}/cancel-or-reschedule`,
    method: "POST",
    data,
  });

export const getPendingCancellationRequests = () =>
  fetchData({
    endpoint: "/induction/cancellations/pending",
    method: "GET",
    cache: "no-store",
  });

export const decideCancellationRequest = (
  id: string,
  data: { decision: "APPROVE" | "REJECT"; reviewNotes?: string },
) =>
  fetchData({
    endpoint: `/induction/cancellations/${id}/decide`,
    method: "POST",
    data,
  });

// ─── Follow-ups, Session Day, Acknowledgment ──────────────────────────────────

export const sendRequestToBook = (data: {
  requestIds: string[];
  recipientRoles?: ("DIVISION_ER" | "DIVISION_HEAD" | "HRBP" | "HRBP_HEAD")[];
}) =>
  fetchData({
    endpoint: "/induction/requests/request-to-book",
    method: "POST",
    data,
  });

export const sendManualInductionReminder = (data: {
  requestIds: string[];
  recipientRoles: ("DIVISION_ER" | "DIVISION_HEAD" | "HRBP" | "HRBP_HEAD")[];
  messageNote?: string;
}) =>
  fetchData({
    endpoint: "/induction/requests/manual-reminder",
    method: "POST",
    data,
  });

export const getSessionRoster = (slotId: string) =>
  fetchData({
    endpoint: `/induction/sessions/${slotId}/roster`,
    method: "GET",
    cache: "no-store",
  });

export const completeInductionSession = (
  slotId: string,
  data: {
    entries: Array<{
      requestId: string;
      attendanceStatus: "ATTENDED" | "NO_SHOW";
      completionDate?: string;
    }>;
  },
) =>
  fetchData({
    endpoint: `/induction/sessions/${slotId}/complete`,
    method: "POST",
    data,
  });

export const recordInductionAcknowledgment = (requestId: string) =>
  fetchData({
    endpoint: `/induction/requests/${requestId}/acknowledge`,
    method: "POST",
    data: {},
  });

export const getAcknowledgmentByToken = async (token: string) => {
  const res = await fetch(`${BASE_URL}/induction/acknowledge/token/${token}`, {
    method: "GET",
    cache: "no-store",
  });
  return res.json();
};

export const recordAcknowledgmentByToken = async (token: string) => {
  const res = await fetch(`${BASE_URL}/induction/acknowledge/token/${token}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  return res.json();
};

// ─── Audit, Dashboard & Reports ───────────────────────────────────────────────

export const getInductionAuditTrail = (params?: {
  requestId?: string;
  auditPage?: number;
  auditLimit?: number;
  reminderPage?: number;
  reminderLimit?: number;
}) =>
  fetchData({
    endpoint: `/induction/audit-trail${toQueryString(params || {})}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{
    success: boolean;
    data: {
      auditLogs: any[];
      reminderLogs: any[];
      auditPagination: InductionPaginationMeta;
      reminderPagination: InductionPaginationMeta;
    };
  }>;

export const getInductionDashboard = (params?: {
  period?: string;
  dateFrom?: string;
  dateTo?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  employeeType?: string;
  inductionType?: string;
  coveragePage?: number;
  coverageLimit?: number;
  refresherBucket?: "30" | "60" | "90" | "OVERDUE";
  refresherPage?: number;
  refresherLimit?: number;
}) =>
  fetchData({
    endpoint: `/induction/dashboard${toQueryString(params || {})}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: InductionDashboardResponse }>;

export const getInductionDashboardCoverage = (params?: {
  dateFrom?: string;
  dateTo?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  employeeType?: string;
  inductionType?: string;
  page?: number;
  limit?: number;
}) =>
  fetchData({
    endpoint: `/induction/dashboard/coverage${toQueryString(params || {})}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{
    success: boolean;
    data: InductionDashboardResponse["divisionCoverage"];
    pagination: InductionPaginationMeta;
  }>;

export const getUpcomingInductionRefreshers = (params?: {
  dateFrom?: string;
  dateTo?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  employeeType?: string;
  inductionType?: string;
  bucket?: "30" | "60" | "90" | "OVERDUE";
  page?: number;
  limit?: number;
}) =>
  fetchData({
    endpoint: `/induction/dashboard/upcoming-refreshers${toQueryString(params || {})}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{
    success: boolean;
    data: {
      bucket: "30" | "60" | "90" | "OVERDUE";
      counts: {
        overdueCount: number;
        due30Count: number;
        due60Count: number;
        due90Count: number;
      };
      items: any[];
      pagination: InductionPaginationMeta;
    };
  }>;

export const getInductionDashboardDrilldown = (params: {
  category: "COMPLETED" | "NOT_COMPLETED" | "OVERDUE" | "PENDING_ACK" | "SUBDIVISION";
  targetDivisionCode?: string;
  targetSubdivisionCode?: string;
  dateFrom?: string;
  dateTo?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  employeeType?: string;
  inductionType?: string;
  search?: string;
  page?: number;
  limit?: number;
}) =>
  fetchData({
    endpoint: `/induction/dashboard/drilldown${toQueryString(params)}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{
    success: boolean;
    data: InductionRequestRow[];
    pagination: InductionPaginationMeta;
  }>;

export const exportStandardInductionExcel = async (params?: {
  reportKind?: "STANDARD" | "SUBDIVISION_WISE" | "HRBP_WISE";
  divisionCode?: string;
  subdivisionCode?: string;
  inductionType?: string;
  employeeType?: string;
  employeeStatus?: string;
  dateFrom?: string;
  dateTo?: string;
}) => {
  return (await fetchData({
    endpoint: `/induction/reports/standard/export${toQueryString(params || {})}`,
    method: "GET",
    responseType: "blob",
  })) as Blob;
};

export const getCustomReportCatalog = () =>
  fetchData({
    endpoint: "/induction/reports/custom/catalog",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: CustomReportColumn[] }>;

export const runCustomInductionReport = (data: {
  columns: string[];
  filters?: Record<string, any>;
  format?: "json" | "xlsx" | "csv";
  title?: string;
  page?: number;
  limit?: number;
}) =>
  fetchData({
    endpoint: "/induction/reports/custom/run",
    method: "POST",
    data,
    responseType: data.format === "xlsx" || data.format === "csv" ? "blob" : "json",
  });

export const listSavedInductionReports = () =>
  fetchData({
    endpoint: "/induction/reports/custom/saved",
    method: "GET",
    cache: "no-store",
  });

export const saveCustomInductionReport = (data: {
  name: string;
  config: { columns: string[]; filters?: Record<string, any> };
}) =>
  fetchData({
    endpoint: "/induction/reports/custom/saved",
    method: "POST",
    data,
  });

export const deleteSavedInductionReport = (id: string) =>
  fetchData({
    endpoint: `/induction/reports/custom/saved/${id}`,
    method: "DELETE",
  });
