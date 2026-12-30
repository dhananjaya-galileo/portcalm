"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";

import PoeaDashboardHeader from "./PoeaDashboardHeader";
import PoeaStatsCard from "./PoeaStatsCard";
import ReviewerSummaryChart from "@/components/modules/role-onboarding/reviewer/ReviewerSummaryChart";
import RecentActivity from "@/components/modules/division-head/RecentActivity";
import {
  StatsOverviewSkeleton,
  RecentActivitySkeleton,
} from "@/components/modules/division-head/DashboardSkeletons";
import { getPoeaDashboardSummary } from "@/api/visa-poea";
import {
  PoeaDateFilterBar,
  PoeaPeriodTables,
  usePoeaPeriodStats,
} from "./PoeaPeriodStats";
import { slugify } from "@/utils/slug-id";

export default function PoeaDashboardPage() {
  const router = useRouter();
  const [summary, setSummary] = useState<{
    counts: { total: number; pending: number; approved: number; reverted: number };
    recentActivity: Array<{
      id: string;
      candidateId: string;
      candidateName: string;
      formStatus: string | null;
      action: string;
      role: string;
      actedBy: { id: string; name: string; email: string } | null;
      actedAt: string;
      comment?: string;
    }>;
    lastUpdated?: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);
  const period = usePoeaPeriodStats(statsRefreshKey, true);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const res = await getPoeaDashboardSummary();
      if (res?.success && res?.data) {
        setSummary({
          counts: {
            total: res.data.total ?? 0,
            pending: res.data.pending ?? 0,
            approved: res.data.approved ?? 0,
            reverted: res.data.reverted ?? 0,
          },
          recentActivity: res.data.recentActivity ?? [],
          lastUpdated: res.data.lastUpdated,
        });
      } else {
        setSummary(null);
      }
    } catch (err) {
      setSummary(null);
      setFetchError(
        err instanceof Error ? err.message : "Failed to load dashboard summary"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Selected day's figures while the date filter is on (zeros while loading),
  // else the live all-time figures.
  const day = period.dateFilterOn
    ? (period.stats?.day ?? { received: 0, pending: 0, approved: 0, reverted: 0 })
    : null;
  const total = day ? day.received : (summary?.counts?.total ?? 0);
  const pending = day ? day.pending : (summary?.counts?.pending ?? 0);
  const approved = day ? day.approved : (summary?.counts?.approved ?? 0);
  const reverted = day ? day.reverted : (summary?.counts?.reverted ?? 0);

  const lastUpdatedLabel = summary?.lastUpdated
    ? formatDistanceToNow(new Date(summary.lastUpdated), { addSuffix: true })
    : undefined;

  const handleCandidateClick = (
    candidateId: string,
    candidateName?: string
  ) => {
    const nameParam = candidateName
      ? `?name=${encodeURIComponent(slugify(candidateName))}`
      : "";
    router.push(`/visa/poea/total/${candidateId}${nameParam}`);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      <PoeaDashboardHeader
        lastUpdated={loading ? undefined : lastUpdatedLabel}
        onRefresh={() => {
          fetchAll();
          setStatsRefreshKey((k) => k + 1);
        }}
      />

      <div className="p-6 space-y-6">
        {fetchError && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {fetchError}. Check that you are logged in as POEA Processor and the
            backend is running, then click Refresh.
          </div>
        )}
        <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4 space-y-4">
          <PoeaDateFilterBar period={period} />
          {loading ? (
            <StatsOverviewSkeleton />
          ) : (
            <PoeaStatsCard
              total={total}
              approved={approved}
              pending={pending}
              reverted={reverted}
              loading={loading}
              statsDate={period.dateFilterOn ? period.date : undefined}
            />
          )}
        </div>

        <PoeaPeriodTables period={period} />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:items-start">
          <div className="lg:col-span-2">
            {loading ? (
              <RecentActivitySkeleton />
            ) : (
              <RecentActivity
                items={summary?.recentActivity ?? []}
                maxItems={5}
                onCandidateClick={handleCandidateClick}
              />
            )}
          </div>
          <div className="lg:col-span-1">
            {loading ? (
              <div className="min-h-[220px] rounded-2xl border border-slate-200 bg-white p-5 shadow-sm animate-pulse" />
            ) : (
              <ReviewerSummaryChart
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
