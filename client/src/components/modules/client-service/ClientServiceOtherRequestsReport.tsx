"use client";

import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  BookX,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileClock,
  FileText,
  Hourglass,
  Landmark,
  LogOut,
  Mail,
  MailCheck,
  MailQuestion,
  MoveRight,
  RotateCcw,
  ShieldCheck,
  Stamp,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  UserX,
  XCircle,
} from "lucide-react";
import {
  exportClientServiceOtherRequestsReport,
  getClientServiceOtherRequestsReport,
  type OtherRequestTab,
} from "@/api/client-service";
import { cn } from "@/lib/utils";
import { PageHeader } from "./shared";
import { usePersistedFilters } from "./reportKit";
import { StageReportView, type ExtraFilter, type StageCardMeta } from "./StageReportView";

const AMBER = "bg-amber-100 text-amber-700 border-amber-200";
const BLUE = "bg-blue-100 text-blue-700 border-blue-200";
const PURPLE = "bg-purple-100 text-purple-700 border-purple-200";
const GREEN = "bg-green-100 text-green-700 border-green-200";
const RED = "bg-red-100 text-red-700 border-red-200";
const GRAY = "bg-gray-100 text-gray-700 border-gray-200";
const ORANGE = "bg-orange-100 text-orange-700 border-orange-200";
const INDIGO = "bg-indigo-100 text-indigo-700 border-indigo-200";

interface TabConfig {
  label: string;
  stageMeta: Record<string, StageCardMeta>;
  cardGroups: { title: string; stages: string[] }[];
  subDivisionStages?: string[];
  extraFilters?: ExtraFilter[];
  emptyMessage: string;
}

const TABS: Record<OtherRequestTab, TabConfig> = {
  local: {
    label: "Local Onboarding",
    stageMeta: {
      PENDING_DIVISION_HEAD: { description: "Submitted by ER, awaiting Division Head", icon: UserCheck, tone: AMBER },
      PENDING_ONBOARDING_TEAM: { description: "With Onboarding Reviewer / Approver", icon: ClipboardCheck, tone: BLUE },
      PENDING_SM_HR_GM: { description: "With SM HR / GM", icon: Building2, tone: INDIGO },
      CORRECTION_WITH_DIVISION: { description: "Sent back, awaiting resubmission", icon: RotateCcw, tone: RED },
      PENDING_CANDIDATE: { description: "Offer out, awaiting candidate", icon: MailQuestion, tone: GRAY },
      ONBOARDING_COMPLETE: { description: "Onboarding approved", icon: BadgeCheck, tone: GREEN },
    },
    cardGroups: [
      {
        title: "Pending With",
        stages: [
          "PENDING_DIVISION_HEAD",
          "PENDING_ONBOARDING_TEAM",
          "PENDING_SM_HR_GM",
          "CORRECTION_WITH_DIVISION",
          "PENDING_CANDIDATE",
        ],
      },
      { title: "Completed", stages: ["ONBOARDING_COMPLETE"] },
    ],
    emptyMessage: "No local onboarding in progress in your sub-divisions.",
  },
  restamp: {
    label: "Re-stamp",
    stageMeta: {
      PENDING_DIVISION_HEAD: { description: "Waiting on Division Head", icon: UserCheck, tone: AMBER },
      PENDING_VISA_REVIEW: { description: "With Visa Reviewer", icon: FileClock, tone: BLUE },
      PENDING_VISA_APPROVAL: { description: "With Visa Approver", icon: ClipboardCheck, tone: BLUE },
      PENDING_VISA_HEAD: { description: "With Visa Team Head", icon: ShieldCheck, tone: BLUE },
      PENDING_OTHER_APPROVAL: { description: "Other configured approver", icon: Building2, tone: INDIGO },
      CORRECTION_WITH_DIVISION: { description: "Sent back, awaiting resubmission", icon: RotateCcw, tone: RED },
      PENDING_VISA_TEAM: { description: "Approved, with Visa Team", icon: Hourglass, tone: AMBER },
      PENDING_PCEC: { description: "Submitted to PCEC", icon: Stamp, tone: PURPLE },
      PENDING_DIE: { description: "Submitted to DIE", icon: Landmark, tone: PURPLE },
      COMPLETED: { description: "Visa re-stamped", icon: BadgeCheck, tone: GREEN },
      CANCELLED: { description: "Withdrawn", icon: Ban, tone: GRAY },
    },
    cardGroups: [
      {
        title: "Pending With",
        stages: ["PENDING_VISA_TEAM", "PENDING_PCEC", "PENDING_DIE", "CORRECTION_WITH_DIVISION"],
      },
      {
        title: "Approval",
        stages: [
          "PENDING_DIVISION_HEAD",
          "PENDING_VISA_REVIEW",
          "PENDING_VISA_APPROVAL",
          "PENDING_VISA_HEAD",
          "PENDING_OTHER_APPROVAL",
        ],
      },
      { title: "Closed", stages: ["COMPLETED", "CANCELLED"] },
    ],
    emptyMessage: "No re-stamp requests in your sub-divisions.",
  },
  exits: {
    label: "Resignation / Termination",
    stageMeta: {
      RESIGNATION: { description: "Resignations raised", icon: LogOut, tone: GRAY },
      TERMINATION: { description: "Terminations / discontinuations", icon: UserMinus, tone: GRAY },
      PENDING_DIVISION_ER: { description: "Resignation with Division ER", icon: Hourglass, tone: AMBER },
      PENDING_SUPERVISOR: { description: "Awaiting supervisor", icon: UserCheck, tone: AMBER },
      PENDING_DIVISION_HEAD: { description: "Awaiting Division Head", icon: UserCheck, tone: AMBER },
      EXIT_CHECKLIST: { description: "Exit checklist in progress", icon: ClipboardCheck, tone: BLUE },
      PENDING_GM_SIGN_OFF: { description: "Service letter to GM", icon: FileText, tone: INDIGO },
      READY_TO_FINALIZE: { description: "Ready to close", icon: CheckCircle2, tone: BLUE },
      COMPLETED: { description: "Exit completed", icon: BadgeCheck, tone: GREEN },
      REJECTED_WITHDRAWN: { description: "Resignation rejected / withdrawn", icon: XCircle, tone: RED },
    },
    cardGroups: [
      { title: "Type", stages: ["RESIGNATION", "TERMINATION"] },
      {
        title: "Resignation Approval",
        stages: ["PENDING_DIVISION_ER", "PENDING_SUPERVISOR", "PENDING_DIVISION_HEAD", "REJECTED_WITHDRAWN"],
      },
      {
        title: "Exit Process",
        stages: ["EXIT_CHECKLIST", "PENDING_GM_SIGN_OFF", "READY_TO_FINALIZE", "COMPLETED"],
      },
    ],
    emptyMessage: "No resignations or terminations in your sub-divisions.",
  },
  offers: {
    label: "Offers",
    stageMeta: {
      OFFER_ISSUED: { description: "Offer letters issued", icon: Mail, tone: GRAY },
      AWAITING_RESPONSE: { description: "No candidate response yet", icon: MailQuestion, tone: AMBER },
      OFFER_ACCEPTED: { description: "Accepted by candidate", icon: MailCheck, tone: BLUE },
      OFFER_DECLINED: { description: "Declined / auto-withdrawn", icon: UserX, tone: RED },
      ONBOARDED: { description: "Now an employee", icon: UserPlus, tone: GREEN },
    },
    cardGroups: [
      {
        title: "Offer Issued → Accepted → Onboarded",
        stages: ["OFFER_ISSUED", "OFFER_ACCEPTED", "ONBOARDED", "AWAITING_RESPONSE", "OFFER_DECLINED"],
      },
    ],
    subDivisionStages: ["OFFER_ISSUED", "OFFER_ACCEPTED", "ONBOARDED", "AWAITING_RESPONSE", "OFFER_DECLINED"],
    extraFilters: [
      {
        key: "candidateType",
        placeholder: "Local / Expat",
        defaultValue: "all",
        options: [
          { value: "all", label: "Local & Expat" },
          { value: "LOCAL", label: "Local" },
          { value: "EXPAT", label: "Expat" },
        ],
      },
    ],
    emptyMessage: "No offers issued in your sub-divisions.",
  },
  passports: {
    label: "Passport Expiry",
    stageMeta: {
      EXPIRED: { description: "Already expired", icon: BookX, tone: RED },
      EXPIRING: { description: "Within the window", icon: CalendarClock, tone: AMBER },
      SELF: { description: "Staff passports", icon: UserCheck, tone: GRAY },
      DEPENDENT: { description: "Dependent passports", icon: Users, tone: GRAY },
    },
    cardGroups: [{ title: "Passports", stages: ["EXPIRED", "EXPIRING", "SELF", "DEPENDENT"] }],
    extraFilters: [
      {
        key: "expiryWindowDays",
        placeholder: "Expiring window",
        defaultValue: "180",
        options: [
          { value: "90", label: "Expiring in 3 months" },
          { value: "180", label: "Expiring in 6 months" },
          { value: "365", label: "Expiring in 12 months" },
          { value: "548", label: "Expiring in 18 months" },
        ],
      },
    ],
    emptyMessage: "No staff passports expired or expiring in your sub-divisions.",
  },
  requests: {
    label: "Other Requests",
    stageMeta: {
      LETTER: { description: "Official letter requests", icon: Mail, tone: GRAY },
      TRANSFER: { description: "Internal transfers", icon: MoveRight, tone: GRAY },
      LETTER_PENDING_GENERATION: { description: "HR Ops to generate", icon: Hourglass, tone: AMBER },
      LETTER_PENDING_APPROVAL: { description: "Awaiting approver", icon: UserCheck, tone: AMBER },
      LETTER_COMPLETED: { description: "Letter issued", icon: BadgeCheck, tone: GREEN },
      TRANSFER_IN_APPROVAL: { description: "In approval chain", icon: UserCheck, tone: AMBER },
      TRANSFER_LETTER: { description: "Transfer letter pending", icon: FileText, tone: INDIGO },
      TRANSFER_MOVE: { description: "Move-out / move-in / activation", icon: MoveRight, tone: BLUE },
      TRANSFER_COMPLETED: { description: "Transfer done", icon: BadgeCheck, tone: GREEN },
      TRANSFER_REJECTED: { description: "Rejected / cancelled", icon: AlertTriangle, tone: ORANGE },
    },
    cardGroups: [
      {
        title: "Official Letters",
        stages: ["LETTER", "LETTER_PENDING_GENERATION", "LETTER_PENDING_APPROVAL", "LETTER_COMPLETED"],
      },
      {
        title: "Internal Transfers",
        stages: [
          "TRANSFER",
          "TRANSFER_IN_APPROVAL",
          "TRANSFER_LETTER",
          "TRANSFER_MOVE",
          "TRANSFER_COMPLETED",
          "TRANSFER_REJECTED",
        ],
      },
    ],
    emptyMessage: "No other requests in your sub-divisions.",
  },
};

const TAB_ORDER: OtherRequestTab[] = ["local", "restamp", "exits", "offers", "passports", "requests"];

// Stable per-tab fetchers (the report view re-fetches when these change).
const FETCHERS = Object.fromEntries(
  TAB_ORDER.map((tab) => [
    tab,
    {
      fetch: (params: Record<string, string | number | undefined>) =>
        getClientServiceOtherRequestsReport(tab, params),
      exportFile: (params: Record<string, string | number | undefined>, format: "xlsx" | "pdf") =>
        exportClientServiceOtherRequestsReport(tab, params, format),
    },
  ]),
) as Record<
  OtherRequestTab,
  {
    fetch: (
      params: Record<string, string | number | undefined>,
    ) => ReturnType<typeof getClientServiceOtherRequestsReport>;
    exportFile: (
      params: Record<string, string | number | undefined>,
      format: "xlsx" | "pdf",
    ) => Promise<Blob>;
  }
>;

const TAB_KEY = "client-service:other-requests:tab";

export default function ClientServiceOtherRequestsReportView() {
  // Remember the last tab like the filters (restored after mount).
  const {
    filters: tabState,
    setFilters: setTabState,
    loaded: tabLoaded,
  } = usePersistedFilters<{ tab: OtherRequestTab }>(TAB_KEY, { tab: "local" });
  const tab = TAB_ORDER.includes(tabState.tab) ? tabState.tab : "local";
  const selectTab = (next: OtherRequestTab) => setTabState({ tab: next });

  const config = TABS[tab];

  return (
    <div>
      <PageHeader
        title="Other Requests"
        description="Local new-requirement onboarding, re-stamp requests, resignations and terminations, the offer → onboarding funnel, staff passport expiry, and other requests across your divisions."
      />

      <div className="mb-6 flex flex-wrap gap-1 rounded-lg border border-gray-200 bg-gray-50 p-1">
        {TAB_ORDER.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => selectTab(t)}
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
        storageKey={`client-service:other-requests:${tab}:filters`}
        fetchReport={FETCHERS[tab].fetch}
        exportReport={FETCHERS[tab].exportFile}
        filePrefix={tab}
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
