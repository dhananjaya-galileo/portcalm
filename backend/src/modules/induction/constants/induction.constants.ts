import { Role } from "../../../config/roles";

export const INDUCTION_ADMIN_ROLES: Role[] = [
  Role.ONBOARDING_HEAD,
  Role.SUPER_ADMIN,
];

export const INDUCTION_REVIEWER_ROLES: Role[] = [
  Role.ONBOARDING_REVIEWER,
  Role.ONBOARDING_HEAD,
];

export const INDUCTION_BOOKING_ROLES: Role[] = [
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
  Role.HRBP,
  Role.HRBP_HEAD,
  Role.ONBOARDING_REVIEWER,
  Role.ONBOARDING_HEAD,
];

export const INDUCTION_DASHBOARD_ROLES: Role[] = [
  Role.ONBOARDING_HEAD,
  Role.ONBOARDING_REVIEWER,
  Role.HRBP,
  Role.HRBP_HEAD,
  Role.GM,
  Role.GENERAL_HR_MANAGER,
  Role.SUPER_ADMIN,
];

export const INDUCTION_REFRESHER_VIEW_ROLES: Role[] = [
  ...INDUCTION_DASHBOARD_ROLES,
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
  Role.CLIENT_SERVICE_TEAM,
  Role.CLIENT_SERVICE_HEAD,
];

export const INDUCTION_ACK_ROLES: Role[] = [
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
  Role.HRBP,
  Role.HRBP_HEAD,
  Role.ONBOARDING_REVIEWER,
  Role.ONBOARDING_HEAD,
  Role.EMPLOYEE,
  Role.CANDIDATE,
];

export const DEFAULT_INDUCTION_VENUES = [
  {
    name: "Division's Own Office",
    description: "Conducted at the respective division's own office location",
    sortOrder: 1,
  },
  {
    name: "Main Office – 7th Floor Boardroom",
    description: "Port City BPO main office, 7th Floor Boardroom",
    sortOrder: 2,
  },
  {
    name: "ER's Office Location",
    description: "Conducted at the Division ER's office location",
    sortOrder: 3,
  },
  {
    name: "Port City BPO Main Office",
    description: "Port City BPO main office",
    sortOrder: 4,
  },
];

export interface InductionTemplateSeed {
  eventKey: string;
  label: string;
  subjectTemplate: string;
  emailBodyTemplate: string;
  inAppTitleTemplate: string;
  inAppMessageTemplate: string;
  toRoles: string[];
  ccRoles: string[];
  toEmails?: string[];
  ccEmails?: string[];
}

export const DEFAULT_INDUCTION_TEMPLATES: InductionTemplateSeed[] = [
  {
    eventKey: "BOOKING_SUBMITTED",
    label: "Booking Submitted (Pending Confirmation)",
    subjectTemplate:
      "Induction Booking Submitted – Pending Confirmation – {{employeeNames}}",
    emailBodyTemplate:
      "Dear {{recipientName}}, your induction slot booking for {{employeeNames}} ({{employeeIdsSummary}}) on {{slotDate}} has been submitted and is pending confirmation by the Onboarding team. You will be notified once it is reviewed.{{remarkBlock}}",
    inAppTitleTemplate: "Induction Booking Submitted – Pending Confirmation",
    inAppMessageTemplate:
      "Induction slot booking for {{employeeNames}} ({{employeeIdsSummary}}) on {{slotDate}} has been submitted and is pending confirmation.",
    toRoles: [
      Role.DIVISION_ER,
      Role.DIVISION_HEAD,
      Role.HRBP,
      Role.ONBOARDING_REVIEWER,
      Role.ONBOARDING_HEAD,
    ],
    ccRoles: [],
  },
  {
    eventKey: "BOOKING_CONFIRMED",
    label: "Booking Confirmed",
    subjectTemplate: "Induction Booking Confirmed – {{employeeNames}} – {{slotDate}}",
    emailBodyTemplate:
      "Dear {{recipientName}}, the induction booking for {{employeeNames}} has been confirmed for {{slotDate}}, {{slotTime}}, at {{venueName}}. Please ensure the employee attends.",
    inAppTitleTemplate: "Induction Booking Confirmed",
    inAppMessageTemplate:
      "Induction booking for {{employeeNames}} is confirmed for {{slotDate}}, {{slotTime}}, at {{venueName}}.",
    toRoles: [Role.DIVISION_ER, Role.DIVISION_HEAD, Role.HRBP],
    ccRoles: [],
  },
  {
    eventKey: "BOOKING_REJECTED",
    label: "Booking Rejected",
    subjectTemplate: "Induction Booking Rejected – {{employeeNames}}",
    emailBodyTemplate:
      "Dear {{recipientName}}, your induction booking for {{employeeNames}} on {{slotDate}} has been rejected. Reason: {{reason}}. Please submit a new booking for an available slot.",
    inAppTitleTemplate: "Induction Booking Rejected",
    inAppMessageTemplate:
      "Induction booking for {{employeeNames}} on {{slotDate}} was rejected. Reason: {{reason}}. Please submit a new booking.",
    toRoles: [Role.DIVISION_ER, Role.HRBP],
    ccRoles: [Role.DIVISION_HEAD],
  },
  {
    eventKey: "SLOT_REASSIGNED",
    label: "Slot Reassigned (Awaiting ER Acceptance)",
    subjectTemplate:
      "Action Required: Alternative Induction Slot Proposed – {{employeeNames}}",
    emailBodyTemplate:
      "Dear {{recipientName}}, the Onboarding team has proposed a different slot for {{employeeNames}}: {{slotDate}} ({{slotTime}}). Reason: {{reason}}. Please accept or decline within {{reassignmentWindow}} working days, otherwise the proposal will expire.",
    inAppTitleTemplate: "Alternative Induction Slot Proposed",
    inAppMessageTemplate:
      "Alternative slot proposed for {{employeeNames}}: {{slotDate}} ({{slotTime}}). Accept or decline within {{reassignmentWindow}} working days.",
    toRoles: [Role.DIVISION_ER, Role.DIVISION_HEAD, Role.HRBP],
    ccRoles: [],
  },
  {
    eventKey: "REASSIGNMENT_EXPIRED",
    label: "Reassigned Slot Expired (No ER Response)",
    subjectTemplate: "Reassigned Induction Slot Expired – {{employeeNames}}",
    emailBodyTemplate:
      "Dear {{recipientName}}, we did not receive a response to the reassigned slot for {{employeeNames}} within {{reassignmentWindow}} working days, so the proposal has expired. Please submit a new booking request.",
    inAppTitleTemplate: "Reassigned Induction Slot Expired",
    inAppMessageTemplate:
      "No response received for the reassigned slot for {{employeeNames}} within {{reassignmentWindow}} working days; proposal expired.",
    toRoles: [Role.DIVISION_ER, Role.DIVISION_HEAD, Role.HRBP],
    ccRoles: [],
  },
  {
    eventKey: "BOOKING_CANCELLED",
    label: "Booking Cancelled / Rescheduled",
    subjectTemplate: "Induction Booking {{actionTitle}} – {{employeeNames}}",
    emailBodyTemplate:
      "Dear {{recipientName}}, the induction booking for {{employeeNames}} on {{slotDate}} has been {{actionOutcome}}.{{reasonSentence}}",
    inAppTitleTemplate: "Induction Booking {{actionTitle}}",
    inAppMessageTemplate:
      "Induction booking for {{employeeNames}} on {{slotDate}} has been {{actionOutcome}}.{{reasonSentence}}",
    toRoles: [Role.DIVISION_ER, Role.HRBP, Role.ONBOARDING_REVIEWER],
    ccRoles: [],
  },
  {
    eventKey: "BLOCKED_DATE_REBOOK",
    label: "Date Blocked – Rebooking Required",
    subjectTemplate:
      "Action Required: Induction Date Blocked – Please Rebook – {{employeeNames}}",
    emailBodyTemplate:
      "Dear {{recipientName}}, {{slotDate}} is no longer available for induction sessions, which affects the booking for {{employeeNames}}. Please rebook for another available date.{{reasonSentence}}",
    inAppTitleTemplate: "Induction Date Blocked – Please Rebook",
    inAppMessageTemplate:
      "{{slotDate}} is no longer available for induction sessions ({{employeeNames}}). Please rebook for another available date.",
    toRoles: [Role.DIVISION_ER, Role.HRBP],
    ccRoles: [Role.DIVISION_HEAD],
  },
  {
    eventKey: "CANCELLATION_APPROVAL_REQUESTED",
    label: "Cancellation / Reschedule Approval Requested",
    subjectTemplate:
      "Approval Required: Induction {{requestKindTitle}} Request – {{employeeNames}}",
    emailBodyTemplate:
      "Dear {{recipientName}}, a {{requestKindLower}} request has been raised for {{employeeNames}}'s induction on {{slotDate}} by {{actorName}}. Reason: {{reason}}. Please review and approve or reject in PortCALM.",
    inAppTitleTemplate: "Approval Required: Induction {{requestKindTitle}} Request",
    inAppMessageTemplate:
      "{{requestKindTitle}} request raised for {{employeeNames}} ({{slotDate}}) by {{actorName}}. Reason: {{reason}}.",
    toRoles: [Role.ONBOARDING_HEAD],
    ccRoles: [],
  },
  {
    eventKey: "CANCELLATION_APPROVAL_DECISION",
    label: "Cancellation / Reschedule Decision",
    subjectTemplate:
      "Induction {{requestKindTitle}} Request {{decisionTitle}} – {{employeeNames}}",
    emailBodyTemplate:
      "Dear {{requesterName}}, your {{requestKindLower}} request for {{employeeNames}} has been {{decisionLower}} by {{headName}}.{{commentsSentence}}",
    inAppTitleTemplate:
      "Induction {{requestKindTitle}} Request {{decisionTitle}}",
    inAppMessageTemplate:
      "Your {{requestKindLower}} request for {{employeeNames}} has been {{decisionLower}} by {{headName}}.{{commentsSentence}}",
    toRoles: [Role.DIVISION_ER, Role.HRBP, Role.ONBOARDING_REVIEWER],
    ccRoles: [],
  },
  {
    eventKey: "REQUEST_TO_BOOK",
    label: "Request to Book Sent",
    subjectTemplate: "Action Required: Please Book Induction – {{employeeName}}",
    emailBodyTemplate:
      "Dear {{recipientName}}, no induction has been booked for {{employeeName}} ({{joiningDate}}). Please book a slot in PortCALM as soon as possible.",
    inAppTitleTemplate: "Please Book Induction – {{employeeName}}",
    inAppMessageTemplate:
      "No induction has been booked for {{employeeName}} ({{joiningDate}}). Please book a slot in PortCALM.",
    toRoles: [Role.DIVISION_ER, Role.DIVISION_HEAD, Role.HRBP],
    ccRoles: [],
  },
  {
    eventKey: "DAY2_REMINDER",
    label: "Day 2 Working-Day Reminder",
    subjectTemplate: "Reminder: Induction Booking Pending – {{employeeName}}",
    emailBodyTemplate:
      "Dear {{recipientName}}, this is a reminder that the induction for {{employeeName}} is still pending after {{day2WorkingDays}} working days. Please take the required action in PortCALM.",
    inAppTitleTemplate: "Reminder: Induction Booking Pending",
    inAppMessageTemplate:
      "Induction for {{employeeName}} is still pending after {{day2WorkingDays}} working days. Please take action in PortCALM.",
    toRoles: [Role.DIVISION_ER, Role.DIVISION_HEAD, Role.HRBP],
    ccRoles: [],
  },
  {
    eventKey: "DAY5_ESCALATION",
    label: "Day 5 / Past-Due Escalation",
    subjectTemplate: "Escalation: Induction Past Due – {{employeeName}}",
    emailBodyTemplate:
      "Dear {{recipientName}}, the induction for {{employeeName}} ({{divisionName}}) remains outstanding after {{elapsedWorkingDays}} working days despite earlier reminders. Please follow up with the responsible ER/HRBP.",
    inAppTitleTemplate: "Escalation: Induction Past Due",
    inAppMessageTemplate:
      "Induction for {{employeeName}} ({{divisionName}}) remains outstanding after {{elapsedWorkingDays}} working days.",
    toRoles: [Role.HRBP_HEAD, Role.DIVISION_HEAD],
    ccRoles: [Role.ONBOARDING_HEAD],
  },
  {
    eventKey: "WEEKLY_REMINDER",
    label: "Weekly Pending Induction Reminder",
    subjectTemplate: "Weekly Reminder: Pending Inductions",
    emailBodyTemplate:
      "Dear {{recipientName}}, the following employees have not yet completed their induction: {{employeeList}}. Please ensure bookings are made and attended.",
    inAppTitleTemplate: "Weekly Reminder: Pending Inductions",
    inAppMessageTemplate:
      "Pending inductions not yet completed: {{employeeList}}. Please ensure bookings are made and attended.",
    toRoles: [Role.DIVISION_ER, Role.HRBP],
    ccRoles: [Role.ONBOARDING_REVIEWER, Role.ONBOARDING_HEAD],
  },
  {
    eventKey: "MANUAL_REMINDER",
    label: "Manual Reminder from Onboarding Reviewer",
    subjectTemplate: "Reminder: Induction – {{employeeName}}",
    emailBodyTemplate: "Dear {{recipientName}}, {{reason}}",
    inAppTitleTemplate: "Reminder: Induction – {{employeeName}}",
    inAppMessageTemplate: "Reminder regarding {{employeeName}}: {{reason}}",
    toRoles: [Role.DIVISION_ER, Role.HRBP],
    ccRoles: [],
  },
  {
    eventKey: "OVERDUE_ALERT",
    label: "Day 7 / Month-End Overdue Alert",
    subjectTemplate:
      "Overdue: Please Raise an Induction Request – {{employeeName}}",
    emailBodyTemplate:
      "Dear {{recipientName}}, the induction for {{employeeName}} is overdue. Please raise an induction request in PortCALM immediately.",
    inAppTitleTemplate: "Overdue: Raise Induction Request",
    inAppMessageTemplate:
      "Induction for {{employeeName}} is overdue. Please raise an induction request in PortCALM immediately.",
    toRoles: [Role.DIVISION_ER, Role.DIVISION_HEAD, Role.HRBP, Role.HRBP_HEAD],
    ccRoles: [],
  },
  {
    eventKey: "NO_SHOW_NUDGE",
    label: "Session No-Show Rebooking Nudge",
    subjectTemplate:
      "Employee Marked No-Show – Please Rebook Induction – {{employeeName}}",
    emailBodyTemplate:
      "Dear {{recipientName}}, {{employeeName}} was marked as a no-show for the induction on {{slotDate}}. Please rebook a new slot.",
    inAppTitleTemplate: "Employee Marked No-Show – Please Rebook",
    inAppMessageTemplate:
      "{{employeeName}} was marked as a no-show on {{slotDate}}. Please rebook a new slot.",
    toRoles: [Role.DIVISION_ER, Role.HRBP],
    ccRoles: [],
  },
  {
    eventKey: "SESSION_COMPLETED_ACK",
    label: "Induction Completed – Acknowledgment Required",
    subjectTemplate: "Induction Completed – Please Acknowledge",
    emailBodyTemplate:
      "Dear {{employeeName}}, thank you for attending the induction on {{slotDate}}. Please confirm your completion by clicking the link below: {{acknowledgmentLink}}",
    inAppTitleTemplate: "Induction Completed – Please Acknowledge",
    inAppMessageTemplate:
      "Thank you for attending induction on {{slotDate}} ({{employeeName}}). Please confirm completion via the acknowledgment link.",
    toRoles: ["EMPLOYEE", Role.DIVISION_ER, Role.HRBP],
    ccRoles: [Role.DIVISION_HEAD],
  },
];

export interface InductionCustomReportColumn {
  key: string;
  label: string;
  kind: "string" | "date" | "boolean";
  defaultSelected?: boolean;
}

export const INDUCTION_CUSTOM_REPORT_COLUMNS: InductionCustomReportColumn[] = [
  { key: "divisionName", label: "Division", kind: "string", defaultSelected: true },
  { key: "subdivisionName", label: "Sub-division", kind: "string", defaultSelected: true },
  { key: "hrbpName", label: "HRBP Name", kind: "string", defaultSelected: true },
  { key: "hrbpHeadName", label: "HRBP Head Name", kind: "string", defaultSelected: true },
  { key: "employeeName", label: "Employee Name", kind: "string", defaultSelected: true },
  { key: "employeeNo", label: "Employee No", kind: "string" },
  { key: "employeeIdCode", label: "Employee ID", kind: "string" },
  { key: "email", label: "Email", kind: "string" },
  { key: "contactNumber", label: "Contact Number", kind: "string" },
  { key: "designation", label: "Designation / Position", kind: "string" },
  { key: "department", label: "Department", kind: "string" },
  { key: "employmentType", label: "Employment Type", kind: "string" },
  { key: "employmentStatus", label: "Employment Status", kind: "string" },
  { key: "joiningDate", label: "Joining Date", kind: "date", defaultSelected: true },
  { key: "nicOrPassport", label: "NIC or Passport", kind: "string", defaultSelected: true },
  { key: "localOrExpat", label: "Local or Expat", kind: "string", defaultSelected: true },
  { key: "nationality", label: "Nationality", kind: "string" },
  { key: "inductionTypeLabel", label: "Induction Type (Initial or Refresher)", kind: "string", defaultSelected: true },
  { key: "employeeStatusLabel", label: "Induction Completion Status", kind: "string", defaultSelected: true },
  { key: "bookingStatusLabel", label: "Booking Status", kind: "string", defaultSelected: true },
  { key: "dueDate", label: "Due Date", kind: "date", defaultSelected: true },
  { key: "isOverdue", label: "Overdue", kind: "boolean" },
  { key: "slotDate", label: "Booked Slot Date", kind: "date" },
  { key: "slotTime", label: "Booked Slot Time", kind: "string" },
  { key: "venueName", label: "Venue", kind: "string" },
  { key: "completionDate", label: "Completion Date", kind: "date", defaultSelected: true },
  { key: "acknowledgmentStatusLabel", label: "Acknowledgment Status", kind: "string", defaultSelected: true },
  { key: "acknowledgedAt", label: "Acknowledged Date", kind: "date" },
  { key: "workLocation", label: "Work Location", kind: "string" },
];
