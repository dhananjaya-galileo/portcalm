"use client";

import {
  AlarmClock,
  BadgeCheck,
  BellRing,
  Ban,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  FileSignature,
  Globe,
  HeartPulse,
  IdCard,
  LogOut,
  Mail,
  RefreshCw,
  RotateCcw,
  Stamp,
  UserPlus,
} from "lucide-react";
import {
  exportClientServiceAgingReport,
  getClientServiceAgingReport,
} from "@/api/client-service";
import Link from "next/link";
import { useClientServiceBasePath, PageHeader } from "./shared";
import { StageReportView, type StageCardMeta } from "./StageReportView";

const BUCKET_TONE = {
  today: "bg-green-100 text-green-700 border-green-200",
  week: "bg-amber-100 text-amber-700 border-amber-200",
  month: "bg-orange-100 text-orange-700 border-orange-200",
  older: "bg-red-100 text-red-700 border-red-200",
};
const SOURCE_TONE = "bg-gray-100 text-gray-700 border-gray-200";

const STAGE_META: Record<string, StageCardMeta> = {
  OVER_THRESHOLD: {
    description: "Past the aging thresholds you set",
    icon: BellRing,
    tone: "bg-red-100 text-red-700 border-red-200",
  },
  AGE_0_1: { description: "Moved today or yesterday", icon: CalendarClock, tone: BUCKET_TONE.today },
  AGE_2_7: { description: "Waiting up to a week", icon: CalendarDays, tone: BUCKET_TONE.week },
  AGE_8_30: { description: "Waiting up to a month", icon: CalendarRange, tone: BUCKET_TONE.month },
  AGE_OVER_30: { description: "Waiting over a month", icon: AlarmClock, tone: BUCKET_TONE.older },
  VISA_APPLICATIONS: { description: "Visa approval pipeline", icon: Globe, tone: SOURCE_TONE },
  HEALTH_CHECKS: { description: "Appointment passed, no result", icon: HeartPulse, tone: SOURCE_TONE },
  RV_APPLICATIONS: { description: "With Visa Team / DIE", icon: IdCard, tone: SOURCE_TONE },
  RENEWALS: { description: "Renewal in flight", icon: RefreshCw, tone: SOURCE_TONE },
  VISA_CANCELLATION: { description: "Visa not yet cancelled", icon: Ban, tone: SOURCE_TONE },
  LE_REAPPLY: { description: "LE reapply in flight", icon: RotateCcw, tone: SOURCE_TONE },
  LOCAL_ONBOARDING: { description: "Local new requirement", icon: UserPlus, tone: SOURCE_TONE },
  RESTAMP: { description: "Re-stamp in flight", icon: Stamp, tone: SOURCE_TONE },
  EXITS: { description: "Resignation / exit open", icon: LogOut, tone: SOURCE_TONE },
  OFFERS: { description: "Offer awaiting candidate", icon: Mail, tone: SOURCE_TONE },
  OTHER_REQUESTS: { description: "Letters / transfers open", icon: ClipboardList, tone: SOURCE_TONE },
  BILLING: { description: "Awaiting sign-off", icon: FileSignature, tone: SOURCE_TONE },
};

const BUCKETS = ["AGE_0_1", "AGE_2_7", "AGE_8_30", "AGE_OVER_30"];
const SOURCES = [
  "VISA_APPLICATIONS",
  "HEALTH_CHECKS",
  "RV_APPLICATIONS",
  "RENEWALS",
  "VISA_CANCELLATION",
  "LE_REAPPLY",
  "LOCAL_ONBOARDING",
  "RESTAMP",
  "EXITS",
  "OFFERS",
  "OTHER_REQUESTS",
  "BILLING",
];

export default function ClientServiceAgingReportView() {
  const basePath = useClientServiceBasePath();
  return (
    <div>
      <PageHeader
        title="Pending Aging Report"
        description="Everything still waiting on someone across the Client Service reports, by how long it has been at its current step — daily, weekly, monthly — division and sub-division wise."
      />
      <StageReportView
        storageKey="client-service:aging:filters"
        fetchReport={getClientServiceAgingReport}
        exportReport={exportClientServiceAgingReport}
        filePrefix="pending_aging"
        stageMeta={STAGE_META}
        cardGroups={[
          { title: "My Alerts", stages: ["OVER_THRESHOLD"] },
          { title: "Age", stages: BUCKETS },
          { title: "By Report", stages: SOURCES },
        ]}
        subDivisionStages={BUCKETS}
        emptyMessage="Nothing pending in your sub-divisions."
        footnote={() => (
          <p className="-mt-3 mb-6 text-xs text-gray-500">
            <BadgeCheck className="mr-1 inline h-3 w-3" />
            Age is counted from when the item last moved (last approval / submission) — for
            health checks, from the missed appointment date.{" "}
            <Link
              href={`${basePath}/settings/aging-alerts`}
              className="font-medium text-blue-600 hover:underline"
            >
              Set my aging alert thresholds
            </Link>
          </p>
        )}
      />
    </div>
  );
}
