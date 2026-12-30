"use client";

import { useCallback, useEffect, useState } from "react";
import ApproverDashboardHeader from "./ApproverDashboardHeader";
import ApproverStatsCard, { type VisaApproverStats } from "./ApproverStatsCard";
import {
  getVisaApproverCandidatesByStatus,
  getPoliceClearancePendingForApprover,
  type VisaApproverStatus,
} from "@/api/visa-approver";
import PoliceClearancePendingWidget from "@/components/modules/visa/shared/PoliceClearancePendingWidget";
import {
  VisaApproverDateFilterBar,
  VisaApproverPeriodTables,
  useVisaApproverPeriodStats,
} from "./VisaApproverPeriodStats";

/**
 * Visa Approver dashboard: header + stat cards.
 * Stats are fetched via parallel get-all-candidates calls (all, PENDING, APPROVED, RETURNED).
 */
export default function VisaApproverDashboardOnlyPage() {
  const [loading, setLoading] = useState(true);
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);
  const period = useVisaApproverPeriodStats(statsRefreshKey, true);
  const [error, setError] = useState("");
  const [stats, setStats] = useState<VisaApproverStats>({
    total: 0,
    pending: 0,
    approved: 0,
    reverted: 0,
  });

  const fetchStats = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [allRes, pendingRes, approvedRes, returnedRes] = await Promise.all([
        getVisaApproverCandidatesByStatus({ status: "all", limit: 1 }),
        getVisaApproverCandidatesByStatus({ status: "PENDING", limit: 1 }),
        getVisaApproverCandidatesByStatus({ status: "APPROVED", limit: 1 }),
        getVisaApproverCandidatesByStatus({ status: "RETURNED", limit: 1 }),
      ]);

      const total = allRes?.success ? allRes.total ?? 0 : 0;
      const pending = pendingRes?.success ? pendingRes.total ?? 0 : 0;
      const approved = approvedRes?.success ? approvedRes.total ?? 0 : 0;
      const reverted = returnedRes?.success ? returnedRes.total ?? 0 : 0;

      setStats({ total, pending, approved, reverted });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load counts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
      <ApproverDashboardHeader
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
        <VisaApproverDateFilterBar period={period} />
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
          <ApproverStatsCard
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

        <VisaApproverPeriodTables period={period} />

        <PoliceClearancePendingWidget fetcher={getPoliceClearancePendingForApprover} />
      </div>
    </div>
  );
}
