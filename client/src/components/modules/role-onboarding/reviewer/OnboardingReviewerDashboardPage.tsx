"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";

import ReviewerDashboardHeader from "./ReviewerDashboardHeader";
import ReviewerStatsCards from "./ReviewerStatsCard";
import ReviewerSummaryChart from "./ReviewerSummaryChart";
import OfferAcceptedSection from "./OfferAcceptedSection";
import ContractRenewalSection from "./ContractRenewalSection";
import RecentActivity from "@/components/modules/division-head/RecentActivity";
import {
  StatsOverviewSkeleton,
  RecentActivitySkeleton,
} from "@/components/modules/division-head/DashboardSkeletons";
import {
  getOnboardingReviewerDashboardSummary,
  type OnboardingReviewerDashboardSummary,
} from "@/api/onboarding-team";
import { slugify } from "@/utils/slug-id";
import {
  ReviewerDateFilterBar,
  ReviewerPeriodTables,
  useReviewerPeriodStats,
} from "./ReviewerPeriodStats";

export default function OnboardingReviewerDashboardPage() {
  const router = useRouter();
  const [summary, setSummary] =
    useState<OnboardingReviewerDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);
  const period = useReviewerPeriodStats(statsRefreshKey, true);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const summaryRes = await getOnboardingReviewerDashboardSummary();
      // Backend may return { success, data } or the summary object directly
      const raw =
        summaryRes && typeof summaryRes === "object" && "data" in summaryRes
          ? (
              summaryRes as {
                success?: boolean;
                data?: OnboardingReviewerDashboardSummary;
              }
            ).data
          : (summaryRes as OnboardingReviewerDashboardSummary | null);
      const hasCounts =
        raw &&
        typeof raw === "object" &&
        "counts" in raw &&
        raw.counts &&
        typeof raw.counts === "object";
      if (hasCounts && raw) {
        setSummary(raw as OnboardingReviewerDashboardSummary);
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

  // Cards: selected day's figures while the date filter is on (zeros while
  // loading), else the live ones. The chart below always stays live.
  const day = period.dateFilterOn
    ? (period.stats?.day ?? { received: 0, pending: 0, approved: 0, reverted: 0 })
    : null;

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
    router.push(`/onboarding/reviewer/total/${candidateId}${nameParam}`);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      <ReviewerDashboardHeader
        lastUpdated={loading ? undefined : lastUpdatedLabel}
        onRefresh={() => {
          fetchAll();
          setStatsRefreshKey((k) => k + 1);
        }}
      />

      <div className="p-6 space-y-6">
        {fetchError && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {fetchError}. Check that you are logged in as Onboarding Reviewer
            and the backend is running, then click Refresh.
          </div>
        )}
        <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4 space-y-4">
          <ReviewerDateFilterBar period={period} />
          {loading ? (
            <StatsOverviewSkeleton />
          ) : (
            <ReviewerStatsCards
              total={day ? day.received : total}
              approved={day ? day.approved : approved}
              pending={day ? day.pending : pending}
              reverted={day ? day.reverted : reverted}
              statsDate={period.dateFilterOn ? period.date : undefined}
            />
          )}
        </div>

        <ReviewerPeriodTables period={period} />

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

        <ContractRenewalSection />

        <OfferAcceptedSection compact onConfirmSuccess={fetchAll} />
      </div>
    </div>
  );
}
