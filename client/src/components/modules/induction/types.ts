export type InductionType = "NEW_JOINER" | "REFRESHER";
export type InductionEmployeeStatus = "NOT_COMPLETED" | "COMPLETED";
export type InductionBookingStatus =
  | "NOT_BOOKED"
  | "BOOKING_REQUESTED"
  | "PENDING_CONFIRMATION"
  | "CONFIRMED"
  | "REASSIGNED"
  | "PENDING_CANCELLATION_APPROVAL";
export type InductionAcknowledgmentStatus =
  | "NOT_APPLICABLE"
  | "PENDING"
  | "ACKNOWLEDGED";

export interface InductionSettings {
  id: string;
  requireReviewerApproval: boolean;
  requireEmployeeAcknowledgment: boolean;
  slotSharingEnabled: boolean;
  defaultMaxSubDivisionsPerSlot: number;
  advanceBookingWindowDays: number;
  cancellationCutoffDays: number;
  day2ReminderWorkingDays: number;
  day5EscalationWorkingDays: number;
  weeklyReminderIntervalDays: number;
  reassignmentResponseWorkingDays: number;
  refresherPeriodMonths: number;
}

export interface InductionVenue {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
}

export interface InductionHoliday {
  id: string;
  date: string;
  name: string;
  type: "PUBLIC_HOLIDAY" | "POYA_DAY" | "OTHER";
}

export interface InductionBlockedDate {
  id: string;
  date: string;
  reason: string | null;
}

export interface InductionNotificationTemplate {
  id: string;
  eventKey: string;
  label: string;
  subjectTemplate: string;
  emailBodyTemplate: string;
  inAppTitleTemplate: string;
  inAppMessageTemplate: string;
  toRoles: string[];
  ccRoles: string[];
  toEmails: string[];
  ccEmails: string[];
  isActive: boolean;
}

export interface InductionSlot {
  id: string;
  slotDate: string;
  startTime: string;
  endTime: string;
  maxSubDivisions: number | null;
  isActive: boolean;
  isSessionCompleted: boolean;
  notes: string | null;
  bookings?: Array<{
    id: string;
    divisionCode: string;
    subdivisionCode: string;
    status: InductionBookingStatus;
    venueName: string;
    _count: { requests: number };
  }>;
}

export interface AvailableCalendarSlot {
  id: string;
  slotDate: string;
  startTime: string;
  endTime: string;
  isAvailable: boolean;
  remainingSubDivisions: number;
  maxSubDivisions: number;
  bookedByMyTeam: boolean;
  blockedReason: string | null;
  holidayName: string | null;
  occupiedSubDivisionsCount?: number;
}

export interface InductionRequestRow {
  id: string;
  candidateId: string | null;
  employeeId: string | null;
  inductionType: InductionType;
  isExpat: boolean;
  divisionCode: string;
  subdivisionCode: string | null;
  divisionName: string;
  subdivisionName: string;
  hrbpName: string;
  hrbpHeadName: string;
  employeeName: string;
  email: string;
  contactNumber: string;
  employeeNo: string | null;
  employeeIdCode: string | null;
  nicOrPassport: string;
  nationality: string;
  joiningDate: string | null;
  designation: string;
  department: string;
  localOrExpat: "Local" | "Expat";
  triggerDate: string;
  dueDate: string;
  employeeStatus: InductionEmployeeStatus;
  bookingStatus: InductionBookingStatus;
  isOverdue: boolean;
  bookingId: string | null;
  booking: {
    id: string;
    slotId: string;
    divisionCode: string;
    subdivisionCode: string;
    venueId: string | null;
    venueName: string;
    remark: string | null;
    status: InductionBookingStatus;
    reviewerReason: string | null;
    reassignmentDeadline: string | null;
    slot: {
      id: string;
      slotDate: string;
      startTime: string;
      endTime: string;
    };
    cancellationRequests?: Array<{
      id: string;
      type: string;
      status: string;
      reason: string;
    }>;
  } | null;
  proposedSlot: {
    id: string;
    slotDate: string;
    startTime: string;
    endTime: string;
  } | null;
  attendanceStatus: "ATTENDED" | "NO_SHOW" | null;
  completionDate: string | null;
  acknowledgmentStatus: InductionAcknowledgmentStatus;
  acknowledgedAt: string | null;
  acknowledgedOnBehalf: boolean;
  lastReminderAt: string | null;
  lastReminderType: string | null;
}

export interface InductionDashboardResponse {
  summary: {
    completedTotal: number;
    completedLocal: number;
    completedExpat: number;
    toBeCompletedTotal: number;
    toBeCompletedLocal: number;
    toBeCompletedExpat: number;
    overdueTotal: number;
    pendingAcknowledgmentCount: number;
  };
  divisionCoverage: Array<{
    divisionCode: string;
    divisionName: string;
    subdivisionCode: string;
    subdivisionName: string;
    localDone: number;
    expatDone: number;
    completedTotal: number;
    localPending: number;
    expatPending: number;
    toBeCompleted: number;
    overdue: number;
    completionPercent: number;
    status: "All completed" | "Pending";
  }>;
  divisionCoveragePagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  trend: Array<{
    bucket: string;
    local: number;
    expat: number;
    total: number;
  }>;
  filterOptions: {
    divisions: Array<{ code: string; name: string }>;
    subdivisions: Array<{ code: string; name: string; divisionCode: string }>;
  };
  upcomingRefreshers: {
    overdueCount: number;
    due30Count: number;
    due60Count: number;
    due90Count: number;
    activeBucket: "30" | "60" | "90" | "OVERDUE";
    items: any[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  };
}

export interface CustomReportColumn {
  key: string;
  label: string;
  kind: "string" | "date" | "boolean";
  defaultSelected?: boolean;
}
