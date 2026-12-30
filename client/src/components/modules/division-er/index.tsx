"use client";

import { useRouter } from "next/navigation";
import { useEffect, useCallback, useMemo, useState } from "react";
import { formatDistanceToNow } from "date-fns";

import { statusIcons } from "@/constants/division-er";
import {
  getDivisionErDashboardSummary,
  type DivisionErDashboardSummary,
} from "@/api/division-er";
import { Clock, AlertCircle, CheckCircle } from "lucide-react";
import { slugify } from "@/utils/slug-id";

/** Icons for pipeline stages (Pending, In Progress, Approved, Reverted, Rejected / On Hold). */
const pipelineStatusIcons: Record<
  string,
  React.ComponentType<{ className?: string }>
> = {
  ...statusIcons,
  Pending: AlertCircle,
  "In Progress": Clock,
  Approved: CheckCircle,
  Reverted: AlertCircle,
  "Rejected / On Hold": AlertCircle,
};

import DashboardHeader from "./DashboardHeader";
import QuickActionBar from "./QuickActionBar";
import PeriodStatsSection from "./PeriodStatsSection";
import PipelineSection from "./PipelineSection";
import QuickInsights from "./QuickInsights";
import FooterNotes from "./FooterNotes";
import RecentActivity from "@/components/modules/division-head/RecentActivity";
import { RecentActivitySkeleton } from "@/components/modules/division-head/DashboardSkeletons";

export default function DivisionERDashboard() {
  const router = useRouter();
  const [summary, setSummary] = useState<DivisionErDashboardSummary | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const res = await getDivisionErDashboardSummary();
      const raw =
        res && typeof res === "object" && "data" in res
          ? (res as { data?: DivisionErDashboardSummary }).data
          : (res as DivisionErDashboardSummary | null);
      if (raw?.counts) {
        setSummary(raw);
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
    fetchSummary();
  }, [fetchSummary]);

  const counts = summary?.counts ?? {
    total: 0,
    pending: 0,
    inProgress: 0,
    approved: 0,
    rejected: 0,
    cancelled: 0,
    reverted: 0,
    active: 0,
    activeCarder: 0,
  };
  const total = counts.total || 1;

  const pipelineItems = useMemo(
    () => [
      {
        stage: "Pending",
        count: counts.pending,
        key: "pending",
        color: "bg-blue-500",
        bgColor: "bg-blue-50",
        textColor: "text-blue-700",
      },
      {
        stage: "In Progress",
        count: counts.inProgress,
        key: "in-progress",
        color: "bg-amber-500",
        bgColor: "bg-amber-50",
        textColor: "text-amber-700",
      },
      {
        stage: "Approved",
        count: counts.approved,
        key: "approved",
        color: "bg-emerald-500",
        bgColor: "bg-emerald-50",
        textColor: "text-emerald-700",
      },
      {
        stage: "Reverted",
        count: counts.reverted,
        key: "reverted",
        color: "bg-rose-500",
        bgColor: "bg-rose-50",
        textColor: "text-rose-700",
      },
      {
        stage: "Rejected / On Hold",
        count: counts.rejected + counts.cancelled,
        key: "rejected",
        color: "bg-gray-500",
        bgColor: "bg-gray-50",
        textColor: "text-gray-700",
      },
    ],
    [
      counts.pending,
      counts.inProgress,
      counts.approved,
      counts.reverted,
      counts.rejected,
      counts.cancelled,
    ],
  );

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
    router.push(`/division-er/candidates/${candidateId}${nameParam}`);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white px-7">
      <div className="mx-auto">
        <DashboardHeader
          title="Division ER Dashboard"
          subtitle="Welcome back! Here's your overview of candidate activity and onboarding progress."
          lastUpdated={loading ? undefined : lastUpdatedLabel}
          onRefresh={() => {
            fetchSummary();
            setStatsRefreshKey((k) => k + 1);
          }}
        />

        <QuickActionBar
          onNewCandidate={() => router.push("/division-er/employee-onboarding")}
        />

        {fetchError && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 mb-6">
            {fetchError}. Check that you are logged in as Division ER and the
            backend is running, then click Refresh.
          </div>
        )}

        <PeriodStatsSection
          refreshKey={statsRefreshKey}
          onNavigate={(route) => router.push(route)}
          overallCounts={summary?.counts ?? null}
          overallLoading={loading}
        />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            {loading ? (
              <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 h-80 flex items-center justify-center">
                <div className="bg-gray-200 animate-pulse rounded-xl h-64 w-full max-w-md" />
              </div>
            ) : (
              <PipelineSection
                pipeline={pipelineItems}
                totalValue={total}
                statusIcons={pipelineStatusIcons}
                onViewAll={() => router.push("/division-er/candidates")}
                onStageClick={(key) =>
                  router.push(`/division-er/candidates?pipeline=${key}`)
                }
              />
            )}
          </div>

          <div className="space-y-6">
            {loading ? (
              <RecentActivitySkeleton />
            ) : (
              <RecentActivity
                items={summary?.recentActivity ?? []}
                maxItems={5}
                onCandidateClick={handleCandidateClick}
              />
            )}
            <QuickInsights />
          </div>
        </div>

        <FooterNotes />
      </div>
    </div>
  );
}
