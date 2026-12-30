"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";

import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { FileText, FileSignature, ChevronRight, Globe, UserMinus, AlertTriangle, UserCheck, Award } from "lucide-react";
import ExecutiveDashboardHeader from "./ExecutiveDashboardHeader";
import ExecutiveStatsOverview, {
  type ExecutiveDashboardStats,
} from "./ExecutiveStatsOverview";
import ExecutiveSummaryChart from "./ExecutiveSummaryChart";
import {
  ExecutiveDateFilterBar,
  ExecutivePeriodTables,
  useExecutivePeriodStats,
} from "./ExecutivePeriodStats";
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

export default function ExecutiveDashboardPage() {
  const router = useRouter();
  const role = useAuthStore((s) => s.auth?.user?.role);
  const hideOnboardingStats = role === Role.CEO;
  const [summary, setSummary] = useState<ExecutiveDashboardSummary | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  // Date filter (Today / Month / Year) — enabled role by role.
  const hasDateFilter =
    role === Role.GENERAL_HR_MANAGER ||
    role === Role.COO ||
    role === Role.SENIOR_MANAGER_HR;
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);
  const period = useExecutivePeriodStats(
    statsRefreshKey,
    hasDateFilter,
    hasDateFilter,
  );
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

  // While the selected day loads, show zeros rather than the all-time numbers.
  const filteredDay =
    hasDateFilter && period.dateFilterOn
      ? (period.stats?.day ?? { received: 0, pending: 0, approved: 0, reverted: 0 })
      : undefined;
  const stats: ExecutiveDashboardStats = filteredDay
    ? {
        total: filteredDay.received,
        pending: filteredDay.pending,
        approved: filteredDay.approved,
        reverted: filteredDay.reverted,
      }
    : {
    total,
    pending,
    approved,
    reverted,
  };

  const generalHRApprovalLinks = role === Role.GENERAL_HR_MANAGER && (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
      <Link href="/executive/sm-hr-approvals">
        <Card className="hover:bg-slate-50 cursor-pointer bg-white border-blue-100 rounded-2xl transition-all hover:shadow-md h-full">
          <CardContent className="p-4 flex items-center justify-between h-full">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-blue-100 text-blue-600 rounded-xl">
                <UserCheck className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Offer Letter Approval (Local Employees)</h3>
                <p className="text-[10px] text-slate-500">Approve on behalf of Senior Manager HR</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {!!summary?.counts?.smHrPending && summary.counts.smHrPending > 0 && (
                <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-blue-600 text-white text-xs font-bold">
                  {summary.counts.smHrPending}
                </span>
              )}
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </div>
          </CardContent>
        </Card>
      </Link>
      <Link href="/executive/gm-approvals">
        <Card className="hover:bg-slate-50 cursor-pointer bg-white border-purple-100 rounded-2xl transition-all hover:shadow-md h-full">
          <CardContent className="p-4 flex items-center justify-between h-full">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-purple-100 text-purple-600 rounded-xl">
                <Award className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Employment Contract Approval (Local Employees)</h3>
                <p className="text-[10px] text-slate-500">Approve contracts on behalf of General Manager</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {!!summary?.counts?.gmPending && summary.counts.gmPending > 0 && (
                <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-purple-600 text-white text-xs font-bold">
                  {summary.counts.gmPending}
                </span>
              )}
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </div>
          </CardContent>
        </Card>
      </Link>
    </div>
  );

  const signatoryDocumentsLink = (role === Role.SENIOR_MANAGER_HR ||
    role === Role.GENERAL_HR_MANAGER ||
    role === Role.GM ||
    role === Role.CEO ||
    role === Role.COO) && (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
      <Link href="/executive/pending-signatory-documents">
        <Card className="hover:bg-slate-50 cursor-pointer bg-white border-teal-100 rounded-2xl transition-all hover:shadow-md h-full">
          <CardContent className="p-4 flex items-center justify-between h-full">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-teal-100 text-teal-600 rounded-xl">
                <FileSignature className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Signatory Documents</h3>
                <p className="text-[10px] text-slate-500">
                  Offer letters &amp; contracts pending your signature (by salary rule)
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </CardContent>
        </Card>
      </Link>
    </div>
  );

  const allowanceApprovalLinks = (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      <Link href="/executive/allowance-approvals">
        <Card className="hover:bg-slate-50 cursor-pointer bg-white border-blue-100 rounded-2xl transition-all hover:shadow-md h-full">
          <CardContent className="p-4 flex items-center justify-between h-full">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-blue-100 text-blue-600 rounded-xl">
                <FileText className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Allowance</h3>
                <p className="text-[10px] text-slate-500">Sign allowance letters</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </CardContent>
        </Card>
      </Link>
      <Link href="/executive/contract-renewal-approvals">
        <Card className="hover:bg-slate-50 cursor-pointer border-indigo-100 bg-white rounded-2xl transition-all hover:shadow-md h-full">
          <CardContent className="p-4 flex items-center justify-between h-full">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-indigo-100 text-indigo-600 rounded-xl">
                <FileSignature className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Renewals</h3>
                <p className="text-[10px] text-slate-500">Sign contract renewals</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </CardContent>
        </Card>
      </Link>
      <Link href="/executive/service-letters">
        <Card className="hover:bg-slate-50 cursor-pointer border-emerald-100 bg-white rounded-2xl transition-all hover:shadow-md h-full">
          <CardContent className="p-4 flex items-center justify-between h-full">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-emerald-100 text-emerald-600 rounded-xl">
                <FileSignature className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Service Letters</h3>
                <p className="text-[10px] text-slate-500">Sign offboarding letters</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </CardContent>
        </Card>
      </Link>
      <Link href="/executive/visa-cancellations">
        <Card className="hover:bg-slate-50 cursor-pointer border-amber-100 bg-white rounded-2xl transition-all hover:shadow-md h-full">
          <CardContent className="p-4 flex items-center justify-between h-full">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-amber-100 text-amber-600 rounded-xl">
                <UserMinus className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Visa Batch</h3>
                <p className="text-[10px] text-slate-500">Sign expat visa requests</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </CardContent>
        </Card>
      </Link>
      <Link href="/executive/behavioral-issues">
        <Card className="hover:bg-slate-50 cursor-pointer border-rose-100 bg-white rounded-2xl transition-all hover:shadow-md h-full">
          <CardContent className="p-4 flex items-center justify-between h-full">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-rose-100 text-rose-600 rounded-xl">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Behavioral</h3>
                <p className="text-[10px] text-slate-500">Approve formal letters</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </CardContent>
        </Card>
      </Link>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <ExecutiveDashboardHeader
        lastUpdated={loading ? undefined : lastUpdatedLabel}
        onRefresh={() => {
          fetchAll();
          setStatsRefreshKey((k) => k + 1);
        }}
      />

      <div className="p-6 space-y-6">
        {fetchError && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {fetchError}. Check that you are logged in as an executive (Senior
            Manager HR, GM, or CEO) and the backend is running, then click
            Refresh.
          </div>
        )}
        {loading ? (
          hideOnboardingStats ? (
            allowanceApprovalLinks
          ) : (
            <StatsOverviewSkeleton />
          )
        ) : (
          <>
            {!hideOnboardingStats &&
              (hasDateFilter ? (
                <div className="rounded-2xl border border-slate-200 bg-white/60 p-4 space-y-4">
                  <ExecutiveDateFilterBar period={period} />
                  <ExecutiveStatsOverview
                    stats={stats}
                    statsDate={
                      hasDateFilter && period.dateFilterOn
                        ? period.date
                        : undefined
                    }
                  />
                </div>
              ) : (
                <ExecutiveStatsOverview stats={stats} />
              ))}
            {hasDateFilter && <ExecutivePeriodTables period={period} />}
            {generalHRApprovalLinks}
            {signatoryDocumentsLink}
            {allowanceApprovalLinks}
          </>
        )}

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
