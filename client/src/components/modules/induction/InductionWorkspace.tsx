"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { Loader2 } from "lucide-react";
import { Role } from "@/constants/roles";
import { useAuthStore } from "@/store/auth/auth.store";
import InductionAuditTab from "./InductionAuditTab";
import InductionBookingTab from "./InductionBookingTab";
import InductionDashboardTab from "./InductionDashboardTab";
import InductionReviewerTab from "./InductionReviewerTab";
import InductionSetupTab from "./InductionSetupTab";

type WorkspaceTab = "DASHBOARD" | "BOOKING" | "REVIEWER" | "SETUP" | "AUDIT";

interface InductionWorkspaceProps {
  title?: string;
  subtitle?: string;
}

const emptySubscribe = () => () => {};

export default function InductionWorkspace({
  title = "Induction Management",
  subtitle = "New Joiner & Annual Refresher induction booking, review, tracking, and reporting.",
}: InductionWorkspaceProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const role = useAuthStore((s) => s.auth?.user?.role) as Role | undefined;

  const permissions = useMemo(() => {
    if (!role) {
      return {
        isAdmin: false,
        isOnboardingHead: false,
        isReviewer: false,
        isClientService: false,
        isGmViewOnly: false,
        tabs: [] as { key: WorkspaceTab; label: string }[],
      };
    }

    const isAdmin = role === Role.ONBOARDING_HEAD || role === Role.SUPER_ADMIN;
    const isOnboardingHead = role === Role.ONBOARDING_HEAD;
    const isReviewer = role === Role.ONBOARDING_REVIEWER || role === Role.ONBOARDING_HEAD;
    const isDashboard = [
      Role.ONBOARDING_HEAD,
      Role.ONBOARDING_REVIEWER,
      Role.HRBP,
      Role.HRBP_HEAD,
      Role.GM,
      Role.GENERAL_HR_MANAGER,
      Role.SUPER_ADMIN,
    ].includes(role);
    const isBooking = [
      Role.DIVISION_ER,
      Role.DIVISION_HEAD,
      Role.HRBP,
      Role.HRBP_HEAD,
      Role.ONBOARDING_REVIEWER,
      Role.ONBOARDING_HEAD,
    ].includes(role);
    const isClientService =
      role === Role.CLIENT_SERVICE_TEAM || role === Role.CLIENT_SERVICE_HEAD;
    const isGmViewOnly = role === Role.GM || role === Role.GENERAL_HR_MANAGER;

    const tabs: { key: WorkspaceTab; label: string }[] = [];
    if (isDashboard) tabs.push({ key: "DASHBOARD", label: "Dashboard & Reports" });
    if (isBooking) tabs.push({ key: "BOOKING", label: "Induction Booking" });
    if (isClientService) {
      tabs.push({ key: "BOOKING", label: "Induction Status (View Only)" });
    }
    if (isReviewer) tabs.push({ key: "REVIEWER", label: "Review & Session Day" });
    if (isAdmin) tabs.push({ key: "SETUP", label: "Setup & Flow Config" });
    tabs.push({ key: "AUDIT", label: "Audit & Reminders" });

    return {
      isAdmin,
      isOnboardingHead,
      isReviewer,
      isClientService,
      isGmViewOnly,
      tabs,
    };
  }, [role]);

  const [activeTab, setActiveTab] = useState<WorkspaceTab | null>(null);

  const currentTab =
    activeTab && permissions.tabs.some((t) => t.key === activeTab)
      ? activeTab
      : permissions.tabs[0]?.key;

  if (!mounted || !role) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
          <p className="text-sm text-slate-500">{subtitle}</p>
        </div>
        <div className="flex h-48 items-center justify-center rounded-xl border border-slate-200 bg-white">
          <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        <p className="text-sm text-slate-500">{subtitle}</p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {permissions.tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              currentTab === tab.key
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {currentTab === "DASHBOARD" && <InductionDashboardTab />}
      {currentTab === "BOOKING" && (
        <InductionBookingTab
          readOnly={permissions.isClientService || permissions.isGmViewOnly}
          canAcknowledgeOnBehalf={!permissions.isClientService && !permissions.isGmViewOnly}
        />
      )}
      {currentTab === "REVIEWER" && (
        <InductionReviewerTab isHeadOrAdmin={permissions.isAdmin} />
      )}
      {currentTab === "SETUP" && (
        <InductionSetupTab isOnboardingHead={permissions.isOnboardingHead} />
      )}
      {currentTab === "AUDIT" && <InductionAuditTab />}
    </div>
  );
}
