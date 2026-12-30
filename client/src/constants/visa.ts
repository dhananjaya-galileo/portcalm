/**
 * Visa module config – role-based dashboard, status, and sidebar.
 * Four roles: Visa Team, Visa Team Head, POEA Processor, Visa Reviewer.
 * Status and sidebar are dynamic from this config.
 */

import {
  Users,
  Clock,
  CheckCircle,
  RotateCcw,
  FileText,
  FileCheck,
  type LucideIcon,
} from "lucide-react";
import { Role } from "./roles";

/** API status values used by visa-reviewer and visa-head APIs */
export type VisaApiStatus = "PENDING" | "APPROVED" | "RETURNED" | "all";

/** Single source for status filters: label + API value. Used for dynamic lists and counts. */
export const VISA_STATUS_CONFIG = [
  {
    filter: "total" as const,
    label: "Total",
    apiStatus: "all" as VisaApiStatus,
  },
  {
    filter: "pending" as const,
    label: "Pending",
    apiStatus: "PENDING" as VisaApiStatus,
  },
  {
    filter: "approved" as const,
    label: "Approved",
    apiStatus: "APPROVED" as VisaApiStatus,
  },
  {
    filter: "reverted" as const,
    label: "Reverted",
    apiStatus: "RETURNED" as VisaApiStatus,
  },
] as const;

export type VisaDashboardFilter = "total" | "pending" | "approved" | "reverted";

export type VisaStatCardConfig = {
  title: string;
  key: "total" | "pending" | "approved" | "reverted";
  route: string;
  icon: LucideIcon;
  color: string; // e.g. "bg-gradient-to-br from-blue-500 to-indigo-600"
};

export type VisaRoleDashboardConfig = {
  role: Role;
  label: string; // e.g. "Visa Reviewer"
  description: string;
  /** Base path for this role's list/detail pages (e.g. /visa/reviewer or /visa/team) */
  baseRoute: string;
  /** Stat cards shown on dashboard; order matches display */
  statCards: VisaStatCardConfig[];
  /** Which API to use for fetching counts */
  statsSource:
  | "visa-reviewer"
  | "visa-team-head"
  | "poea"
  | "visa-team"
  | "visa-approver";
};

const commonStatCards = (baseRoute: string): VisaStatCardConfig[] => [
  {
    title: "Total Applications",
    key: "total",
    route: `${baseRoute}/total`,
    icon: Users,
    color: "bg-gradient-to-br from-blue-500 to-indigo-600",
  },
  {
    title: "Pending",
    key: "pending",
    route: `${baseRoute}/pending`,
    icon: Clock,
    color: "bg-gradient-to-br from-amber-500 to-orange-600",
  },
  {
    title: "Approved",
    key: "approved",
    route: `${baseRoute}/approved`,
    icon: CheckCircle,
    color: "bg-gradient-to-br from-emerald-500 to-green-600",
  },
  {
    title: "Reverted",
    key: "reverted",
    route: `${baseRoute}/reverted`,
    icon: RotateCcw,
    color: "bg-gradient-to-br from-rose-500 to-pink-600",
  },
];

/**
 * Dashboard config per visa role. Single source of truth for labels, routes, and stats.
 * Add a new role by adding an entry and wiring the API in VisaDashboardPage.
 */
export const VISA_ROLE_DASHBOARD_CONFIG: Record<
  string,
  VisaRoleDashboardConfig
> = {
  [Role.VISA_TEAM]: {
    role: Role.VISA_TEAM,
    label: "Visa Team",
    description: "Manage visa applications and review queue",
    baseRoute: "/visa/applications",
    statCards: [
      {
        title: "Applications",
        key: "total",
        route: "/visa/applications",
        icon: FileText,
        color: "bg-gradient-to-br from-blue-500 to-indigo-600",
      },
      {
        title: "Review Queue",
        key: "pending",
        route: "/visa/reviewer",
        icon: FileCheck,
        color: "bg-gradient-to-br from-amber-500 to-orange-600",
      },
    ],
    statsSource: "visa-team",
  },
  [Role.VISA_REVIEWER]: {
    role: Role.VISA_REVIEWER,
    label: "Visa Reviewer",
    description: "Review and manage visa applications in the review queue",
    baseRoute: "/visa/reviewer",
    statCards: commonStatCards("/visa/reviewer"),
    statsSource: "visa-reviewer",
  },
  [Role.VISA_APPROVER]: {
    role: Role.VISA_APPROVER,
    label: "Visa Approver",
    description: "Approve or request corrections for visa applications",
    baseRoute: "/visa/approver",
    statCards: commonStatCards("/visa/approver"),
    statsSource: "visa-approver",
  },
  [Role.VISA_TEAM_HEAD]: {
    role: Role.VISA_TEAM_HEAD,
    label: "Visa Team Head",
    description: "Manage visa applications, approvals, and team oversight",
    baseRoute: "/visa/team-head",
    statCards: commonStatCards("/visa/team-head"),
    statsSource: "visa-team-head",
  },
  [Role.POEA_VISA_PROCESSOR]: {
    role: Role.POEA_VISA_PROCESSOR,
    label: "POEA Processor",
    description: "Process POEA visa applications",
    baseRoute: "/visa/poea",
    statCards: [
      {
        title: "Applications",
        key: "total",
        route: "/visa/applications",
        icon: FileText,
        color: "bg-gradient-to-br from-blue-500 to-indigo-600",
      },
      {
        title: "POEA Processing",
        key: "pending",
        route: "/visa/poea",
        icon: FileCheck,
        color: "bg-gradient-to-br from-amber-500 to-orange-600",
      },
    ],
    statsSource: "poea",
  },
};

/** Visa roles that use the shared visa dashboard (main /visa page). */
export const VISA_DASHBOARD_ROLES: Role[] = [
  Role.VISA_TEAM,
  Role.VISA_REVIEWER,
  Role.VISA_APPROVER,
  Role.VISA_TEAM_HEAD,
  Role.POEA_VISA_PROCESSOR,
];

/**
 * Get dashboard config for a role. Returns undefined if role is not a visa dashboard role.
 */
export function getVisaDashboardConfig(
  role: string,
): VisaRoleDashboardConfig | undefined {
  return VISA_ROLE_DASHBOARD_CONFIG[role];
}

/** Sidebar: only 4-role routes. Visa Dashboard, Applications, Review Queue, POEA Processing. */
export const VISA_SIDEBAR_RAW: {
  title: string;
  href: string;
  roles: Role[];
  badgeKey?: string;
}[] = [
    {
      title: "Visa Dashboard",
      href: "/visa",
      roles: [
        Role.VISA_TEAM,
        Role.VISA_REVIEWER,
        Role.VISA_TEAM_HEAD,
        Role.POEA_VISA_PROCESSOR,
      ],
    },
    {
      title: "Visa Dashboard",
      href: "/visa/approver",
      roles: [Role.VISA_APPROVER],
    },
    {
      title: "Visa Applications",
      href: "/visa/applications",
      roles: [Role.VISA_TEAM, Role.VISA_REVIEWER, Role.VISA_TEAM_HEAD],
    },
    // {
    //   title: "Visa Review Queue",
    //   href: "/visa/reviewer",
    //   roles: [Role.VISA_TEAM, Role.VISA_REVIEWER, Role.VISA_TEAM_HEAD],
    // },
    {
      title: "Restamping",
      href: "/visa/reviewer/restamping",
      roles: [Role.VISA_REVIEWER],
    },
    {
      title: "RV Renewal",
      href: "/visa/reviewer/rv-renewal",
      roles: [Role.VISA_REVIEWER],
    },
    {
      title: "Restamping",
      href: "/visa/approver/restamping",
      roles: [Role.VISA_APPROVER],
    },
    {
      title: "RV Renewal",
      href: "/visa/approver/rv-renewal",
      roles: [Role.VISA_APPROVER],
    },
    {
      title: "LE Reapply",
      href: "/visa/approver/le-reapply",
      roles: [Role.VISA_APPROVER],
    },
    {
      title: "POEA Processing",
      href: "/visa/poea/pending",
      roles: [Role.POEA_VISA_PROCESSOR],
    },
    {
      title: "POEA Processing",
      href: "/visa/team/poea/pending",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "POEA Processing",
      href: "/visa/team-head/poea/pending",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "POEA Batches",
      href: "/visa/poea/le-batch",
      roles: [Role.POEA_VISA_PROCESSOR],
    },
    // VISA_TEAM links (use /visa/team/)
    {
      title: "LE",
      href: "/visa/team/le-workorder",
      badgeKey: "leOpenBatches",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "PCEC",
      href: "/visa/team/pcec",
      badgeKey: "pcecOpenBatches",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "WO & Resubmissions",
      href: "/visa/team/wo-resubmissions",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "DIE",
      href: "/visa/team/die",
      badgeKey: "dieOpenBatches",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "HCU",
      href: "/visa/team/hcu",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "HCU Booking Confirmation",
      href: "/visa/team/hcu-booking",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "Daily Arrival Letters",
      href: "/visa/team/arrival-letters",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "Passport Acknowledgement",
      href: "/visa/team/passport-acknowledgement",
      badgeKey: "passportPending",
      roles: [Role.VISA_TEAM, Role.SENIOR_MANAGER_HR],
    },
    {
      title: "RV Batches",
      href: "/visa/team/rv",
      badgeKey: "rvOpenBatches",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "RV Request Batch",
      href: "/visa/team/rv-request-batch",
      badgeKey: "rvRequestPendingHandover",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "RV Penalties",
      href: "/visa/team/rv-penalty",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "Balance Period",
      href: "/visa/team/balance-period",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "Petty Cash",
      href: "/visa/team/petty-cash",
      badgeKey: "pendingPettyCash",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "All Employees",
      href: "/visa/team/employees",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "Billing Periods",
      href: "/visa/team/billing-periods",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "Visa Cancellations",
      href: "/visa/team/visa-cancellations",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "Dependant Onboarding",
      href: "/visa/reviewer/dependant-onboarding/pending",
      roles: [Role.VISA_REVIEWER],
    },
    {
      title: "Dependant Onboarding",
      href: "/visa/approver/dependant-onboarding/pending",
      roles: [Role.VISA_APPROVER],
    },
    // VISA_TEAM_HEAD links (use /visa/team-head/)
    {
      title: "LE",
      href: "/visa/team-head/le-workorder",
      badgeKey: "leOpenBatches",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "PCEC",
      href: "/visa/team-head/pcec",
      badgeKey: "pcecOpenBatches",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "WO & Resubmissions",
      href: "/visa/team-head/wo-resubmissions",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "DIE",
      href: "/visa/team-head/die",
      badgeKey: "dieOpenBatches",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "HCU",
      href: "/visa/team-head/hcu",
      badgeKey: "hcuOpenBatches",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "HCU Booking Confirmation",
      href: "/visa/team-head/hcu-booking",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "Daily Arrival Letters",
      href: "/visa/team-head/arrival-letters",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "Passport Acknowledgement",
      href: "/visa/team-head/passport-acknowledgement",
      badgeKey: "passportPending",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "RV Batches",
      href: "/visa/team-head/rv",
      badgeKey: "rvOpenBatches",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "RV Request Batch",
      href: "/visa/team-head/rv-request-batch",
      badgeKey: "rvRequestPendingHandover",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "RV Penalties",
      href: "/visa/team-head/rv-penalty",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "Balance Period",
      href: "/visa/team-head/balance-period",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "Petty Cash",
      href: "/visa/team-head/petty-cash",
      badgeKey: "pendingPettyCash",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "All Employees",
      href: "/visa/team-head/employees",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "Billing Periods",
      href: "/visa/team-head/billing-periods",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "Dependant Onboarding",
      href: "/visa/team-head/dependant-onboarding/pending",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "Visa Cancellations",
      href: "/visa/team-head/visa-cancellations",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "Withdrawal Approvals",
      href: "/visa/team-head/cancel-withdraw-approvals",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "Reopen Approvals",
      href: "/visa/team-head/reopen-approvals",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "LE Reapply",
      href: "/visa/team-head/le-reapply",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "Visa Revenue",
      href: "/visa/team-head/visa-revenue",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "RV Renewal Tracker",
      href: "/visa/team-head/rv-renewal-tracker",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "RV Billing Config",
      href: "/visa/team-head/rv-billing-config",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "Embassies",
      href: "/visa/team-head/embassies",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "Employee Change Requests",
      href: "/visa/team-head/employee-change-requests",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "RV Extension Restriction",
      href: "/visa/team-head/rv-extension-restriction",
      roles: [Role.VISA_TEAM_HEAD],
    },
    {
      title: "RV Renewal Tracker",
      href: "/visa/team/rv-renewal-tracker",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "RV Billing Config",
      href: "/visa/team/rv-billing-config",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "Embassies",
      href: "/visa/team/embassies",
      roles: [Role.VISA_TEAM],
    },
    {
      title: "RV Billing Config",
      href: "/visa/reviewer/rv-billing-config",
      roles: [Role.VISA_REVIEWER],
    },
    {
      title: "RV Billing Config",
      href: "/visa/approver/rv-billing-config",
      roles: [Role.VISA_APPROVER],
    },
    {
      title: "RV Billing Config",
      href: "/visa/poea/rv-billing-config",
      roles: [Role.POEA_VISA_PROCESSOR],
    },
    {
      title: "Document Signatory Rules",
      href: "/visa/reviewer/document-signatory-rules",
      roles: [Role.VISA_REVIEWER],
    },
    {
      title: "Document Signatory Rules",
      href: "/visa/approver/document-signatory-rules",
      roles: [Role.VISA_APPROVER],
    },
  ];
