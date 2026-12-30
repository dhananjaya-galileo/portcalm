"use client";

import {
  BadgeCheck,
  CalendarClock,
  CalendarX,
  CircleHelp,
  FileClock,
  FileSignature,
  Hourglass,
  XCircle,
} from "lucide-react";
import {
  exportClientServiceDivisionLevelReport,
  getClientServiceDivisionLevelReport,
  type DivisionLevelTab,
} from "@/api/client-service";
import { cn } from "@/lib/utils";
import { PageHeader } from "./shared";
import { usePersistedFilters } from "./reportKit";
import { StageReportView, type StageCardMeta } from "./StageReportView";

const TABS: Record<
  DivisionLevelTab,
  {
    label: string;
    stageMeta: Record<string, StageCardMeta>;
    cardGroups: { title: string; stages: string[] }[];
    emptyMessage: string;
  }
> = {
  agreements: {
    label: "Agreement Expiry",
    stageMeta: {
      EXPIRED: {
        description: "Agreement already expired",
        icon: CalendarX,
        tone: "bg-red-100 text-red-700 border-red-200",
      },
      WITHIN_6_WEEKS: {
        description: "6-week alert point",
        icon: CalendarClock,
        tone: "bg-red-100 text-red-700 border-red-200",
      },
      WITHIN_8_WEEKS: {
        description: "8-week alert point",
        icon: CalendarClock,
        tone: "bg-orange-100 text-orange-700 border-orange-200",
      },
      WITHIN_12_WEEKS: {
        description: "12-week alert point",
        icon: CalendarClock,
        tone: "bg-amber-100 text-amber-700 border-amber-200",
      },
      ACTIVE: {
        description: "More than 12 weeks left",
        icon: BadgeCheck,
        tone: "bg-green-100 text-green-700 border-green-200",
      },
      NOT_SET: {
        description: "Signed date / validity missing",
        icon: CircleHelp,
        tone: "bg-gray-100 text-gray-700 border-gray-200",
      },
    },
    cardGroups: [
      {
        title: "Division Agreements",
        stages: ["EXPIRED", "WITHIN_6_WEEKS", "WITHIN_8_WEEKS", "WITHIN_12_WEEKS", "ACTIVE", "NOT_SET"],
      },
    ],
    emptyMessage: "No divisions in your scope.",
  },
  billing: {
    label: "Billing Sign-off",
    stageMeta: {
      PENDING_SIGN_OFF: {
        description: "Submitted, awaiting sign-off",
        icon: FileSignature,
        tone: "bg-amber-100 text-amber-700 border-amber-200",
      },
      NOT_SUBMITTED: {
        description: "Draft, not yet submitted",
        icon: FileClock,
        tone: "bg-gray-100 text-gray-700 border-gray-200",
      },
      SIGNED_OFF: {
        description: "Fully approved",
        icon: BadgeCheck,
        tone: "bg-green-100 text-green-700 border-green-200",
      },
      REJECTED: {
        description: "Rejected at sign-off",
        icon: XCircle,
        tone: "bg-red-100 text-red-700 border-red-200",
      },
    },
    cardGroups: [
      {
        title: "Billing Reports",
        stages: ["PENDING_SIGN_OFF", "NOT_SUBMITTED", "SIGNED_OFF", "REJECTED"],
      },
    ],
    emptyMessage: "No billing reports for your divisions.",
  },
};

const TAB_ORDER: DivisionLevelTab[] = ["agreements", "billing"];

// Stable per-tab fetchers (the report view re-fetches when these change).
const FETCHERS = {
  agreements: {
    fetch: (params: Record<string, string | number | undefined>) =>
      getClientServiceDivisionLevelReport("agreements", params),
    exportFile: (params: Record<string, string | number | undefined>, format: "xlsx" | "pdf") =>
      exportClientServiceDivisionLevelReport("agreements", params, format),
  },
  billing: {
    fetch: (params: Record<string, string | number | undefined>) =>
      getClientServiceDivisionLevelReport("billing", params),
    exportFile: (params: Record<string, string | number | undefined>, format: "xlsx" | "pdf") =>
      exportClientServiceDivisionLevelReport("billing", params, format),
  },
};

export default function ClientServiceDivisionLevelReportView() {
  const {
    filters: tabState,
    setFilters: setTabState,
    loaded: tabLoaded,
  } = usePersistedFilters<{ tab: DivisionLevelTab }>("client-service:division-level:tab", {
    tab: "agreements",
  });
  const tab = TAB_ORDER.includes(tabState.tab) ? tabState.tab : "agreements";
  const config = TABS[tab];

  return (
    <div>
      <PageHeader
        title="Division Level"
        description="Division agreement expiry (alerts at 12, 8 and 6 weeks) and billing reports awaiting sign-off."
      />

      <div className="mb-6 inline-flex flex-wrap gap-1 rounded-lg border border-gray-200 bg-gray-50 p-1">
        {TAB_ORDER.map((t) => (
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
          storageKey={`client-service:division-level:${tab}:filters`}
          // Agreements / billing are per division, not per person.
          showNationality={false}
          fetchReport={FETCHERS[tab].fetch}
          exportReport={FETCHERS[tab].exportFile}
          filePrefix={`division_${tab}`}
          stageMeta={config.stageMeta}
          cardGroups={config.cardGroups}
          emptyMessage={config.emptyMessage}
          footnote={
            tab === "agreements"
              ? () => (
                  <p className="-mt-3 mb-6 text-xs text-gray-500">
                    <Hourglass className="mr-1 inline h-3 w-3" />
                    Expiry = signed date + agreement validity period. Client Service users
                    assigned to the division get an in-app alert on the day it is 12, 8 and 6
                    weeks from expiry.
                  </p>
                )
              : undefined
          }
        />
      )}
    </div>
  );
}
