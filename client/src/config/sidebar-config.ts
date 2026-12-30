import {
  LayoutDashboard,
  Users,
  FileCheck,
  FileSignature,
  FileText,
  ClipboardClock,
  BarChart3,
  IdCard,
  Shield,
  Globe,
  CreditCard,
  Receipt,
  Banknote,
  FileSearch,
  HeartPulse,
  BellRing,
  Ban,
  CheckCircle,
  Clock,
  UserPlus,
  GraduationCap,
  Settings,
  TrendingUp,
  Calculator,
  Landmark,
  FileSpreadsheet,
  Coins,
  Percent,
  FileBarChart,
  Building,
  Mail,
  Target,
  Award,
  FolderOpen,
  Calendar,
  Bell,
  User,
  Pen,
  Eye,
  Send,
  Stamp,
  RefreshCw,
  ScrollText,
  UserMinus,
  ArrowLeftRight,
  UserCheck,
  ClipboardList,
  AlertTriangle,
  Plane,
  ShieldCheck,
  Crown,
  ClipboardCheck,
  Terminal,
  BookOpen,
  LockOpen,
  XCircle,
  Briefcase,
  CalendarClock,
  Trash2,
  RotateCcw,
  LogIn,
  LogOut,
  Archive,
  Link2,
  Hash,
  LayoutList,
} from "lucide-react";
import { SidebarItem } from "../types/sidebar.types";
import { Role } from "@/constants/roles";
import { VISA_SIDEBAR_RAW } from "@/constants/visa";

// ==================== DASHBOARD CONFIGURATIONS ====================

/* 🔐 SUPER ADMIN DASHBOARD */
export const SUPER_ADMIN_SIDEBAR_ITEMS: SidebarItem[] = [
  {
    title: "Super Admin Dashboard",
    href: "/super-admin",
    icon: LayoutDashboard,
    roles: [Role.SUPER_ADMIN],
    dashboard: "super-admin",
  },
  {
    title: "Revenue Reports",
    href: "/super-admin/hr-revenue",
    icon: BarChart3,
    roles: [Role.SUPER_ADMIN],
    dashboard: "super-admin",
  },
  {
    title: "User & Access",
    icon: Shield,
    roles: [Role.SUPER_ADMIN],
    dashboard: "super-admin",
    items: [
      {
        title: "User Management",
        href: "/super-admin/users",
        icon: Users,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "User Groups",
        href: "/super-admin/user-groups",
        icon: Link2,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Role & Permission",
        href: "/super-admin/roles",
        icon: ShieldCheck,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Audit Logs",
        href: "/super-admin/audit-logs",
        icon: ClipboardClock,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Email Logs",
        href: "/super-admin/email-logs",
        icon: Mail,
        roles: [Role.SUPER_ADMIN],
        disabled: true,
      },
      {
        title: "System Logs",
        href: "/super-admin/logs",
        icon: Terminal,
        roles: [Role.SUPER_ADMIN],
      },
    ],
  },
  {
    title: "Organization",
    icon: Building,
    roles: [Role.SUPER_ADMIN],
    dashboard: "super-admin",
    items: [
      {
        title: "All Candidates",
        href: "/super-admin/candidates",
        icon: Users,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "All Employees",
        href: "/super-admin/employees",
        icon: User,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Divisions & Companies",
        href: "/super-admin/divisions",
        icon: Building,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Manage Banks",
        href: "/super-admin/banks",
        icon: Landmark,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Embassies",
        href: "/super-admin/embassies",
        icon: Building,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Cancelled & Rejected Candidates",
        href: "/super-admin/cancelled-and-rejected-candidates",
        icon: XCircle,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Declined Candidates Archive",
        href: "/super-admin/declined-candidates-archive",
        icon: Archive,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Departments & Designations",
        href: "/super-admin/designations",
        icon: Briefcase,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Email Management",
        href: "/super-admin/email-management",
        icon: Mail,
        roles: [Role.SUPER_ADMIN],
      },
    ],
  },
  {
    title: "Visa Management",
    icon: FileSpreadsheet,
    roles: [Role.SUPER_ADMIN],
    dashboard: "super-admin",
    items: [
      {
        title: "Visa & Work Orders",
        href: "/super-admin/visa",
        icon: FileSpreadsheet,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Billing Periods",
        href: "/super-admin/billing-periods",
        icon: Calendar,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Billing Approval Tracker",
        href: "/super-admin/billing-approval-tracker",
        icon: ClipboardCheck,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Approval",
        href: "/super-admin/visa-approval",
        icon: FileCheck,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Billing Approval Flow",
        href: "/super-admin/billing-approval-flow",
        icon: ClipboardList,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Rehire Exemption Workflow",
        href: "/super-admin/rehire-exemption-workflow",
        icon: RefreshCw,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "RV Billing Config",
        href: "/super-admin/rv-billing-config",
        icon: Settings,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "RV Penalties",
        href: "/super-admin/visa/rv-penalty",
        icon: AlertTriangle,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Document Signatory Rules",
        href: "/super-admin/document-signatory-rules",
        icon: FileSignature,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Daily Arrival Letters",
        href: "/super-admin/arrival-letters",
        icon: Plane,
        roles: [Role.SUPER_ADMIN],
      },
    ],
  },
  {
    title: "Payroll",
    icon: Calculator,
    roles: [Role.SUPER_ADMIN],
    dashboard: "super-admin",
    items: [
      {
        title: "Payroll Rules",
        href: "/super-admin/payroll-rules",
        icon: Coins,
        roles: [Role.SUPER_ADMIN],
      },
    ],
  },
  {
    title: "Analytics & Reports",
    icon: FileText,
    roles: [Role.SUPER_ADMIN],
    dashboard: "super-admin",
    items: [
      {
        title: "Official Letter Types",
        href: "/super-admin/official-letter-types",
        icon: ScrollText,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Induction Management",
        href: "/super-admin/induction",
        icon: ClipboardCheck,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Internal Transfer Letter Settings",
        href: "/super-admin/internal-transfer-letter-settings",
        icon: FileSignature,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Reports",
        href: "/super-admin/reports",
        icon: FileText,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Revenue Report Email",
        href: "/super-admin/revenue-report-email",
        icon: Mail,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "System Analytics",
        href: "/super-admin/system-analytics",
        icon: BarChart3,
        roles: [Role.SUPER_ADMIN],
      },
    ],
  },
  {
    title: "Settings",
    icon: Settings,
    roles: [Role.SUPER_ADMIN],
    dashboard: "super-admin",
    items: [
      {
        title: "Security Config",
        href: "/super-admin/config",
        icon: LockOpen,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "System Config",
        href: "/super-admin/system-config",
        icon: Hash,
        roles: [Role.SUPER_ADMIN],
      },
      {
        title: "Recycle Bin",
        href: "/super-admin/recycle-bin",
        icon: Trash2,
        roles: [Role.SUPER_ADMIN],
      },
    ],
  },
];

/* 💰 FINANCE DASHBOARD */
export const FINANCE_SIDEBAR_ITEMS: SidebarItem[] = [
  {
    title: "Finance Dashboard",
    href: "/finance",
    icon: LayoutDashboard,
    roles: [Role.FINANCE_TEAM, Role.FINANCE_HEAD],
    dashboard: "finance",
  },
  {
    title: "Division",
    icon: Building,
    roles: [Role.FINANCE_TEAM, Role.FINANCE_HEAD],
    dashboard: "finance",
    items: [
      {
        title: "View Divisions",
        href: "/finance/division",
        icon: Eye,
        roles: [Role.FINANCE_TEAM, Role.FINANCE_HEAD],
      },
      {
        title: "Create Division",
        href: "/finance/division/division-create",
        icon: Pen,
        roles: [Role.FINANCE_TEAM, Role.FINANCE_HEAD],
      },
    ],
  },
  {
    title: "Payroll",
    icon: CreditCard,
    roles: [Role.FINANCE_CONTROLLER],
    dashboard: "finance",
    items: [
      {
        title: "Payroll Processing",
        href: "/finance/payroll",
        icon: CreditCard,
        roles: [Role.FINANCE_CONTROLLER],
      },
      {
        title: "Payroll Approvals",
        href: "/finance/payroll/approvals",
        icon: CheckCircle,
        roles: [Role.FINANCE_CONTROLLER],
      },
      {
        title: "Payroll Controller Review",
        href: "/finance/payroll-controller-approval",
        icon: ShieldCheck,
        roles: [Role.FINANCE_CONTROLLER],
      },
    ],
  },
  {
    title: "Billing & Transactions",
    icon: Banknote,
    roles: [Role.FINANCE_TEAM, Role.FINANCE_HEAD],
    dashboard: "finance",
    items: [
      {
        title: "Visa Billing",
        href: "/finance/visa-billing",
        icon: FileSpreadsheet,
        roles: [Role.FINANCE_TEAM, Role.FINANCE_HEAD],
        disabled: true,
      },
      {
        title: "Billing Periods",
        href: "/finance/billing-periods",
        icon: Calendar,
        roles: [Role.FINANCE_TEAM, Role.FINANCE_HEAD],
      },
      {
        title: "Billing Approval Tracker",
        href: "/finance/billing-approval-tracker",
        icon: ClipboardCheck,
        roles: [Role.FINANCE_TEAM, Role.FINANCE_HEAD],
      },
      {
        title: "Petty Cash",
        href: "/finance/petty-cash",
        icon: Coins,
        badgeKey: "pendingPettyCash",
        roles: [Role.FINANCE_TEAM, Role.FINANCE_HEAD],
      },
      {
        title: "Ledger Management",
        href: "/finance/ledger",
        icon: Banknote,
        roles: [Role.FINANCE_TEAM, Role.FINANCE_HEAD],
      },
      {
        title: "Trust Receipt Management",
        href: "/finance/trust-receipt",
        icon: Receipt,
        roles: [Role.FINANCE_TEAM, Role.FINANCE_HEAD],
        disabled: true,
      },
      {
        title: "Forex Rate Management",
        href: "/finance/fx-rate",
        icon: Percent,
        roles: [Role.FINANCE_HEAD],
      },
      {
        title: "HR Revenue Summary",
        href: "/finance/hr-revenue",
        icon: BarChart3,
        roles: [Role.FINANCE_TEAM, Role.FINANCE_HEAD],
      },
      {
        title: "Visa Revenue Summary",
        href: "/finance/visa-revenue",
        icon: BarChart3,
        roles: [Role.FINANCE_TEAM, Role.FINANCE_HEAD],
      },
    ],
  },
  {
    title: "Reports",
    icon: BarChart3,
    roles: [Role.FINANCE_TEAM, Role.FINANCE_HEAD],
    dashboard: "finance",
    items: [
      {
        title: "Reconciliation Reports",
        href: "/finance/reconciliation",
        icon: FileBarChart,
        roles: [Role.FINANCE_TEAM, Role.FINANCE_HEAD],
        disabled: true,
      },
      {
        title: "Financial Reports",
        href: "/finance/reports",
        icon: BarChart3,
        roles: [Role.FINANCE_TEAM, Role.FINANCE_HEAD],
        disabled: true,
      },
    ],
  },
];

/* 📋 HR OPS DASHBOARD – Uses HRIS module */
export const HR_OPS_SIDEBAR_ITEMS: SidebarItem[] = [
  {
    title: "HR Ops Dashboard",
    href: "/hr-ops/dashboard",
    icon: LayoutDashboard,
    roles: [Role.HR_OPS],
    dashboard: "hr-ops",
  },
  {
    title: "Employee Management",
    icon: Users,
    roles: [Role.HR_OPS],
    dashboard: "hr-ops",
    items: [
      {
        title: "All Employees",
        href: "/hr-ops/employees",
        icon: Users,
        roles: [Role.HR_OPS],
      },
      {
        title: "Pending Reviews",
        href: "/hr-ops/reviews",
        icon: FileCheck,
        badgeKey: "pendingReviews",
        roles: [Role.HR_OPS],
      },
      {
        title: "Pending PIPs",
        href: "/hr-ops/pips",
        icon: ClipboardClock,
        badgeKey: "pendingPips",
        roles: [Role.HR_OPS],
      },
      {
        title: "Pending Confirmations",
        href: "/hr-ops/confirmations",
        icon: GraduationCap,
        badgeKey: "pendingConfirmations",
        roles: [Role.HR_OPS],
      },
    ],
  },
  {
    title: "HR Actions",
    icon: TrendingUp,
    roles: [Role.HR_OPS],
    dashboard: "hr-ops",
    items: [
      {
        title: "Promotion / Salary Upgrade",
        href: "/hr-ops/promotion",
        icon: TrendingUp,
        badgeKey: "pendingApplyChanges",
        roles: [Role.HR_OPS],
      },
      {
        title: "Offboarding",
        href: "/hr-ops/discontinuations",
        icon: UserMinus,
        badgeKey: "pendingDiscontinuations",
        roles: [Role.HR_OPS],
      },
      {
        title: "Behavioral Issues",
        href: "/hr-ops/behavioral-issues",
        icon: AlertTriangle,
        badgeKey: "pendingBehavioralIssues",
        roles: [Role.HR_OPS],
      },
      {
        title: "Unauthorized Absence",
        href: "/hr-ops/unauthorized-absence",
        icon: AlertTriangle,
        badgeKey: "pendingUnauthorizedAbsence",
        roles: [Role.HR_OPS],
      },
    ],
  },
  {
    title: "Documents",
    icon: ScrollText,
    roles: [Role.HR_OPS],
    dashboard: "hr-ops",
    items: [
      {
        title: "Onboarding Allowance Review",
        href: "/hr-ops/onboarding-allowance-review",
        icon: FileText,
        roles: [Role.HR_OPS],
      },
      {
        title: "Allowance Letter Generation",
        href: "/hr-ops/allowance-letter-generation",
        icon: FileText,
        badgeKey: "pendingAllowanceLetters",
        roles: [Role.HR_OPS],
      },
      {
        title: "Official Letters",
        href: "/hr-ops/official-letters",
        icon: FileText,
        roles: [Role.HR_OPS],
      },
      {
        title: "Internal Transfer Letters",
        href: "/hr-ops/internal-transfer-letters",
        icon: ArrowLeftRight,
        roles: [Role.HR_OPS],
      },
    ],
  },
];

/* 👔 HR MANAGER DASHBOARD – Uses HRIS module */
export const HR_MANAGER_SIDEBAR_ITEMS: SidebarItem[] = [
  {
    title: "HR Manager Dashboard",
    href: "/hr-manager/dashboard",
    icon: LayoutDashboard,
    roles: [Role.HR_MANAGER],
    dashboard: "hr-manager",
  },
  {
    title: "Rehire Reopen Approvals",
    href: "/hr-manager/rehire-reopen-approvals",
    icon: RefreshCw,
    roles: [Role.HR_MANAGER],
    dashboard: "hr-manager",
  },
  {
    title: "Performance Tracking",
    icon: FileCheck,
    roles: [Role.HR_MANAGER],
    dashboard: "hr-manager",
    items: [
      {
        title: "Pending Reviews",
        href: "/hr-manager/reviews",
        icon: FileCheck,
        badgeKey: "pendingReviews",
        roles: [Role.HR_MANAGER],
      },
      {
        title: "Pending PIPs",
        href: "/hr-manager/pips",
        icon: ClipboardClock,
        badgeKey: "pendingPips",
        roles: [Role.HR_MANAGER],
      },
      {
        title: "Pending Confirmations",
        href: "/hr-manager/confirmations",
        icon: GraduationCap,
        badgeKey: "pendingConfirmations",
        roles: [Role.HR_MANAGER],
      },
      {
        title: "Probation Tracking",
        href: "/hr-manager/probation",
        icon: GraduationCap,
        roles: [Role.HR_MANAGER],
      },
    ],
  },
  {
    title: "HR Analytics",
    href: "/hr-manager/analytics",
    icon: TrendingUp,
    roles: [Role.HR_MANAGER],
    dashboard: "hr-manager",
  },
  {
    title: "Signatory Documents",
    href: "/hr-manager/pending-signatory-documents",
    icon: FileSignature,
    roles: [Role.HR_MANAGER],
    dashboard: "hr-manager",
  },
  {
    title: "Revenue Reports",
    href: "/hr-manager/hr-revenue",
    icon: BarChart3,
    roles: [Role.HR_MANAGER],
    dashboard: "hr-manager",
  },
];

/**
 * HRBP / HRBP Head "Division Reports": every division visible (view only),
 * the caller's own sub-divisions editable where the screen allows it.
 */
function divisionReportItems(base: string, role: Role): SidebarItem[] {
  const item = (title: string, path: string, icon: SidebarItem["icon"]): SidebarItem => ({
    title,
    href: `${base}${path}`,
    icon,
    roles: [role],
  });
  return [
    item("Overview", "", LayoutDashboard),
    item("Employees", "/employees", Users),
    item("Candidates", "/candidates", Users),
    item("New Visa Applications", "/reports/visa-applications", Stamp),
    item("Renewals", "/reports/renewals", FileCheck),
    item("Other Requests", "/reports/other-requests", FileText),
    item("Lifecycle & Statutory", "/reports/lifecycle", FileSignature),
    item("EPF / ETF Tracking", "/epf-tracking", Landmark),
    item("Pending Aging", "/reports/aging", ClipboardClock),
    item("Aging Alerts", "/settings/aging-alerts", BellRing),
  ];
}

/* 🧑‍💼 HR DASHBOARD */
export const HR_SIDEBAR_ITEMS: SidebarItem[] = [
  {
    title: "HR Dashboard",
    href: "/hrbp/dashboard",
    icon: LayoutDashboard,
    roles: [Role.HRBP],
    dashboard: "hr",
  },
  {
    title: "Reports",
    href: "/hrbp/reports",
    icon: FileText,
    roles: [Role.HRBP],
    dashboard: "hr",
  },
  {
    title: "Division Reports",
    icon: Eye,
    roles: [Role.HRBP],
    dashboard: "hr",
    items: divisionReportItems("/hrbp/division-reports", Role.HRBP),
  },
  {
    title: "Employee Records",
    icon: Users,
    roles: [Role.HRBP],
    dashboard: "hr",
    items: [
      {
        title: "All Employees",
        href: "/hrbp/employees",
        icon: Users,
        roles: [Role.HRBP],
      },
      {
        title: "Division Marked Joined",
        href: "/hrbp/marked-joined",
        icon: Users,
        roles: [Role.HRBP],
      },
      {
        title: "Division List",
        href: "/hrbp/divisions",
        icon: Building,
        roles: [Role.HRBP],
      },
    ],
  },
  {
    title: "Onboarding Management",
    icon: UserPlus,
    roles: [Role.HRBP],
    dashboard: "hr",
    items: [
      {
        title: "Local Onboarding",
        href: "/hrbp/onboarding/local",
        icon: Users,
        roles: [Role.HRBP],
      },
      {
        title: "Expat Onboarding",
        href: "/hrbp/onboarding/expat",
        icon: Globe,
        roles: [Role.HRBP],
      },
      {
        title: "Arrival Confirmations",
        href: "/hrbp/arrivals",
        icon: Plane,
        roles: [Role.HRBP],
      },
      {
        title: "Rejoin Approvals",
        href: "/hrbp/rejoin-approvals",
        icon: RefreshCw,
        roles: [Role.HRBP],
      },
      {
        title: "Re-Onboarding",
        href: "/hrbp/re-onboarding",
        icon: RotateCcw,
        roles: [Role.HRBP],
      },
      {
        title: "Induction",
        href: "/hrbp/induction",
        icon: ClipboardCheck,
        roles: [Role.HRBP],
      },
    ],
  },
  {
    title: "Recruitment",
    icon: UserPlus,
    roles: [Role.HRBP],
    dashboard: "hr",
    items: [
      {
        title: "Candidate Management",
        href: "/hrbp/candidates",
        icon: Users,
        roles: [Role.HRBP],
      },
      {
        title: "Offer Management",
        href: "/hrbp/offers",
        icon: Mail,
        roles: [Role.HRBP],
      },
    ],
  },
  {
    title: "HR Operations",
    icon: ClipboardClock,
    roles: [Role.HRBP],
    dashboard: "hr",
    items: [
      {
        title: "Probation Tracking",
        href: "/hrbp/probation",
        icon: GraduationCap,
        roles: [Role.HRBP],
      },
      {
        title: "Employee Contracts",
        href: "/hrbp/contracts",
        icon: FileText,
        roles: [Role.HRBP],
      },
      {
        title: "Internal Transfers",
        href: "/hrbp/transfers",
        icon: ArrowLeftRight,
        roles: [Role.HRBP],
      },
      {
        title: "Transfer Move-Out",
        href: "/hrbp/transfers/move-out",
        icon: LogOut,
        roles: [Role.HRBP],
      },
      {
        title: "Transfer Move-In",
        href: "/hrbp/transfers/move-in",
        icon: LogIn,
        roles: [Role.HRBP],
      },
      {
        title: "Official Letters",
        href: "/hrbp/official-letters",
        icon: ScrollText,
        roles: [Role.HRBP],
      },
      {
        title: "Employee Self Service",
        href: "/hrbp/self-service",
        icon: Users,
        roles: [Role.HRBP],
      },
      {
        title: "Offboarding HRBP",
        href: "/hrbp/offboarding",
        icon: UserMinus,
        badgeKey: "pendingDiscontinuations",
        roles: [Role.HRBP],
      },
      {
        title: "Behavioral Issues",
        href: "/hrbp/behavioral-issues",
        icon: AlertTriangle,
        badgeKey: "pendingBehavioralIssues",
        roles: [Role.HRBP],
      },
      {
        title: "Pending Reviews",
        href: "/hrbp/reviews",
        icon: FileCheck,
        roles: [Role.HRBP],
        badgeKey: "pendingReviews",
      },
      {
        title: "Pending PIPs",
        href: "/hrbp/pips",
        icon: ClipboardClock,
        roles: [Role.HRBP],
        badgeKey: "pendingPips",
      },
      {
        title: "Pending Confirmations",
        href: "/hrbp/confirmations",
        icon: GraduationCap,
        roles: [Role.HRBP],
        badgeKey: "pendingConfirmations",
      },
    ],
  },
  {
    title: "HR Analytics",
    href: "/hrbp/analytics",
    icon: TrendingUp,
    roles: [Role.HRBP_HEAD],
    dashboard: "hr",
  },
];

/* 🧑‍💼 HRBP_HEAD DASHBOARD */
export const HRBP_HEAD_SIDEBAR_ITEMS: SidebarItem[] = [
  {
    title: "HR Dashboard",
    href: "/hrbp-head/dashboard",
    icon: LayoutDashboard,
    roles: [Role.HRBP_HEAD],
    dashboard: "hr",
  },
  {
    title: "Reports",
    href: "/hrbp-head/reports",
    icon: FileText,
    roles: [Role.HRBP_HEAD],
    dashboard: "hr",
  },
  {
    title: "Division Reports",
    icon: Eye,
    roles: [Role.HRBP_HEAD],
    dashboard: "hr",
    items: divisionReportItems("/hrbp-head/division-reports", Role.HRBP_HEAD),
  },
  {
    title: "Induction",
    href: "/hrbp-head/induction",
    icon: ClipboardCheck,
    roles: [Role.HRBP_HEAD],
    dashboard: "hr",
  },
  {
    title: "Employee Records",
    icon: Users,
    roles: [Role.HRBP_HEAD],
    dashboard: "hr",
    items: [
      {
        title: "All Employees",
        href: "/hrbp-head/employees",
        icon: Users,
        roles: [Role.HRBP_HEAD],
      },
      {
        title: "Probation Tracking",
        href: "/hrbp-head/probation",
        icon: GraduationCap,
        roles: [Role.HRBP_HEAD],
      },
      {
        title: "Division List",
        href: "/hrbp-head/divisions",
        icon: Building,
        roles: [Role.HRBP_HEAD],
      },
    ],
  },
  {
    title: "Onboarding Management",
    icon: UserPlus,
    roles: [Role.HRBP_HEAD],
    dashboard: "hr",
    items: [
      {
        title: "Local Onboarding",
        href: "/hrbp-head/onboarding/local",
        icon: Users,
        roles: [Role.HRBP_HEAD],
      },
      {
        title: "Expat Onboarding",
        href: "/hrbp-head/onboarding/expat",
        icon: Globe,
        roles: [Role.HRBP_HEAD],
      },
    ],
  },
  {
    title: "HR Operations",
    icon: ClipboardClock,
    roles: [Role.HRBP_HEAD],
    dashboard: "hr",
    items: [
      {
        title: "Candidate Management",
        href: "/hrbp-head/candidates",
        icon: Users,
        roles: [Role.HRBP_HEAD],
      },
      {
        title: "Internal Transfers",
        href: "/hrbp-head/transfers",
        icon: ArrowLeftRight,
        roles: [Role.HRBP_HEAD],
      },
      {
        title: "Behavioral Issues",
        href: "/hrbp/behavioral-issues",
        icon: AlertTriangle,
        badgeKey: "pendingBehavioralIssues",
        roles: [Role.HRBP_HEAD],
      },
      {
        title: "Pending Reviews",
        href: "/hrbp/reviews",
        icon: FileCheck,
        roles: [Role.HRBP_HEAD],
        badgeKey: "pendingReviews",
      },
      {
        title: "Pending PIPs",
        href: "/hrbp/pips",
        icon: ClipboardClock,
        roles: [Role.HRBP_HEAD],
        badgeKey: "pendingPips",
      },
      {
        title: "Pending Confirmations",
        href: "/hrbp/confirmations",
        icon: GraduationCap,
        roles: [Role.HRBP_HEAD],
        badgeKey: "pendingConfirmations",
      },
    ],
  },
  {
    title: "Probation Tracking",
    href: "/hrbp-head/probation",
    icon: GraduationCap,
    roles: [Role.HRBP_HEAD],
    dashboard: "hr",
  },
  {
    title: "Division List",
    href: "/hrbp-head/divisions",
    icon: Users,
    roles: [Role.HRBP_HEAD],
    dashboard: "hr",
  },
  {
    title: "Internal Transfers",
    href: "/hrbp-head/transfers",
    icon: ArrowLeftRight,
    roles: [Role.HRBP_HEAD],
    dashboard: "hr",
  },
  {
    title: "Official Letters",
    href: "/hrbp-head/official-letters",
    icon: FileText,
    roles: [Role.HRBP_HEAD],
    dashboard: "hr",
  },

  // {
  //   title: "Offer Management",
  //   href: "/hrbp-head/offers",
  //   icon: Mail,
  //   roles: [Role.HRBP_HEAD],
  //   dashboard: "hr",
  // },
  // {
  //   title: "HR Analytics",
  //   href: "/hrbp-head/analytics",
  //   icon: TrendingUp,
  //   roles: [Role.HRBP_HEAD],
  //   dashboard: "hr",
  // },
  // {
  //   title: "Employee Self Service",
  //   href: "/hrbp-head/self-service",
  //   icon: Users,
  //   roles: [Role.HRBP_HEAD],
  //   dashboard: "hr",
  // },

  // {
  //   title: "Division List",
  //   href: "/hrbp-head/divisions",
  //   icon: Users,
  //   roles: [Role.HRBP_HEAD],
  //   dashboard: "hr",
  // },
  {
    title: "Revenue Reports",
    href: "/hrbp-head/hr-revenue",
    icon: BarChart3,
    roles: [Role.HRBP_HEAD],
    dashboard: "hr",
  },
  {
    title: "Billing Periods",
    href: "/hrbp-head/billing-periods",
    icon: Calendar,
    roles: [Role.HRBP_HEAD],
    dashboard: "hr",
  },
];

/* 🤝 CLIENT SERVICE DASHBOARD (Head + Team) — read-only */
/* 📊 HR DATA ANALYST DASHBOARD — organisation-wide reporting (Super Admin report
   catalog + Client Service pending/aging reports), read-only divisions, billing
   periods, and billing data edits that go for approval */
const HR_DATA_ANALYST_ROLES = [Role.HR_DATA_ANALYST];

export const HR_DATA_ANALYST_SIDEBAR_ITEMS: SidebarItem[] = [
  {
    title: "Dashboard",
    href: "/hr-data-analyst/dashboard",
    icon: LayoutDashboard,
    roles: HR_DATA_ANALYST_ROLES,
    dashboard: "hr-data-analyst",
  },
  {
    title: "Reports",
    href: "/hr-data-analyst/reports",
    icon: FileText,
    roles: HR_DATA_ANALYST_ROLES,
    dashboard: "hr-data-analyst",
  },
  {
    title: "Custom Reports",
    href: "/hr-data-analyst/custom-reports",
    icon: FileBarChart,
    roles: HR_DATA_ANALYST_ROLES,
    dashboard: "hr-data-analyst",
  },
  {
    title: "Pending & Aging Reports",
    icon: Clock,
    roles: HR_DATA_ANALYST_ROLES,
    dashboard: "hr-data-analyst",
    items: [
      { title: "Pending Aging Report", href: "/hr-data-analyst/reports/aging", icon: Clock, roles: HR_DATA_ANALYST_ROLES },
      { title: "New Visa Applications", href: "/hr-data-analyst/reports/visa-applications", icon: Globe, roles: HR_DATA_ANALYST_ROLES },
      { title: "Health Checks", href: "/hr-data-analyst/reports/health-checks", icon: HeartPulse, roles: HR_DATA_ANALYST_ROLES },
      { title: "RV Applications", href: "/hr-data-analyst/reports/rv-applications", icon: IdCard, roles: HR_DATA_ANALYST_ROLES },
      { title: "RV Renewals", href: "/hr-data-analyst/reports/renewals", icon: RefreshCw, roles: HR_DATA_ANALYST_ROLES },
      { title: "Visa Cancellation & LE Reapply", href: "/hr-data-analyst/reports/visa-cancellations", icon: Ban, roles: HR_DATA_ANALYST_ROLES },
      { title: "Division Level", href: "/hr-data-analyst/reports/division-level", icon: Landmark, roles: HR_DATA_ANALYST_ROLES },
      { title: "Other Requests", href: "/hr-data-analyst/reports/other-requests", icon: ClipboardList, roles: HR_DATA_ANALYST_ROLES },
      { title: "Cancelled / Rejected", href: "/hr-data-analyst/reports/cancellations", icon: XCircle, roles: HR_DATA_ANALYST_ROLES },
      { title: "Missing Police Clearance", href: "/hr-data-analyst/reports/police-clearance", icon: FileSearch, roles: HR_DATA_ANALYST_ROLES },
    ],
  },
  {
    title: "Aging Alerts",
    href: "/hr-data-analyst/settings/aging-alerts",
    icon: BellRing,
    roles: HR_DATA_ANALYST_ROLES,
    dashboard: "hr-data-analyst",
  },
  {
    title: "Divisions",
    href: "/hr-data-analyst/divisions",
    icon: Building,
    roles: HR_DATA_ANALYST_ROLES,
    dashboard: "hr-data-analyst",
  },
  {
    title: "Billing Periods",
    href: "/hr-data-analyst/billing-periods",
    icon: Calendar,
    roles: [Role.HR_DATA_ANALYST],
    dashboard: "hr-data-analyst",
  },
  {
    title: "Visa Revenue Report",
    href: "/hr-data-analyst/visa-revenue",
    icon: BarChart3,
    roles: [Role.HR_DATA_ANALYST],
    dashboard: "hr-data-analyst",
  },
  {
    title: "All Employees",
    href: "/hr-data-analyst/employees",
    icon: Users,
    roles: [Role.HR_DATA_ANALYST],
    dashboard: "hr-data-analyst",
  },
  {
    title: "All Candidates",
    href: "/hr-data-analyst/candidates",
    icon: User,
    roles: [Role.HR_DATA_ANALYST],
    dashboard: "hr-data-analyst",
  },
  {
    title: "Employee Change Requests",
    href: "/hr-data-analyst/employee-change-requests",
    icon: UserCheck,
    roles: [Role.HR_DATA_ANALYST],
    dashboard: "hr-data-analyst",
  },
];

const CLIENT_SERVICE_ROLES = [Role.CLIENT_SERVICE_HEAD, Role.CLIENT_SERVICE_TEAM];

export const CLIENT_SERVICE_SIDEBAR_ITEMS: SidebarItem[] = [
  {
    title: "Dashboard",
    href: "/client-service/dashboard",
    icon: LayoutDashboard,
    roles: CLIENT_SERVICE_ROLES,
    dashboard: "client-service",
  },
  {
    title: "Employees",
    href: "/client-service/employees",
    icon: Users,
    roles: CLIENT_SERVICE_ROLES,
    dashboard: "client-service",
  },
  {
    title: "Candidates",
    href: "/client-service/candidates",
    icon: ClipboardList,
    roles: CLIENT_SERVICE_ROLES,
    dashboard: "client-service",
  },
  {
    title: "Divisions",
    href: "/client-service/divisions",
    icon: Building,
    roles: CLIENT_SERVICE_ROLES,
    dashboard: "client-service",
  },
  {
    title: "Induction Refreshers",
    href: "/client-service/induction",
    icon: ClipboardCheck,
    roles: CLIENT_SERVICE_ROLES,
    dashboard: "client-service",
  },
  {
    title: "Pending Aging Report",
    href: "/client-service/reports/aging",
    icon: Clock,
    roles: CLIENT_SERVICE_ROLES,
    dashboard: "client-service",
  },
  {
    title: "Aging Alerts",
    href: "/client-service/settings/aging-alerts",
    icon: BellRing,
    roles: CLIENT_SERVICE_ROLES,
    dashboard: "client-service",
  },
  {
    title: "New Visa Applications",
    href: "/client-service/reports/visa-applications",
    icon: Globe,
    roles: CLIENT_SERVICE_ROLES,
    dashboard: "client-service",
  },
  {
    title: "Health Checks",
    href: "/client-service/reports/health-checks",
    icon: HeartPulse,
    roles: CLIENT_SERVICE_ROLES,
    dashboard: "client-service",
  },
  {
    title: "RV Applications",
    href: "/client-service/reports/rv-applications",
    icon: IdCard,
    roles: CLIENT_SERVICE_ROLES,
    dashboard: "client-service",
  },
  {
    title: "RV Renewals",
    href: "/client-service/reports/renewals",
    icon: RefreshCw,
    roles: CLIENT_SERVICE_ROLES,
    dashboard: "client-service",
  },
  {
    title: "Visa Cancellation & LE Reapply",
    href: "/client-service/reports/visa-cancellations",
    icon: Ban,
    roles: CLIENT_SERVICE_ROLES,
    dashboard: "client-service",
  },
  {
    title: "Division Level",
    href: "/client-service/reports/division-level",
    icon: Landmark,
    roles: CLIENT_SERVICE_ROLES,
    dashboard: "client-service",
  },
  {
    title: "Other Requests",
    href: "/client-service/reports/other-requests",
    icon: ClipboardList,
    roles: CLIENT_SERVICE_ROLES,
    dashboard: "client-service",
  },
  {
    title: "Cancelled / Rejected",
    href: "/client-service/reports/cancellations",
    icon: XCircle,
    roles: CLIENT_SERVICE_ROLES,
    dashboard: "client-service",
  },
  {
    title: "Missing Police Clearance",
    href: "/client-service/reports/police-clearance",
    icon: FileSearch,
    roles: CLIENT_SERVICE_ROLES,
    dashboard: "client-service",
  },
  {
    title: "Revenue Reports",
    href: "/client-service/hr-revenue",
    icon: BarChart3,
    roles: [Role.CLIENT_SERVICE_HEAD],
    dashboard: "client-service",
  },
];

/* 🏢 DIVISION ER DASHBOARD (Division ER only – NOT Division Head) */
export const DIVISION_ER_SIDEBAR_ITEMS: SidebarItem[] = [
  {
    title: "Division Dashboard",
    href: "/division-er",
    icon: LayoutDashboard,
    roles: [Role.DIVISION_ER],
    dashboard: "division",
  },
  {
    title: "Employees",
    icon: Users,
    roles: [Role.DIVISION_ER],
    dashboard: "division",
    items: [
      {
        title: "Division Employees",
        href: "/division-er/employees",
        icon: Users,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Induction Booking",
        href: "/division-er/induction",
        icon: Calendar,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Onboarding",
        href: "/division-er/employee-onboarding",
        icon: UserPlus,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Bulk Onboarding",
        href: "/division-er/bulk-onboarding",
        icon: FileSpreadsheet,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Dependant Onboarding",
        href: "/division-er/dependant-onboarding/pending",
        icon: RefreshCw,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Rehire Reopen",
        href: "/division-er/rehire-reopen",
        icon: RefreshCw,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Offer Status",
        href: "/division-er/offer-candidates",
        icon: FileCheck,
        badgeKey: "pendingOffers",
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Resignations",
        href: "/division-er/resignations",
        icon: UserMinus,
        badgeKey: "pendingResignationEr",
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Offboarding Checklist",
        href: "/division-er/offboarding",
        icon: ClipboardCheck,
        badgeKey: "pendingDiscontinuations",
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Behavioral Issues",
        href: "/division-er/behavioral-issues",
        icon: AlertTriangle,
        badgeKey: "pendingBehavioralIssues",
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Unauthorized Absence",
        href: "/division-er/unauthorized-absence",
        icon: AlertTriangle,
        badgeKey: "pendingUnauthorizedAbsence",
        roles: [Role.DIVISION_ER],
      },
    ],
  },
  {
    title: "Supervisors",
    icon: UserCheck,
    roles: [Role.DIVISION_ER],
    dashboard: "division",
    items: [
      {
        title: "Assign Supervisor",
        href: "/division-er/assign-supervisor",
        icon: UserPlus,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Assigned Supervisors",
        href: "/division-er/assigned-supervisors",
        icon: Users,
        roles: [Role.DIVISION_ER],
      },
    ],
  },
  {
    title: "Visa & Immigration",
    icon: Globe,
    roles: [Role.DIVISION_ER],
    dashboard: "division",
    items: [
      {
        title: "LE Arrival & HCU",
        href: "/division-er/le-arrival-hcu",
        icon: Calendar,
        badgeKey: "leArrival",
        roles: [Role.DIVISION_ER],
      },
      {
        title: "WO Confirmation for LE/EV Process",
        href: "/division-er/pcec-approval",
        icon: Clock,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Entry Visa Stamp Review",
        href: "/division-er/entry-visa-stamp",
        icon: FileCheck,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "LE Reapply",
        href: "/division-er/le-reapply",
        icon: RefreshCw,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Re-Onboarding",
        href: "/division-er/re-onboarding",
        icon: RotateCcw,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Restamping",
        href: "/division-er/restamping",
        icon: Stamp,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "RV Renewal",
        href: "/division-er/rv-renewal",
        icon: RefreshCw,
        roles: [Role.DIVISION_ER],
      },
    ],
  },
  {
    title: "Payroll",
    icon: CreditCard,
    roles: [Role.DIVISION_ER],
    dashboard: "division",
    items: [
      {
        title: "Payroll Cycles",
        href: "/division-er/payroll-cycles",
        icon: Calendar,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Payroll Attendance",
        href: "/division-er/attendance",
        icon: ClipboardClock,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Division Payroll Rules",
        href: "/division-er/payroll-rules",
        icon: Settings,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Roster Config",
        href: "/division-er/roster",
        icon: Clock,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Billing Approvals",
        href: "/division-er/billing-periods",
        icon: Receipt,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Payroll Reports",
        href: "/division-er/payroll-reports",
        icon: FileBarChart,
        roles: [Role.DIVISION_ER],
      },
    ],
  },
  {
    title: "Documents",
    icon: ScrollText,
    roles: [Role.DIVISION_ER],
    dashboard: "division",
    items: [
      {
        title: "Official Letters",
        href: "/division-er/official-letters",
        icon: ScrollText,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Rejected Allowance Reviews",
        href: "/division-er/allowance-rejections",
        icon: FileText,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Transfer Move-Out",
        href: "/division-er/transfers/move-out",
        icon: LogOut,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Transfer Move-In",
        href: "/division-er/transfers/move-in",
        icon: LogIn,
        roles: [Role.DIVISION_ER],
      },
      {
        title: "Employee Self Service",
        href: "/division-er/self-service",
        icon: FileCheck,
        roles: [Role.DIVISION_ER],
      },
    ],
  },
];

/* 🔐 DIVISION HEAD DASHBOARD (approvals + employee onboarding) */
export const DIVISION_HEAD_SIDEBAR_ITEMS: SidebarItem[] = [
  {
    title: "Division Head Dashboard",
    href: "/division-head",
    icon: LayoutDashboard,
    roles: [Role.DIVISION_HEAD],
    dashboard: "division-head",
  },
  {
    title: "Employees",
    icon: Users,
    roles: [Role.DIVISION_HEAD],
    dashboard: "division-head",
    items: [
      {
        title: "Division Employees",
        href: "/division-head/employees",
        icon: Users,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Employee Onboarding",
        href: "/division-head/employee-onboarding",
        icon: UserPlus,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Bulk Onboarding",
        href: "/division-head/bulk-onboarding",
        icon: FileSpreadsheet,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Dependant Onboarding",
        href: "/division-head/dependant-onboarding/pending",
        icon: Users,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Induction Booking",
        href: "/division-head/induction",
        icon: ClipboardCheck,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Rehire Compliance Approvals",
        href: "/division-head/rehire-approvals",
        icon: RefreshCw,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Rehire Reopen",
        href: "/division-head/rehire-reopen",
        icon: RefreshCw,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Offer Status",
        href: "/division-head/offer-candidates",
        icon: FileCheck,
        badgeKey: "pendingOffers",
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Joined Candidates",
        href: "/division-head/joined-candidates",
        icon: UserCheck,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Resignations",
        href: "/division-head/resignations",
        icon: UserMinus,
        badgeKey: "pendingResignationHead",
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Cancel/Withdraw Approvals",
        href: "/division-head/cancel-withdraw-approvals",
        icon: Ban,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Reopen Approvals",
        href: "/division-head/reopen-approvals",
        icon: RotateCcw,
        roles: [Role.DIVISION_HEAD],
      },
    ],
  },
  {
    title: "HR Reviews",
    icon: FileCheck,
    roles: [Role.DIVISION_HEAD],
    dashboard: "division-head",
    items: [
      {
        title: "Pending Reviews",
        href: "/division-head/reviews",
        icon: FileCheck,
        badgeKey: "pendingReviews",
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Pending Confirmations",
        href: "/division-head/confirmations",
        icon: GraduationCap,
        badgeKey: "pendingConfirmations",
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Adhoc Reviews",
        href: "/division-head/adhoc-reviews",
        icon: TrendingUp,
        badgeKey: "pendingAdhocReviews",
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Behavioral Issues",
        href: "/division-head/behavioral-issues",
        icon: AlertTriangle,
        badgeKey: "pendingBehavioralIssues",
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Unauthorized Absence",
        href: "/division-head/unauthorized-absence",
        icon: AlertTriangle,
        badgeKey: "pendingUnauthorizedAbsence",
        roles: [Role.DIVISION_HEAD],
      },
    ],
  },
  {
    title: "Visa",
    icon: Globe,
    roles: [Role.DIVISION_HEAD],
    dashboard: "division-head",
    items: [
      {
        title: "WO Confirmation for LE/EV Process",
        href: "/division-head/pcec-approval",
        icon: Clock,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "LE Arrival & HCU",
        href: "/division-head/le-arrival-hcu",
        icon: Calendar,
        badgeKey: "leArrival",
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Restamping",
        href: "/division-head/restamping",
        icon: Stamp,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "RV Renewal",
        href: "/division-head/rv-renewal",
        icon: RefreshCw,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "LE Reapply",
        href: "/division-head/le-reapply",
        icon: RotateCcw,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Re-Onboarding",
        href: "/division-head/re-onboarding",
        icon: RotateCcw,
        roles: [Role.DIVISION_HEAD],
      },
    ],
  },
  {
    title: "Payroll",
    icon: CreditCard,
    roles: [Role.DIVISION_HEAD],
    dashboard: "division-head",
    items: [
      {
        title: "Payroll Attendance",
        href: "/division-head/attendance",
        icon: ClipboardClock,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Division Payroll Rules",
        href: "/division-head/payroll-rules",
        icon: Settings,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Payroll Approval",
        href: "/division-head/payroll-approval",
        icon: CheckCircle,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Attendance Review",
        href: "/division-head/attendance-review",
        icon: ClipboardCheck,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Roster Config",
        href: "/division-head/roster",
        icon: Clock,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Billing Approvals",
        href: "/division-head/billing-periods",
        icon: Receipt,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Payroll Reports",
        href: "/division-head/payroll-reports",
        icon: FileBarChart,
        roles: [Role.DIVISION_HEAD],
      },
    ],
  },
  {
    title: "Documents",
    icon: ScrollText,
    roles: [Role.DIVISION_HEAD],
    dashboard: "division-head",
    items: [
      {
        title: "Official Letters",
        href: "/division-head/official-letters",
        icon: Mail,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Rejected Allowance Reviews",
        href: "/division-head/allowance-rejections",
        icon: FileText,
        roles: [Role.DIVISION_HEAD],
      },
      {
        title: "Move-Out Approvals",
        href: "/division-head/transfers/move-out",
        icon: LogOut,
        roles: [Role.DIVISION_HEAD],
      },
    ],
  },
];

/* 💼 PAYROLL DASHBOARD */
export const PAYROLL_SIDEBAR_ITEMS: SidebarItem[] = [
  {
    title: "Payroll Cycles",
    href: "/payroll",
    icon: CreditCard,
    roles: [
      Role.PAYROLL_HEAD,
      Role.PAYROLL_ADMINISTRATOR,
      Role.PAYROLL_TEAM,
      Role.PAYROLL_ANALYST,
      Role.PAYROLL_COMPLIANCE_OFFICER,
    ],
    dashboard: "payroll",
  },
  {
    title: "Processing",
    icon: Calculator,
    roles: [
      Role.PAYROLL_HEAD,
      Role.PAYROLL_ADMINISTRATOR,
      Role.PAYROLL_TEAM,
      Role.PAYROLL_ANALYST,
    ],
    dashboard: "payroll",
    items: [
      {
        title: "Payroll Calculation",
        href: "/payroll/calculation",
        icon: Calculator,
        roles: [
          Role.PAYROLL_HEAD,
          Role.PAYROLL_ADMINISTRATOR,
          Role.PAYROLL_TEAM,
        ],
      },
      {
        title: "Payroll Review",
        href: "/payroll/review",
        icon: FileSearch,
        roles: [
          Role.PAYROLL_HEAD,
          Role.PAYROLL_ADMINISTRATOR,
          Role.PAYROLL_ANALYST,
          Role.PAYROLL_TEAM,
        ],
      },
      {
        title: "All Employees",
        href: "/payroll/employees",
        icon: Users,
        roles: [Role.PAYROLL_ANALYST, Role.PAYROLL_HEAD],
      },
      {
        title: "Employee Change Requests",
        href: "/payroll/employee-change-requests",
        icon: UserCheck,
        roles: [Role.PAYROLL_ANALYST, Role.PAYROLL_HEAD],
      },
      {
        title: "Employee Master Data",
        href: "/payroll/employee-master",
        icon: Users,
        roles: [
          Role.PAYROLL_ANALYST,
          Role.PAYROLL_HEAD,
          Role.PAYROLL_ADMINISTRATOR,
        ],
      },
      {
        title: "Billing Periods",
        href: "/payroll/billing-periods",
        icon: Calendar,
        roles: [Role.PAYROLL_HEAD, Role.PAYROLL_TEAM, Role.PAYROLL_ANALYST],
      },
    ],
  },
  {
    title: "Configuration",
    icon: Settings,
    roles: [Role.PAYROLL_HEAD, Role.PAYROLL_ADMINISTRATOR],
    dashboard: "payroll",
    items: [
      {
        title: "Division Rules",
        href: "/payroll/rules",
        icon: Settings,
        roles: [Role.PAYROLL_HEAD, Role.PAYROLL_ADMINISTRATOR],
      },
      {
        title: "Roster Config",
        href: "/payroll/roster",
        icon: Clock,
        roles: [Role.PAYROLL_HEAD, Role.PAYROLL_ADMINISTRATOR],
      },
      {
        title: "Reviewer Assignments",
        href: "/payroll/reviewer-assignments",
        icon: UserCheck,
        roles: [Role.PAYROLL_HEAD],
      },
    ],
  },
  {
    title: "Reports & Compliance",
    icon: FileBarChart,
    roles: [
      Role.PAYROLL_HEAD,
      Role.PAYROLL_ANALYST,
      Role.PAYROLL_COMPLIANCE_OFFICER,
      Role.HRBP,
      Role.HRBP_HEAD,
    ],
    dashboard: "payroll",
    items: [
      {
        title: "Compliance Reports",
        href: "/payroll/reports",
        icon: FileBarChart,
        roles: [
          Role.PAYROLL_HEAD,
          Role.PAYROLL_COMPLIANCE_OFFICER,
          Role.PAYROLL_ANALYST,
        ],
      },
      {
        title: "Health Check Completion Report",
        href: "/payroll/reports/health-check-completion",
        icon: FileSpreadsheet,
        roles: [
          Role.PAYROLL_HEAD,
          Role.PAYROLL_COMPLIANCE_OFFICER,
          Role.PAYROLL_ANALYST,
        ],
      },
      {
        title: "Internal Transfers Report",
        href: "/payroll/reports/internal-transfers",
        icon: ArrowLeftRight,
        roles: [
          Role.PAYROLL_HEAD,
          Role.PAYROLL_COMPLIANCE_OFFICER,
          Role.PAYROLL_ANALYST,
        ],
      },
      {
        title: "HR Revenue Report",
        href: "/payroll/hr-revenue",
        icon: BarChart3,
        roles: [Role.PAYROLL_HEAD],
      },
      {
        title: "Bank File Generation",
        href: "/payroll/bank-files",
        icon: Landmark,
        roles: [Role.PAYROLL_HEAD],
      },
      {
        title: "Review Checklist",
        href: "/payroll/checklist",
        icon: ClipboardList,
        roles: [Role.PAYROLL_ANALYST],
      },
      {
        title: "Offboarding Checklist",
        href: "/payroll/offboarding",
        icon: UserMinus,
        badgeKey: "pendingDiscontinuations",
        roles: [Role.PAYROLL_HEAD, Role.PAYROLL_TEAM],
      },
      {
        title: "Payroll Exceptions",
        href: "/payroll/exceptions",
        icon: AlertTriangle,
        roles: [
          Role.PAYROLL_HEAD,
          Role.PAYROLL_ANALYST,
          Role.HRBP,
          Role.HRBP_HEAD,
        ],
      },
      {
        title: "Confirmation Status",
        href: "/payroll/confirmation-status",
        icon: ClipboardCheck,
        roles: [Role.PAYROLL_HEAD, Role.HRBP, Role.HRBP_HEAD],
      },
    ],
  },
];

/* 🛂 VISA – dashboard, applications, reviewer, approver, poea */
const VISA_HREF_ICON: Record<string, typeof Globe> = {
  "/visa": Globe,
  "/finance/petty-cash": Coins,
  "/visa/applications": IdCard,
  "/visa/reviewer": FileSearch,
  "/visa/reviewer/restamping": Stamp,
  "/visa/approver/restamping": Stamp,
  "/visa/approver/le-reapply": RotateCcw,
  "/visa/team-head/le-reapply": RotateCcw,
  "/visa/approver": Globe,
  "/visa/poea": FileText,
  "/visa/poea/le-batch": ClipboardClock,
  "/visa/team-head/poea/pending": FileText,
  "/visa/team/poea/pending": FileText,
  "/visa/team/petty-cash": Coins,
  "/visa/team-head/petty-cash": Coins,
  "/visa/team-head/visa-revenue": BarChart3,
  "/visa/team-head/rv-renewal-tracker": LayoutList,
  "/visa/team/rv-renewal-tracker": LayoutList,
  "/visa/team-head/rv-billing-config": Settings,
  "/visa/team-head/embassies": Building,
  "/visa/team/embassies": Building,
  "/visa/team-head/employee-change-requests": UserCheck,
  "/visa/team-head/rv-extension-restriction": CalendarClock,
  "/visa/team/rv-billing-config": Settings,
  "/visa/reviewer/rv-billing-config": Settings,
  "/visa/approver/rv-billing-config": Settings,
  "/visa/poea/rv-billing-config": Settings,
  "/visa/reviewer/document-signatory-rules": FileSignature,
  "/visa/approver/document-signatory-rules": FileSignature,
  "/visa/team/le-workorder": FileText,
  "/visa/team/pcec": FileCheck,
  "/visa/team/die": Send,
  "/visa/team/police-clearance": FileCheck,
  "/visa/team/hcu-booking": CheckCircle,
  "/visa/team-head/hcu-booking": CheckCircle,
  "/visa/team/arrival-letters": Plane,
  "/visa/team-head/arrival-letters": Plane,
  "/super-admin/arrival-letters": Plane,
  "/executive/arrival-letters": Plane,
  "/visa/team/passport-acknowledgement": FileSignature,
  "/visa/team/rv": Building,
  "/visa/team/rv-request-batch": FileCheck,
  "/visa/team/employees": User,
  "/visa/team/billing-periods": Calendar,
  "/visa/team/hcu": CheckCircle,
  "/visa/reviewer/dependant-onboarding": Users,
  "/visa/approver/dependant-onboarding": Users,
  "/visa/team-head/dependant-onboarding": Users,
  "/visa/team-head/cancel-withdraw-approvals": Ban,
  "/visa/team-head/reopen-approvals": RotateCcw,
};

export const VISA_SIDEBAR_ITEMS: SidebarItem[] = VISA_SIDEBAR_RAW.map(
  (item) => ({
    title: item.title,
    href: item.href,
    icon: VISA_HREF_ICON[item.href] ?? FileText,
    roles: item.roles,
    badgeKey: item.badgeKey,
    dashboard: "visa" as const,
  }),
);

/* 🧾 ONBOARDING DASHBOARD */
export const ONBOARDING_SIDEBAR_ITEMS: SidebarItem[] = [
  {
    title: "Withdrawal Approvals",
    href: "/onboarding/cancel-withdraw-approvals",
    icon: Ban,
    roles: [Role.ONBOARDING_HEAD, Role.ONBOARDING_APPROVER],
    dashboard: "onboarding",
  },
  {
    title: "Reopen Approvals",
    href: "/onboarding/reopen-approvals",
    icon: RotateCcw,
    roles: [Role.ONBOARDING_HEAD, Role.ONBOARDING_APPROVER],
    dashboard: "onboarding",
  },
  {
    title: "HR Revenue Report",
    href: "/onboarding/hr-revenue",
    icon: BarChart3,
    roles: [Role.ONBOARDING_HEAD],
    dashboard: "onboarding",
  },
  {
    title: "Billing Periods",
    href: "/onboarding/billing-periods",
    icon: Calendar,
    roles: [Role.ONBOARDING_HEAD],
    dashboard: "onboarding",
  },
  {
    title: "Offer Auto-Withdrawal",
    href: "/onboarding/offer-auto-withdrawal",
    icon: CalendarClock,
    roles: [Role.ONBOARDING_HEAD],
    dashboard: "onboarding",
  },
  {
    title: "Review Onboarding",
    href: "/onboarding/reviewer",
    icon: FileSearch,
    roles: [Role.ONBOARDING_REVIEWER],
    dashboard: "onboarding",
  },
  {
    title: "Approve Onboarding",
    href: "/onboarding/approver",
    icon: CheckCircle,
    roles: [Role.ONBOARDING_APPROVER],
    dashboard: "onboarding",
  },
  {
    title: "Onboarding Queue",
    href: "/onboarding/queue",
    icon: ClipboardClock,
    roles: [Role.ONBOARDING_REVIEWER, Role.ONBOARDING_APPROVER],
    dashboard: "onboarding",
  },
  {
    title: "Offer Accepted",
    href: "/onboarding/reviewer/offer-accepted",
    icon: FileCheck,
    badgeKey: "offerAccepted",
    roles: [Role.ONBOARDING_REVIEWER],
    dashboard: "onboarding",
  },
  {
    title: "Contract Renewals",
    href: "/onboarding/contract-renewals",
    icon: FileSignature,
    badgeKey: "pendingLocalContractRenewals",
    roles: [Role.ONBOARDING_REVIEWER, Role.ONBOARDING_APPROVER],
    dashboard: "onboarding",
  },
  {
    title: "Induction",
    href: "/onboarding/induction",
    icon: ClipboardCheck,
    roles: [Role.ONBOARDING_REVIEWER, Role.ONBOARDING_HEAD],
    dashboard: "onboarding",
  },
  {
    title: "Re-Onboarding",
    href: "/onboarding/reviewer/re-onboarding",
    icon: RotateCcw,
    roles: [Role.ONBOARDING_REVIEWER],
    dashboard: "onboarding",
  },
  {
    title: "Document Signatory Rules",
    href: "/onboarding/reviewer/document-signatory-rules",
    icon: FileSignature,
    roles: [Role.ONBOARDING_REVIEWER],
    dashboard: "onboarding",
  },
  {
    title: "Re-Onboarding",
    href: "/onboarding/approver/re-onboarding",
    icon: RotateCcw,
    roles: [Role.ONBOARDING_APPROVER],
    dashboard: "onboarding",
  },
  {
    title: "Document Signatory Rules",
    href: "/onboarding/approver/document-signatory-rules",
    icon: FileSignature,
    roles: [Role.ONBOARDING_APPROVER],
    dashboard: "onboarding",
  },
];

/* 👔 EXECUTIVE DASHBOARD */
export const EXECUTIVE_SIDEBAR_ITEMS: SidebarItem[] = [
  {
    title: "Executive Dashboard",
    href: "/executive",
    icon: LayoutDashboard,
    roles: [
      Role.GM,
      Role.CEO,
      Role.SENIOR_MANAGER_HR,
      Role.COO,
      Role.GENERAL_HR_MANAGER,
    ],
    dashboard: "executive",
  },
  {
    title: "Rehire Reopen Approvals",
    href: "/executive/rehire-reopen-approvals",
    icon: RefreshCw,
    roles: [Role.GM, Role.GENERAL_HR_MANAGER],
    dashboard: "executive",
  },
  {
    title: "Induction Dashboard",
    href: "/executive/induction",
    icon: ClipboardCheck,
    roles: [Role.GM, Role.GENERAL_HR_MANAGER],
    dashboard: "executive",
  },
  {
    title: "Analytics & Overview",
    icon: TrendingUp,
    roles: [
      Role.GM,
      Role.CEO,
      Role.SENIOR_MANAGER_HR,
      Role.COO,
      Role.GENERAL_HR_MANAGER,
    ],
    dashboard: "executive",
    items: [
      {
        title: "Company Analytics",
        href: "/executive/analytics",
        icon: TrendingUp,
        roles: [
          Role.GM,
          Role.CEO,
          Role.SENIOR_MANAGER_HR,
          Role.COO,
          Role.GENERAL_HR_MANAGER,
        ],
        disabled: true,
      },
      {
        title: "Financial Overview",
        href: "/executive/finance",
        icon: Banknote,
        roles: [
          Role.GM,
          Role.CEO,
          Role.SENIOR_MANAGER_HR,
          Role.COO,
          Role.GENERAL_HR_MANAGER,
        ],
        disabled: true,
      },
      {
        title: "Operational Metrics",
        href: "/executive/operations",
        icon: Calculator,
        roles: [
          Role.GM,
          Role.CEO,
          Role.SENIOR_MANAGER_HR,
          Role.COO,
          Role.GENERAL_HR_MANAGER,
        ],
        disabled: true,
      },
      {
        title: "Reports",
        href: "/executive/reports",
        icon: FileText,
        roles: [
          Role.GM,
          Role.CEO,
          Role.SENIOR_MANAGER_HR,
          Role.COO,
          Role.GENERAL_HR_MANAGER,
        ],
      },
      {
        title: "KPIs & Metrics",
        href: "/executive/kpis",
        icon: Target,
        roles: [
          Role.GM,
          Role.CEO,
          Role.SENIOR_MANAGER_HR,
          Role.COO,
          Role.GENERAL_HR_MANAGER,
        ],
        disabled: true,
      },
    ],
  },
  {
    title: "People",
    icon: Users,
    roles: [
      Role.GM,
      Role.CEO,
      Role.SENIOR_MANAGER_HR,
      Role.COO,
      Role.GENERAL_HR_MANAGER,
    ],
    dashboard: "executive",
    items: [
      {
        title: "All Candidates",
        href: "/executive/total",
        icon: Users,
        roles: [
          Role.GM,
          Role.CEO,
          Role.SENIOR_MANAGER_HR,
          Role.COO,
          Role.GENERAL_HR_MANAGER,
        ],
      },
      {
        title: "Divisions",
        href: "/executive/divisions",
        icon: Building,
        roles: [
          Role.GM,
          Role.CEO,
          Role.SENIOR_MANAGER_HR,
          Role.COO,
          Role.GENERAL_HR_MANAGER,
        ],
      },
      {
        title: "All Employees",
        href: "/executive/employees",
        icon: User,
        roles: [
          Role.GM,
          Role.CEO,
          Role.SENIOR_MANAGER_HR,
          Role.COO,
          Role.GENERAL_HR_MANAGER,
        ],
      },
    ],
  },
  {
    title: "Approvals",
    icon: CheckCircle,
    roles: [
      Role.GM,
      Role.CEO,
      Role.SENIOR_MANAGER_HR,
      Role.COO,
      Role.GENERAL_HR_MANAGER,
    ],
    dashboard: "executive",
    items: [
      {
        title: "Allowance Approvals",
        href: "/executive/allowance-approvals",
        icon: FileCheck,
        badgeKey: "pendingGmAllowance",
        roles: [
          Role.GM,
          Role.CEO,
          Role.SENIOR_MANAGER_HR,
          Role.COO,
          Role.GENERAL_HR_MANAGER,
        ],
      },
      {
        title: "Performance",
        href: "/executive/performance",
        icon: Award,
        badgeKey: "pendingGmPerformance",
        roles: [Role.GM, Role.GENERAL_HR_MANAGER],
      },
      {
        title: "Service Letters",
        href: "/executive/service-letters",
        icon: FileSignature,
        badgeKey: "pendingGmServiceLetters",
        roles: [Role.GM, Role.GENERAL_HR_MANAGER],
      },
      {
        title: "Contract Renewals",
        href: "/executive/contract-renewal-approvals",
        icon: FileSignature,
        badgeKey: "pendingGmContractRenewal",
        roles: [Role.GM, Role.GENERAL_HR_MANAGER],
      },
      // {
      //   title: "General Contracts",
      //   href: "/executive/general-contract",
      //   icon: FileSignature,
      //   badgeKey: "pendingGeneralContracts",
      //   roles: [Role.CEO, Role.COO, Role.GM, Role.GENERAL_HR_MANAGER],
      // },
      {
        title: "Visa Cancellations",
        href: "/executive/visa-cancellations",
        icon: UserMinus,
        badgeKey: "pendingGmVisaCancellations",
        roles: [Role.GM, Role.GENERAL_HR_MANAGER],
      },
      {
        title: "Behavioral Issues",
        href: "/executive/behavioral-issues",
        icon: AlertTriangle,
        badgeKey: "pendingBehavioralLetters",
        roles: [
          Role.CEO,
          Role.SENIOR_MANAGER_HR,
          Role.GM,
          Role.GENERAL_HR_MANAGER,
        ],
      },
      {
        title: "Unauthorized Absence",
        href: "/executive/unauthorized-absence",
        icon: AlertTriangle,
        badgeKey: "pendingUnauthorizedAbsence",
        roles: [Role.GM, Role.GENERAL_HR_MANAGER],
      },
      {
        title: "Official Letter Approvals",
        href: "/executive/official-letters",
        icon: ScrollText,
        badgeKey: "pendingOfficialLetters",
        roles: [
          Role.GM,
          Role.CEO,
          Role.SENIOR_MANAGER_HR,
          Role.COO,
          Role.GENERAL_HR_MANAGER,
        ],
      },
      {
        title: "Internal Transfer Letters",
        href: "/executive/internal-transfer-letters",
        icon: ArrowLeftRight,
        roles: [
          Role.GM,
          Role.CEO,
          Role.SENIOR_MANAGER_HR,
          Role.COO,
          Role.GENERAL_HR_MANAGER,
        ],
      },
      {
        title: "Daily Arrival Letters",
        href: "/executive/arrival-letters",
        icon: Plane,
        badgeKey: "pendingArrivalLetters",
        roles: [Role.GM, Role.SUPER_ADMIN],
      },
      {
        title: "CEO Payroll Approval",
        href: "/executive/ceo-payroll-approval",
        icon: Crown,
        roles: [Role.CEO],
      },
      {
        title: "Offer Letter Approval (Local Employees)",
        href: "/executive/sm-hr-approvals",
        icon: CheckCircle,
        roles: [Role.GENERAL_HR_MANAGER],
      },
      {
        title: "Employment Contract Approval (Local Employees)",
        href: "/executive/gm-approvals",
        icon: CheckCircle,
        roles: [Role.GENERAL_HR_MANAGER, Role.GM],
      },
    ],
  },
  {
    title: "Visa Operations",
    icon: Globe,
    roles: [Role.CEO, Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER],
    dashboard: "executive",
    items: [
      {
        title: "PCEC Batches",
        href: "/executive/pcec-batches",
        icon: FileCheck,
        badgeKey: "pcecOpenBatches",
        roles: [Role.CEO],
      },
      {
        title: "DIE Batches",
        href: "/executive/die",
        icon: Send,
        badgeKey: "dieOpenBatches",
        roles: [Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER],
      },
      {
        title: "PCEC Renewal",
        href: "/executive/pcec-renewal",
        icon: FileCheck,
        roles: [Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER],
      },
      {
        title: "Invitation Letters",
        href: "/executive/invitation-letters",
        icon: FileText,
        badgeKey: "invitationLetters",
        roles: [Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER],
      },
      {
        title: "Dependant Onboarding",
        href: "/executive/dependant-onboarding/pending",
        icon: Users,
        roles: [Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER],
      },
      {
        title: "Dependant Invitation Letters",
        href: "/executive/dependant-invitation-letters",
        icon: FileText,
        roles: [Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER],
      },
      {
        title: "POEA Batches",
        href: "/executive/poea-batches",
        icon: FileSignature,
        roles: [Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER],
      },
      {
        title: "RV Pending Approval",
        href: "/executive/rv-pending-approval",
        icon: FileCheck,
        badgeKey: "rvPending",
        roles: [Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER],
      },
      {
        title: "LE Batches",
        href: "/executive/le-batches",
        icon: FileSignature,
        roles: [Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER],
      },
    ],
  },

  {
    title: "Official Letters",
    href: "/executive/official-letters",
    icon: FileText,
    roles: [
      Role.GM,
      Role.CEO,
      Role.SENIOR_MANAGER_HR,
      Role.COO,
      Role.GENERAL_HR_MANAGER,
    ],
    dashboard: "executive",
  },
  {
    title: "Signatory Documents",
    href: "/executive/pending-signatory-documents",
    icon: FileSignature,
    roles: [
      Role.GM,
      Role.CEO,
      Role.SENIOR_MANAGER_HR,
      Role.COO,
      Role.GENERAL_HR_MANAGER,
    ],
    dashboard: "executive",
  },
  {
    title: "Finance Operations",
    icon: Banknote,
    roles: [Role.SENIOR_MANAGER_HR, Role.GM, Role.GENERAL_HR_MANAGER],
    dashboard: "executive",
    items: [
      {
        title: "Petty Cash",
        href: "/executive/petty-cash",
        icon: Coins,
        badgeKey: "pendingPettyCash",
        roles: [Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER],
      },
      {
        title: "HR Revenue Summary",
        href: "/executive/hr-revenue",
        icon: BarChart3,
        roles: [Role.SENIOR_MANAGER_HR, Role.GM, Role.GENERAL_HR_MANAGER],
      },
      {
        title: "Visa Revenue Summary",
        href: "/executive/visa-revenue",
        icon: BarChart3,
        roles: [Role.GM],
      },
      {
        title: "Payroll Approval",
        href: "/executive/payroll-approval",
        icon: CreditCard,
        roles: [Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER],
      },
      {
        title: "Billing Approvals",
        href: "/executive/billing-periods",
        icon: Receipt,
        roles: [Role.SENIOR_MANAGER_HR, Role.GM, Role.GENERAL_HR_MANAGER],
      },
    ],
  },
];

/* 👨‍💻 EMPLOYEE DASHBOARD */
export const EMPLOYEE_SIDEBAR_ITEMS: SidebarItem[] = [
  {
    title: "My Dashboard",
    href: "/employee/dashboard",
    icon: LayoutDashboard,
    roles: [Role.EMPLOYEE],
    dashboard: "employee",
  },
  {
    title: "Supervisor",
    href: "/employee/supervisor/dashboard",
    icon: Users,
    roles: [Role.EMPLOYEE],
    dashboard: "employee",
    showOnlyWhenHasSubordinates: true,
    items: [
      {
        title: "Dashboard",
        href: "/employee/supervisor/dashboard",
        icon: LayoutDashboard,
        roles: [Role.EMPLOYEE],
      },
      {
        title: "Subordinates",
        href: "/employee/supervisor/subordinates",
        icon: Users,
        roles: [Role.EMPLOYEE],
      },
      {
        title: "Reviews",
        href: "/employee/supervisor/reviews",
        icon: FileCheck,
        roles: [Role.EMPLOYEE],
      },
      {
        title: "PIPs",
        href: "/employee/supervisor/pips",
        icon: ClipboardClock,
        roles: [Role.EMPLOYEE],
      },
      {
        title: "Confirmations",
        href: "/employee/supervisor/confirmations",
        icon: GraduationCap,
        roles: [Role.EMPLOYEE],
      },
      {
        title: "Resignations",
        href: "/employee/supervisor/resignations",
        icon: UserMinus,
        badgeKey: "pendingResignations",
        roles: [Role.EMPLOYEE],
      },
      {
        title: "Behavioral Issues",
        href: "/employee/supervisor/behavioral-issues",
        icon: AlertTriangle,
        roles: [Role.EMPLOYEE],
      },
      {
        title: "Adhoc Review",
        href: "/employee/supervisor/adhoc-reviews",
        icon: TrendingUp,
        roles: [Role.EMPLOYEE],
      },
    ],
  },
  {
    title: "My Profile",
    href: "/employee/profile",
    icon: User,
    roles: [Role.EMPLOYEE],
    dashboard: "employee",
  },
  {
    title: "My Documents",
    href: "/employee/documents",
    icon: FolderOpen,
    roles: [Role.EMPLOYEE],
    dashboard: "employee",
  },
  {
    title: "Self Service Requests",
    href: "/employee/self-service",
    icon: FileCheck,
    roles: [Role.EMPLOYEE],
    dashboard: "employee",
  },
  {
    title: "Payslips",
    href: "/employee/payslips",
    icon: CreditCard,
    roles: [Role.EMPLOYEE],
    dashboard: "employee",
  },
  {
    title: "Leave Management",
    href: "/employee/leave",
    icon: Calendar,
    roles: [Role.EMPLOYEE],
    dashboard: "employee",
  },
  {
    title: "My Performance",
    href: "/employee/performance",
    icon: Award,
    badgeKey: "employeePerformancePending",
    roles: [Role.EMPLOYEE],
    dashboard: "employee",
  },
  {
    title: "My Allowances",
    href: "/employee/allowances",
    icon: Coins,
    roles: [Role.EMPLOYEE],
    dashboard: "employee",
  },
  {
    title: "Behavioral Issues",
    href: "/employee/behavioral-issues",
    icon: AlertTriangle,
    roles: [Role.EMPLOYEE],
    dashboard: "employee",
    hideWhenHasSubordinates: true,
  },
  {
    title: "Unauthorized Absence",
    href: "/employee/unauthorized-absence",
    icon: AlertTriangle,
    badgeKey: "pendingUnauthorizedAbsence",
    roles: [Role.EMPLOYEE],
    dashboard: "employee",
  },
  {
    title: "Resignations",
    href: "/employee/resignations",
    icon: UserMinus,
    roles: [Role.EMPLOYEE],
    dashboard: "employee",
  },
  {
    title: "Notifications",
    href: "/employee/notifications",
    icon: Bell,
    roles: [Role.EMPLOYEE],
    dashboard: "employee",
  },
  {
    title: "Official Letters",
    href: "/employee/official-letters",
    icon: ScrollText,
    roles: [Role.EMPLOYEE],
    dashboard: "employee",
  },
];

/* 🎓 CANDIDATE DASHBOARD */
export const CANDIDATE_SIDEBAR_ITEMS: SidebarItem[] = [
  {
    title: "My Applications",
    href: "/candidate/dashboard",
    icon: LayoutDashboard,
    roles: [Role.CANDIDATE],
    dashboard: "candidate",
  },
  {
    title: "Documents",
    href: "/candidate/documents",
    icon: FileText,
    roles: [Role.CANDIDATE],
    dashboard: "candidate",
  },
  {
    title: "Offer Letters",
    href: "/candidate/offers",
    icon: Mail,
    roles: [Role.CANDIDATE],
    dashboard: "candidate",
  },
  // {
  //   title: "Onboarding Progress",
  //   href: "/candidate/onboarding",
  //   icon: UserPlus,
  //   roles: [Role.CANDIDATE],
  //   dashboard: "candidate",
  // },
  {
    title: "Profile Information",
    href: "/candidate/profile",
    icon: User,
    roles: [Role.CANDIDATE],
    dashboard: "candidate",
  },
];

const GLOBAL_USER_GUIDELINE_ITEM: SidebarItem = {
  title: "User Guideline",
  href: "/user-guideline",
  icon: BookOpen,
  roles: Object.values(Role) as Role[],
};

// ==================== HELPER FUNCTIONS ====================

/* GET SIDEBAR ITEMS BASED ON ROLE */
export function getSidebarItemsForUser(
  userRole: Role,
  _userPermissions: Record<string, { canRead: boolean; canWrite: boolean }>,
): SidebarItem[] {
  // Get the appropriate sidebar items based on role
  let sidebarItems: SidebarItem[] = [];

  switch (userRole) {
    case Role.SUPER_ADMIN:
      sidebarItems = SUPER_ADMIN_SIDEBAR_ITEMS;
      break;
    case Role.FINANCE_TEAM:
    case Role.FINANCE_HEAD:
    case Role.FINANCE_CONTROLLER:
      sidebarItems = FINANCE_SIDEBAR_ITEMS;
      break;
    case Role.HR_OPS:
      sidebarItems = HR_OPS_SIDEBAR_ITEMS;
      break;
    case Role.HR_MANAGER:
      sidebarItems = HR_MANAGER_SIDEBAR_ITEMS;
      break;
    case Role.HRBP:
      sidebarItems = HR_SIDEBAR_ITEMS;
      break;
    case Role.HRBP_HEAD:
      sidebarItems = HRBP_HEAD_SIDEBAR_ITEMS;
      break;
    case Role.CLIENT_SERVICE_HEAD:
    case Role.CLIENT_SERVICE_TEAM:
      sidebarItems = CLIENT_SERVICE_SIDEBAR_ITEMS;
      break;
    case Role.HR_DATA_ANALYST:
      sidebarItems = HR_DATA_ANALYST_SIDEBAR_ITEMS;
      break;
    case Role.DIVISION_ER:
      sidebarItems = DIVISION_ER_SIDEBAR_ITEMS;
      break;
    case Role.DIVISION_HEAD:
      sidebarItems = DIVISION_HEAD_SIDEBAR_ITEMS;
      break;
    case Role.PAYROLL_HEAD:
    case Role.PAYROLL_ADMINISTRATOR:
    case Role.PAYROLL_TEAM:
    case Role.PAYROLL_ANALYST:
    case Role.PAYROLL_COMPLIANCE_OFFICER:
      sidebarItems = PAYROLL_SIDEBAR_ITEMS;
      break;
    case Role.VISA_TEAM:
    case Role.VISA_REVIEWER:
    case Role.VISA_APPROVER:
    case Role.VISA_TEAM_HEAD:
    case Role.POEA_VISA_PROCESSOR:
      sidebarItems = VISA_SIDEBAR_ITEMS;
      break;
    case Role.ONBOARDING_REVIEWER:
    case Role.ONBOARDING_APPROVER:
    case Role.ONBOARDING_HEAD:
      sidebarItems = ONBOARDING_SIDEBAR_ITEMS;
      break;
    case Role.GM:
    case Role.CEO:
    case Role.SENIOR_MANAGER_HR:
    case Role.COO:
    case Role.GENERAL_HR_MANAGER:
      sidebarItems = EXECUTIVE_SIDEBAR_ITEMS;
      break;
    case Role.EMPLOYEE:
      sidebarItems = EMPLOYEE_SIDEBAR_ITEMS;
      break;
    case Role.CANDIDATE:
      sidebarItems = CANDIDATE_SIDEBAR_ITEMS;
      break;
    default:
      sidebarItems = [];
  }

  // Since we removed module codes, just filter by role
  const roleFilteredItems = sidebarItems.filter((item) => {
    const hasRoleAccess = item.roles?.includes(userRole);
    return hasRoleAccess;
  });

  return [...roleFilteredItems, GLOBAL_USER_GUIDELINE_ITEM];
}

/* GET USER'S DEFAULT DASHBOARD */
export function getDefaultDashboard(role: Role): string {
  switch (role) {
    case Role.SUPER_ADMIN:
      return "/super-admin";
    case Role.FINANCE_TEAM:
    case Role.FINANCE_HEAD:
    case Role.FINANCE_CONTROLLER:
      return "/finance";
    case Role.HR_OPS:
      return "/hr-ops/dashboard";
    case Role.HR_MANAGER:
      return "/hr-manager/dashboard";
    case Role.HRBP:
      return "/hrbp/dashboard";
    case Role.HRBP_HEAD:
      return "/hrbp-head/dashboard";
    case Role.CLIENT_SERVICE_HEAD:
    case Role.CLIENT_SERVICE_TEAM:
      return "/client-service/dashboard";
    case Role.HR_DATA_ANALYST:
      return "/hr-data-analyst/billing-periods";
    case Role.SENIOR_MANAGER_HR:
      return "/executive";
    case Role.PAYROLL_HEAD:
    case Role.PAYROLL_ADMINISTRATOR:
    case Role.PAYROLL_TEAM:
    case Role.PAYROLL_ANALYST:
    case Role.PAYROLL_COMPLIANCE_OFFICER:
      return "/payroll";
    case Role.DIVISION_ER:
      return "/division-er";
    case Role.DIVISION_HEAD:
      return "/division-head";
    case Role.VISA_TEAM:
      return "/visa";
    case Role.POEA_VISA_PROCESSOR:
      return "/visa";
    case Role.VISA_REVIEWER:
      return "/visa";
    case Role.VISA_APPROVER:
      return "/visa/approver";
    case Role.VISA_TEAM_HEAD:
      return "/visa";
    case Role.ONBOARDING_REVIEWER:
      return "/onboarding/reviewer";
    case Role.ONBOARDING_APPROVER:
      return "/onboarding/approver";
    case Role.ONBOARDING_HEAD:
      return "/user-guideline";
    case Role.GM:
    case Role.CEO:
    case Role.SENIOR_MANAGER_HR:
    case Role.COO:
    case Role.GENERAL_HR_MANAGER:
      return "/executive";
    case Role.CANDIDATE:
      return "/candidate/dashboard";
    case Role.EMPLOYEE:
      return "/employee/dashboard";
    default:
      return "/unauthorized";
  }
}

/* GET DASHBOARD LABEL */
export function getDashboardLabel(role: Role): string {
  switch (role) {
    case Role.SUPER_ADMIN:
      return "🔐 Super Admin Dashboard";
    case Role.FINANCE_TEAM:
    case Role.FINANCE_HEAD:
      return "💰 Finance Dashboard";
    case Role.HR_OPS:
      return "📋 HR Ops Dashboard";
    case Role.HR_MANAGER:
      return "👔 HR Manager Dashboard";
    case Role.HRBP:
    case Role.HRBP_HEAD:
      return "🧑‍💼 HR Dashboard";
    case Role.CLIENT_SERVICE_HEAD:
    case Role.CLIENT_SERVICE_TEAM:
      return "🤝 Client Service Dashboard";
    case Role.HR_DATA_ANALYST:
      return "📊 HR Data Analyst Dashboard";
    case Role.DIVISION_ER:
      return "🏢 Division ER Dashboard";
    case Role.DIVISION_HEAD:
      return "🔐 Division Head Dashboard";
    case Role.VISA_TEAM:
    case Role.VISA_REVIEWER:
    case Role.VISA_APPROVER:
    case Role.VISA_TEAM_HEAD:
    case Role.POEA_VISA_PROCESSOR:
      return "🛂 Visa Dashboard";
    case Role.ONBOARDING_REVIEWER:
    case Role.ONBOARDING_APPROVER:
    case Role.ONBOARDING_HEAD:
      return "🧾 Onboarding Dashboard";
    case Role.GM:
    case Role.CEO:
    case Role.SENIOR_MANAGER_HR:
    case Role.COO:
    case Role.GENERAL_HR_MANAGER:
      return "👔 Executive Dashboard";
    case Role.EMPLOYEE:
      return "👨‍💻 Employee Dashboard";
    case Role.CANDIDATE:
      return "🎓 Candidate Dashboard";
    default:
      return "Dashboard";
  }
}
