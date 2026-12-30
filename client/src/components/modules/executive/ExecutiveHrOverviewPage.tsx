"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import {
  Building2,
  ChevronRight,
  ClipboardList,
  FileSignature,
  FileText,
  Landmark,
  LineChart,
  Mail,
  Package,
  Plane,
  RefreshCw,
  Stamp,
  Users,
  Wallet,
} from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import ExecutiveDashboardHeader from "./ExecutiveDashboardHeader";
import ExecutiveStatsOverview, {
  type ExecutiveDashboardStats,
} from "./ExecutiveStatsOverview";
import ExecutiveSummaryChart from "./ExecutiveSummaryChart";
import RecentActivity from "@/components/modules/division-head/RecentActivity";
import {
  StatsOverviewSkeleton,
  RecentActivitySkeleton,
} from "@/components/modules/division-head/DashboardSkeletons";
import {
  getExecutiveDashboardSummary,
  type ExecutiveDashboardSummary,
} from "@/api/executives";
import { Role } from "@/constants/roles";
import { useAuthStore } from "@/store/auth/auth.store";
import { slugify } from "@/utils/slug-id";
import type { LucideIcon } from "lucide-react";

type QuickLink = {
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
  iconClass: string;
  wrapClass: string;
};

const PEOPLE_LINKS: QuickLink[] = [
  {
    href: "/executive/employees",
    title: "Employees",
    description: "Workforce directory and profiles",
    icon: Users,
    iconClass: "bg-slate-100 text-slate-700",
    wrapClass: "border-slate-200",
  },
  {
    href: "/executive/divisions",
    title: "Divisions",
    description: "Units and HR assignment",
    icon: Building2,
    iconClass: "bg-violet-100 text-violet-700",
    wrapClass: "border-violet-100",
  },
  {
    href: "/executive/performance",
    title: "Performance",
    description: "Reviews and performance data",
    icon: LineChart,
    iconClass: "bg-teal-100 text-teal-700",
    wrapClass: "border-teal-100",
  },
];

const ONBOARDING_LINKS: QuickLink[] = [
  {
    href: "/executive/total",
    title: "All candidates",
    description: "Full onboarding pipeline",
    icon: ClipboardList,
    iconClass: "bg-slate-100 text-slate-700",
    wrapClass: "border-slate-200",
  },
  {
    href: "/executive/allowance-approvals",
    title: "Allowance approvals",
    description: "Sign allowance letters",
    icon: FileText,
    iconClass: "bg-blue-100 text-blue-600",
    wrapClass: "border-blue-100",
  },
  {
    href: "/executive/contract-renewal-approvals",
    title: "Contract renewals",
    description: "Sign renewed contracts",
    icon: FileSignature,
    iconClass: "bg-indigo-100 text-indigo-600",
    wrapClass: "border-indigo-100",
  },
  {
    href: "/executive/general-contract",
    title: "General contract",
    description: "Contract letters and signing",
    icon: Stamp,
    iconClass: "bg-cyan-100 text-cyan-700",
    wrapClass: "border-cyan-100",
  },
  {
    href: "/executive/invitation-letters",
    title: "Invitation letters",
    description: "Invitation letter workflow",
    icon: Mail,
    iconClass: "bg-amber-100 text-amber-700",
    wrapClass: "border-amber-100",
  },
  {
    href: "/executive/pcec-batches",
    title: "PCEC batches",
    description: "Batch processing",
    icon: Package,
    iconClass: "bg-orange-100 text-orange-700",
    wrapClass: "border-orange-100",
  },
  {
    href: "/executive/pcec-renewal",
    title: "PCEC renewal",
    description: "Renewal batches",
    icon: RefreshCw,
    iconClass: "bg-orange-50 text-orange-800",
    wrapClass: "border-orange-100",
  },
];

const PAYROLL_OPERATIONS_LINKS: QuickLink[] = [
  {
    href: "/executive/payroll-approval",
    title: "Payroll approval",
    description: "Payroll sign-off",
    icon: Wallet,
    iconClass: "bg-emerald-100 text-emerald-700",
    wrapClass: "border-emerald-100",
  },
  {
    href: "/executive/petty-cash",
    title: "Petty cash",
    description: "Petty cash requests",
    icon: Landmark,
    iconClass: "bg-lime-100 text-lime-800",
    wrapClass: "border-lime-100",
  },
  {
    href: "/executive/hr-revenue",
    title: "HR revenue",
    description: "Revenue reporting",
    icon: LineChart,
    iconClass: "bg-sky-100 text-sky-700",
    wrapClass: "border-sky-100",
  },
  {
    href: "/executive/rv-pending-approval",
    title: "RV pending",
    description: "Residence visa pending approval",
    icon: Plane,
    iconClass: "bg-blue-50 text-blue-800",
    wrapClass: "border-blue-100",
  },
  {
    href: "/executive/die",
    title: "DIE",
    description: "DIE requests and batches",
    icon: FileText,
    iconClass: "bg-rose-50 text-rose-700",
    wrapClass: "border-rose-100",
  },
];

function QuickLinkGrid({
  label,
  items,
}: {
  label: string;
  items: QuickLink[];
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href}>
              <Card
                className={`h-full hover:bg-slate-50/80 cursor-pointer bg-white rounded-xl transition-all hover:shadow-md ${item.wrapClass} border`}
              >
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`shrink-0 p-2.5 rounded-xl ${item.iconClass}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-900 text-sm truncate">
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-500 line-clamp-2">
                        {item.description}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export default function ExecutiveHrOverviewPage() {
  const router = useRouter();
  const hideOnboardingStats =
    useAuthStore((s) => s.auth?.user?.role) === Role.CEO;
  const [summary, setSummary] = useState<ExecutiveDashboardSummary | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const summaryRes = await getExecutiveDashboardSummary();
      const raw =
        summaryRes && typeof summaryRes === "object" && "data" in summaryRes
          ? (
              summaryRes as {
                success?: boolean;
                data?: ExecutiveDashboardSummary;
              }
            ).data
          : (summaryRes as ExecutiveDashboardSummary | null);
      const hasCounts =
        raw &&
        typeof raw === "object" &&
        "counts" in raw &&
        raw.counts &&
        typeof raw.counts === "object";
      if (hasCounts && raw) {
        setSummary(raw as ExecutiveDashboardSummary);
      } else {
        setSummary(null);
      }
    } catch (err) {
      setSummary(null);
      setFetchError(
        err instanceof Error ? err.message : "Failed to load dashboard summary",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const total = summary?.counts?.total ?? 0;
  const pending = summary?.counts?.pending ?? 0;
  const approved = summary?.counts?.approved ?? 0;
  const reverted = summary?.counts?.reverted ?? 0;

  const lastUpdatedLabel = summary?.lastUpdated
    ? formatDistanceToNow(new Date(summary.lastUpdated), { addSuffix: true })
    : undefined;

  const handleCandidateClick = (
    candidateId: string,
    candidateName?: string,
  ) => {
    const nameParam = candidateName
      ? `?name=${encodeURIComponent(slugify(candidateName))}`
      : "";
    router.push(`/executive/total/${candidateId}${nameParam}`);
  };

  const stats: ExecutiveDashboardStats = {
    total,
    pending,
    approved,
    reverted,
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <ExecutiveDashboardHeader
        title="HR Overview"
        subtitle="People, onboarding pipeline, and HR workflows in one place."
        lastUpdated={loading ? undefined : lastUpdatedLabel}
        onRefresh={fetchAll}
      />

      <div className="p-6 space-y-8">
        {fetchError && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {fetchError}. Check that you are logged in as an executive and the
            backend is running, then click Refresh. Quick links below still
            work.
          </div>
        )}

        <div className="space-y-8 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
          <QuickLinkGrid label="People & organization" items={PEOPLE_LINKS} />
          <QuickLinkGrid label="Onboarding & letters" items={ONBOARDING_LINKS} />
          <QuickLinkGrid
            label="Payroll & operations"
            items={PAYROLL_OPERATIONS_LINKS}
          />
        </div>

        {!hideOnboardingStats && (
          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-slate-900">
              Onboarding pipeline
            </h2>
            <p className="text-sm text-slate-600">
              Candidate counts and recent activity across offer and approval
              stages.
            </p>
          </div>
        )}

        {!hideOnboardingStats &&
          (loading ? (
            <StatsOverviewSkeleton />
          ) : (
            <ExecutiveStatsOverview stats={stats} />
          ))}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:items-start">
          <div className="lg:col-span-2">
            {loading ? (
              <RecentActivitySkeleton />
            ) : (
              <RecentActivity
                items={summary?.recentActivity ?? []}
                maxItems={5}
                onCandidateClick={handleCandidateClick}
                showPagination={true}
                defaultPerPage={5}
                perPageOptions={[5, 10, 20]}
              />
            )}
          </div>
          <div className="lg:col-span-1">
            {loading ? (
              <div className="min-h-[220px] rounded-2xl border border-slate-200 bg-white p-5 shadow-sm animate-pulse" />
            ) : (
              <ExecutiveSummaryChart
                pending={pending}
                approved={approved}
                reverted={reverted}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
