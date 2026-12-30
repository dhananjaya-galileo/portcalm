"use client";

import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FileWarning,
  FileX,
  Hourglass,
  Landmark,
  Plane,
  RefreshCcw,
  Repeat,
  ShieldAlert,
  UserCheck,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import {
  exportHrbpExtraReport,
  getHrbpExtraReport,
  HRBP_EXTRA_REPORT_TABS,
  type HrbpExtraReportTab,
} from "@/api/hrbp-reports";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/modules/client-service/shared";
import { usePersistedFilters } from "@/components/modules/client-service/reportKit";
import {
  StageReportView,
  type ExtraFilter,
  type StageCardMeta,
} from "@/components/modules/client-service/StageReportView";

const AMBER = "bg-amber-100 text-amber-700 border-amber-200";
const BLUE = "bg-blue-100 text-blue-700 border-blue-200";
const GREEN = "bg-green-100 text-green-700 border-green-200";
const RED = "bg-red-100 text-red-700 border-red-200";
const GRAY = "bg-gray-100 text-gray-700 border-gray-200";
const INDIGO = "bg-indigo-100 text-indigo-700 border-indigo-200";
const PURPLE = "bg-purple-100 text-purple-700 border-purple-200";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const thisYear = new Date().getFullYear();

/** EPF contribution: payroll month (unset = current month). */
const PAYROLL_PERIOD_FILTERS: ExtraFilter[] = [
  {
    key: "month",
    placeholder: "Month",
    defaultValue: "all",
    options: [
      { value: "all", label: "Current month" },
      ...MONTHS.map((m, i) => ({ value: String(i + 1), label: m })),
    ],
  },
  {
    key: "year",
    placeholder: "Year",
    defaultValue: "all",
    options: [
      { value: "all", label: "Current year" },
      ...[0, 1, 2].map((n) => ({ value: String(thisYear - n), label: String(thisYear - n) })),
    ],
  },
];

interface TabConfig {
  label: string;
  description: string;
  stageMeta: Record<string, StageCardMeta>;
  cardGroups: { title: string; stages: string[] }[];
  subDivisionStages?: string[];
  extraFilters?: ExtraFilter[];
  emptyMessage: string;
}

const TABS: Record<HrbpExtraReportTab, TabConfig> = {
  rejoins: {
    label: "Rejoining",
    description: "Rejoining employees and where their approval currently sits.",
    stageMeta: {
      PENDING_HRBP: { description: "Awaiting HRBP review", icon: UserCheck, tone: AMBER },
      PENDING_PREVIOUS_DIVISION_HEAD: { description: "Awaiting previous Division Head", icon: Users, tone: BLUE },
      PENDING_REOPEN_APPROVAL: { description: "Re-open chain (GM HR / GM / HR Manager)", icon: Repeat, tone: INDIGO },
      IN_ONBOARDING_APPROVAL: { description: "In the normal onboarding approvals", icon: Hourglass, tone: GRAY },
      APPROVED: { description: "Rejoin approved", icon: BadgeCheck, tone: GREEN },
      REJECTED: { description: "Rejoin rejected", icon: XCircle, tone: RED },
      CANCELLED: { description: "Rejoin cancelled", icon: Ban, tone: GRAY },
      REHIRE_RESTRICTED: { description: "Within the rehire restriction rules", icon: ShieldAlert, tone: PURPLE },
    },
    cardGroups: [
      { title: "Pending With", stages: ["PENDING_HRBP", "PENDING_PREVIOUS_DIVISION_HEAD", "PENDING_REOPEN_APPROVAL", "IN_ONBOARDING_APPROVAL"] },
      { title: "Outcome", stages: ["APPROVED", "REJECTED", "CANCELLED", "REHIRE_RESTRICTED"] },
    ],
    emptyMessage: "No rejoining employees.",
  },
  "offer-changes": {
    label: "Offer Changes",
    description: "Offer letter changes requested after the offer was issued.",
    stageMeta: {
      PENDING: { description: "Raised, not yet in approval", icon: Hourglass, tone: AMBER },
      IN_APPROVAL: { description: "Going through approvals", icon: RefreshCcw, tone: BLUE },
      APPROVED: { description: "Change approved", icon: BadgeCheck, tone: GREEN },
      REJECTED: { description: "Change rejected", icon: XCircle, tone: RED },
      CANCELLED: { description: "Request cancelled", icon: Ban, tone: GRAY },
      DATE_OF_JOINING: { description: "Date of joining", icon: CalendarClock, tone: INDIGO },
      DESIGNATION: { description: "Designation", icon: ClipboardList, tone: INDIGO },
      SALARY: { description: "Salary", icon: Wallet, tone: INDIGO },
      OTHER: { description: "Other change", icon: ClipboardList, tone: INDIGO },
    },
    cardGroups: [
      { title: "Status", stages: ["PENDING", "IN_APPROVAL", "APPROVED", "REJECTED", "CANCELLED"] },
      { title: "What Changed", stages: ["DATE_OF_JOINING", "DESIGNATION", "SALARY", "OTHER"] },
    ],
    subDivisionStages: ["PENDING", "IN_APPROVAL", "APPROVED", "REJECTED", "CANCELLED"],
    emptyMessage: "No offer change requests.",
  },
  "missing-documents": {
    label: "Mandatory Documents",
    description:
      "Mandatory document submission per candidate and employee, including dependants. Download the list of missing documents.",
    stageMeta: {
      HAS_MISSING: { description: "At least one document missing", icon: FileWarning, tone: RED },
      COMPLETE: { description: "All mandatory documents on file", icon: CheckCircle2, tone: GREEN },
      PROFILE_PHOTO: { description: "Profile photo", icon: FileX, tone: AMBER },
      NIC_OR_PASSPORT: { description: "NIC or passport (local)", icon: FileX, tone: AMBER },
      CV: { description: "CV (local)", icon: FileX, tone: AMBER },
      POLICE_CLEARANCE: { description: "Police clearance (local, after offer)", icon: FileX, tone: AMBER },
      BIRTH_CERTIFICATE: { description: "Birth certificate (local, after offer)", icon: FileX, tone: AMBER },
      EDUCATION_CERTIFICATE: { description: "Education certificate (local, after offer)", icon: FileX, tone: AMBER },
      GRAMASEVAKA_REPORT: { description: "Gramasevaka report (local, after offer)", icon: FileX, tone: AMBER },
      PASSPORT: { description: "Passport (expat)", icon: FileX, tone: AMBER },
      PASSPORT_PAGES: { description: "Passport pages (expat)", icon: FileX, tone: AMBER },
      SPOUSE_DOCS_MISSING: { description: "Spouse documents", icon: Users, tone: PURPLE },
      CHILD_DOCS_MISSING: { description: "Child documents", icon: Users, tone: PURPLE },
      DEPENDENT_DOCS_MISSING: { description: "Other dependent documents", icon: Users, tone: PURPLE },
    },
    cardGroups: [
      { title: "Status", stages: ["HAS_MISSING", "COMPLETE"] },
      {
        title: "Missing (Main Applicant)",
        stages: [
          "PROFILE_PHOTO",
          "NIC_OR_PASSPORT",
          "CV",
          "POLICE_CLEARANCE",
          "BIRTH_CERTIFICATE",
          "EDUCATION_CERTIFICATE",
          "GRAMASEVAKA_REPORT",
          "PASSPORT",
          "PASSPORT_PAGES",
        ],
      },
      { title: "Missing (Dependants)", stages: ["SPOUSE_DOCS_MISSING", "CHILD_DOCS_MISSING", "DEPENDENT_DOCS_MISSING"] },
    ],
    subDivisionStages: ["HAS_MISSING", "COMPLETE"],
    emptyMessage: "No candidates or employees found.",
  },
  "epf-contributions": {
    label: "EPF / ETF Contribution",
    description: "Whether each in-service employee's EPF / ETF was contributed through payroll for the month.",
    stageMeta: {
      CONTRIBUTED: { description: "Payroll approved / paid", icon: BadgeCheck, tone: GREEN },
      IN_PROCESS: { description: "Payroll not yet approved", icon: Hourglass, tone: BLUE },
      NO_CONTRIBUTION: { description: "In payroll, zero EPF / ETF", icon: AlertTriangle, tone: AMBER },
      NOT_IN_PAYROLL: { description: "Missing from this month's payroll", icon: XCircle, tone: RED },
      PAYROLL_NOT_IN_SYSTEM: { description: "Sub-division doesn't run payroll in Sonar", icon: Landmark, tone: GRAY },
    },
    cardGroups: [
      {
        title: "This Month",
        stages: ["CONTRIBUTED", "IN_PROCESS", "NO_CONTRIBUTION", "NOT_IN_PAYROLL", "PAYROLL_NOT_IN_SYSTEM"],
      },
    ],
    extraFilters: PAYROLL_PERIOD_FILTERS,
    emptyMessage: "No in-service employees found.",
  },
  "epf-claims": {
    label: "EPF / ETF Claims",
    description: "EPF / ETF claim status of employees who left (exit checklist).",
    stageMeta: {
      CLAIM_PENDING: { description: "Claim not submitted yet", icon: Hourglass, tone: AMBER },
      CLAIM_SUBMITTED: { description: "Claim application submitted", icon: ClipboardList, tone: BLUE },
      CLAIMED: { description: "EPF / ETF claimed", icon: BadgeCheck, tone: GREEN },
    },
    cardGroups: [{ title: "Claim Status", stages: ["CLAIM_PENDING", "CLAIM_SUBMITTED", "CLAIMED"] }],
    emptyMessage: "No exited employees.",
  },
  "air-tickets": {
    label: "Expat Air Tickets",
    description: "Return air ticket of terminated / resigned expatriates (exit checklist).",
    stageMeta: {
      TICKET_PENDING: { description: "Ticket details not submitted", icon: Plane, tone: AMBER },
      TICKET_SUBMITTED: { description: "Ticket details submitted", icon: Plane, tone: GREEN },
      PENDING_CHECKLIST: { description: "Exit checklist in progress", icon: ClipboardList, tone: BLUE },
      PENDING_GM_SIGN_OFF: { description: "Awaiting GM sign-off", icon: UserCheck, tone: INDIGO },
      READY_FOR_FINALIZE: { description: "Ready to finalize", icon: Hourglass, tone: PURPLE },
      COMPLETED: { description: "Exit completed", icon: BadgeCheck, tone: GREEN },
    },
    cardGroups: [
      { title: "Return Ticket", stages: ["TICKET_PENDING", "TICKET_SUBMITTED"] },
      { title: "Exit Status", stages: ["PENDING_CHECKLIST", "PENDING_GM_SIGN_OFF", "READY_FOR_FINALIZE", "COMPLETED"] },
    ],
    emptyMessage: "No expatriate exits.",
  },
  "general-requests": {
    label: "Other Requests",
    description:
      "Profile / contract updates, visa transfers and re-onboarding requests, with their status. Letters and transfers are in Other Requests → Requests.",
    stageMeta: {
      PENDING: { description: "Raised, not yet in approval", icon: Hourglass, tone: AMBER },
      IN_APPROVAL: { description: "Going through approvals", icon: RefreshCcw, tone: BLUE },
      APPROVED: { description: "Approved", icon: BadgeCheck, tone: GREEN },
      REJECTED: { description: "Rejected", icon: XCircle, tone: RED },
      CANCELLED: { description: "Cancelled", icon: Ban, tone: GRAY },
      PROFILE_UPDATE: { description: "Employee profile / contract update", icon: ClipboardList, tone: INDIGO },
      VISA_TRANSFER: { description: "Employee visa transfer", icon: Plane, tone: INDIGO },
      RE_ONBOARDING: { description: "Candidate re-onboarding", icon: Repeat, tone: INDIGO },
      CANDIDATE_UPDATE: { description: "Candidate profile / document update", icon: ClipboardList, tone: INDIGO },
    },
    cardGroups: [
      { title: "Status", stages: ["PENDING", "IN_APPROVAL", "APPROVED", "REJECTED", "CANCELLED"] },
      { title: "Request Type", stages: ["PROFILE_UPDATE", "VISA_TRANSFER", "RE_ONBOARDING", "CANDIDATE_UPDATE"] },
    ],
    subDivisionStages: ["PENDING", "IN_APPROVAL", "APPROVED", "REJECTED", "CANCELLED"],
    emptyMessage: "No requests.",
  },
};

// Stable per-tab functions: StageReportView refetches when fetchReport changes.
const FETCHERS = Object.fromEntries(
  HRBP_EXTRA_REPORT_TABS.map((t) => [
    t,
    {
      fetch: (params: Record<string, string | number | undefined>) => getHrbpExtraReport(t, params),
      exportFile: (params: Record<string, string | number | undefined>, format: "xlsx" | "pdf") =>
        exportHrbpExtraReport(t, params, format),
    },
  ]),
) as Record<
  HrbpExtraReportTab,
  {
    fetch: (params: Record<string, string | number | undefined>) => ReturnType<typeof getHrbpExtraReport>;
    exportFile: (
      params: Record<string, string | number | undefined>,
      format: "xlsx" | "pdf",
    ) => Promise<Blob>;
  }
>;

const TAB_KEY = "hrbp:extra-reports:tab";

/** HRBP-only reports (requirement section 8), one tab per report. */
export default function HrbpExtraReportsView() {
  const {
    filters: tabState,
    setFilters: setTabState,
    loaded: tabLoaded,
  } = usePersistedFilters<{ tab: HrbpExtraReportTab }>(TAB_KEY, { tab: "rejoins" });
  const tab = HRBP_EXTRA_REPORT_TABS.includes(tabState.tab) ? tabState.tab : "rejoins";
  const config = TABS[tab];

  return (
    <div>
      <PageHeader title="Employee Lifecycle & Statutory" description={config.description} />

      <div className="mb-6 flex flex-wrap gap-1 rounded-lg border border-gray-200 bg-gray-50 p-1">
        {HRBP_EXTRA_REPORT_TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTabState({ tab: t })}
            className={cn(
              "rounded-md px-4 py-1.5 text-sm font-medium transition-colors",
              tab === t ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900",
            )}
          >
            {TABS[t].label}
          </button>
        ))}
      </div>

      {tabLoaded && (
        <StageReportView
          key={tab}
          storageKey={`hrbp:extra-reports:${tab}:filters`}
          fetchReport={FETCHERS[tab].fetch}
          exportReport={FETCHERS[tab].exportFile}
          filePrefix={tab.replace(/-/g, "_")}
          stageMeta={config.stageMeta}
          cardGroups={config.cardGroups}
          subDivisionStages={config.subDivisionStages}
          extraFilters={config.extraFilters}
          emptyMessage={config.emptyMessage}
        />
      )}
    </div>
  );
}
