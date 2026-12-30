"use client";

import { useCallback, useEffect, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import ReviewerDashboardHeader from "./ReviewerDashboardHeader";
import ReviewerStatsCard, { type VisaReviewerStats } from "./ReviewerStatsCard";
import { getVisaReviewerDashboardSummary, getPoliceClearancePendingForReviewer } from "@/api/visa-reviewer";
import PoliceClearancePendingWidget from "@/components/modules/visa/shared/PoliceClearancePendingWidget";
import {
  VisaReviewerDateFilterBar,
  VisaReviewerPeriodTables,
  useVisaReviewerPeriodStats,
} from "./VisaReviewerPeriodStats";

/**
 * Visa Reviewer dashboard-only page (onboarding style).
 * Header + stat cards. Used at /visa/reviewer. Clicking a card goes to /visa/reviewer/[filter].
 */
export default function VisaReviewerDashboardOnlyPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [stats, setStats] = useState<VisaReviewerStats>({
    total: 0,
    pending: 0,
    approved: 0,
    reverted: 0,
  });
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);
  const period = useVisaReviewerPeriodStats(statsRefreshKey, true);

  const fetchStats = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await getVisaReviewerDashboardSummary();
      if (res?.success && res?.data) {
        setStats({
          total: res.data.total ?? 0,
          pending: res.data.pending ?? 0,
          approved: res.data.approved ?? 0,
          reverted: res.data.reverted ?? 0,
        });
        setLastUpdated(new Date());
      } else {
        setError(res?.message ?? "Failed to load dashboard summary.");
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to load counts.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const lastUpdatedLabel = lastUpdated
    ? formatDistanceToNow(lastUpdated, { addSuffix: true })
    : undefined;

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
      <ReviewerDashboardHeader
        pageTitle="Dashboard"
        onRefresh={() => {
          fetchStats();
          setStatsRefreshKey((k) => k + 1);
        }}
        isRefreshing={loading}
      />

      <div className="p-6 space-y-6">
        {error && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {error}
          </div>
        )}
        <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4 space-y-4">
        <VisaReviewerDateFilterBar period={period} />
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="bg-white border rounded-2xl p-6 animate-pulse"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="p-3 rounded-xl bg-gray-200 w-12 h-12" />
                  <div className="h-5 w-5 bg-gray-200 rounded" />
                </div>
                <div className="h-4 bg-gray-200 rounded w-1/2 mb-2" />
                <div className="h-8 bg-gray-200 rounded w-1/3" />
              </div>
            ))}
          </div>
        ) : (
          <ReviewerStatsCard
            stats={
              period.dateFilterOn
                ? {
                    total: period.stats?.day.received ?? 0,
                    pending: period.stats?.day.pending ?? 0,
                    approved: period.stats?.day.approved ?? 0,
                    reverted: period.stats?.day.reverted ?? 0,
                  }
                : stats
            }
            statsDate={period.dateFilterOn ? period.date : undefined}
          />
        )}
        </div>

        <VisaReviewerPeriodTables period={period} />

        <PoliceClearancePendingWidget fetcher={getPoliceClearancePendingForReviewer} />
      </div>
    </div>
  );
}
