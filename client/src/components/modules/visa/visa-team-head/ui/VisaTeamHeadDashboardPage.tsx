"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { CalendarCheck2, FileCheck, FileText, RefreshCw, Send } from "lucide-react";
import DashboardHeader from "../ui/DashboardHeader";
import StatsOverview from "../ui/StatsOverview";
import {
  VisaTeamDateFilterBar,
  VisaTeamPeriodTables,
  useVisaTeamPeriodStats,
} from "@/components/modules/visa/visa-team/VisaTeamPeriodStats";
import {
  getVisaHeadCandidatesByStatus,
  getVisaHeadDashboardSummary,
  getSuperAdminVisaDashboardSummary,
  getVisaTeamDashboardSummary,
  getVisaTeamPeriodStats,
  getVisaTeamHeadPeriodStats,
  getVisaTeamCandidatesByStatus,
  getPcecBatchInfo,
  getDieRequestBatches,
  getHcuBatchInfo,
  getLeBatchInfo,
  getRvBatches,
  getCandidatesWithoutPoliceClearance,
  type VisaHeadStatus,
} from "@/api/visa-head";
import { VISA_STATUS_CONFIG } from "@/constants/visa";
import RecentActivity from "@/components/modules/division-head/RecentActivity";
import ReviewerSummaryChart from "@/components/modules/role-onboarding/reviewer/ReviewerSummaryChart";
import {
  StatsOverviewSkeleton,
  RecentActivitySkeleton,
} from "@/components/modules/division-head/DashboardSkeletons";
import { slugify } from "@/utils/slug-id";

type FilterType =
  | "total"
  | "pending"
  | "approved"
  | "reverted"
  | "le-workorder";

type ApiCandidate = {
  id: string;
  employeeId: string;
  employeeNo: string | null;
  fullName: string;
  nameWithInitials: string;
  email: string;
  contactNumber: string;
  positionAppliedFor: string;
  designation: string;
  divisionCode: string;
  subdivisionCode: string;
  employmentType: string;
  nationality: string;
  isExpat: boolean;
  commencementDate: string;
  createdAt: string;
  updatedAt: string;
  status?: string;
};

export type DashboardStats = {
  total: number;
  pending: number;
  approved: number;
  reverted: number;
  leWorkorder?: number;
};

const DEFAULT_BASE_PATH = "/visa/team";

export default function VisaTeamHeadDashboardPage({
  filter = "total",
  variant = "visa-team-head",
  basePath = DEFAULT_BASE_PATH,
}: {
  filter?: FilterType;
  /** "visa-team-head" | "visa-team" | "super-admin" - changes header branding */
  variant?: "visa-team-head" | "visa-team" | "super-admin";
  /** Base path for all links (e.g. /super-admin/visa). Default: /visa/team */
  basePath?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [error, setError] = useState("");
  const [candidates, setCandidates] = useState<ApiCandidate[]>([]);
  const [stats, setStats] = useState<DashboardStats>({
    total: 0,
    pending: 0,
    approved: 0,
    reverted: 0,
    leWorkorder: 0,
  });
  const [pcecCount, setPcecCount] = useState<number>(0);
  const [dieCount, setDieCount] = useState<number>(0);
  const [hcuReadyCount, setHcuReadyCount] = useState<number>(0);
  const [policeClearancePendingCount, setPoliceClearancePendingCount] = useState<number>(0);
  const [rvCount, setRvCount] = useState<number>(0);
  const [extraLoading, setExtraLoading] = useState(true);

  // Dynamic status mapping from config
  const filterToApiStatus: Record<FilterType, VisaHeadStatus> =
    Object.fromEntries(
      VISA_STATUS_CONFIG.map((s) => [s.filter, s.apiStatus as VisaHeadStatus])
    ) as Record<FilterType, VisaHeadStatus>;

  const [recentActivity, setRecentActivity] = useState<
    Array<{
      id: string;
      candidateId: string;
      candidateName: string;
      formStatus: string | null;
      action: string;
      role: string;
      actedBy: { id: string; name: string; email: string } | null;
      actedAt: string;
      comment?: string;
    }>
  >([]);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const isVisaTeam = variant === "visa-team";

  const isSuperAdmin = variant === "super-admin";

  // Date filter (Today / Month / Year): Visa Team and Visa Team Head dashboard
  // view only, not Super Admin.
  const hasDateFilter = !isSuperAdmin && filter === "total";
  // Opens on All time, with cards opening the records behind their number.
  const hasClickableStats = isVisaTeam || variant === "visa-team-head";
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);
  const period = useVisaTeamPeriodStats(
    statsRefreshKey,
    hasDateFilter,
    isVisaTeam ? getVisaTeamPeriodStats : getVisaTeamHeadPeriodStats,
    hasClickableStats,
  );

  const fetchStats = useCallback(async () => {
    try {
      setStatsLoading(true);
      const res = isSuperAdmin
        ? await getSuperAdminVisaDashboardSummary()
        : isVisaTeam
          ? await getVisaTeamDashboardSummary()
          : await getVisaHeadDashboardSummary();
      if (res?.success && res?.data) {
        setStats((prev) => ({
          total: res.data!.total ?? 0,
          pending: res.data!.pending ?? 0,
          approved: res.data!.approved ?? 0,
          reverted: res.data!.reverted ?? 0,
          leWorkorder: prev.leWorkorder ?? 0,
        }));
        setRecentActivity(res.data!.recentActivity ?? []);
        setLastUpdated(res.data!.lastUpdated ?? null);
      } else {
        const getCandidates = isVisaTeam
          ? getVisaTeamCandidatesByStatus
          : isSuperAdmin
            ? getVisaHeadCandidatesByStatus
            : getVisaHeadCandidatesByStatus;
        const [totalRes, pendingRes, approvedRes, returnedRes] =
          await Promise.all([
            getCandidates("all"),
            getCandidates("PENDING"),
            getCandidates("APPROVED"),
            getCandidates("RETURNED"),
          ]);
        setStats((prev) => ({
          total: totalRes?.success ? (totalRes.data as any)?.length ?? 0 : 0,
          pending: pendingRes?.success ? (pendingRes.data as any)?.length ?? 0 : 0,
          approved: approvedRes?.success ? (approvedRes.data as any)?.length ?? 0 : 0,
          reverted: returnedRes?.success ? (returnedRes.data as any)?.length ?? 0 : 0,
          leWorkorder: prev.leWorkorder ?? 0,
        }));
        setRecentActivity([]);
      }
    } catch (e: unknown) {
      console.error("Error fetching visa dashboard:", e);
    } finally {
      setStatsLoading(false);
    }
  }, [isVisaTeam, isSuperAdmin]);

  const fetchExtraStats = useCallback(async () => {
    try {
      setExtraLoading(true);
      const [pcecRes, dieRes, hcuRes, leBatchRes, pcPendingRes, rvRes] = await Promise.all([
        getPcecBatchInfo(),
        getDieRequestBatches(),
        getHcuBatchInfo(),
        getLeBatchInfo(),
        getCandidatesWithoutPoliceClearance({ page: 1, limit: 1, offerLetterStatus: "pending" }),
        getRvBatches(),
      ]);
      const pcecInfo = pcecRes?.success && pcecRes?.data ? pcecRes.data : null;
      const pcec = pcecInfo && typeof pcecInfo.total === "number" ? pcecInfo.total : 0;
      const die =
        dieRes?.success && Array.isArray(dieRes.data) ? dieRes.data.length : 0;
      const hcuInfo = hcuRes?.success && hcuRes?.data ? hcuRes.data : null;
      const hcuReady =
        hcuInfo && typeof (hcuInfo as { readyForBooking?: number }).readyForBooking === "number"
          ? (hcuInfo as { readyForBooking: number }).readyForBooking
          : 0;
      setPcecCount(pcec);
      setDieCount(die);
      setHcuReadyCount(hcuReady);

      const pcPendingData = pcPendingRes?.data ?? pcPendingRes;
      setPoliceClearancePendingCount(
        typeof pcPendingData?.totalCount === "number" ? pcPendingData.totalCount : 0
      );

      const rv = rvRes?.success && Array.isArray((rvRes as any).data) ? (rvRes as any).data.length : 0;
      setRvCount(rv);

      // Update LE Workorder count in stats for the stats card
      const leData =
        leBatchRes &&
          typeof leBatchRes === "object" &&
          "data" in leBatchRes &&
          leBatchRes.data
          ? (leBatchRes as { data: { total?: number } }).data
          : null;
      const leTotal =
        leData && typeof leData.total === "number" ? leData.total : 0;
      setStats((prev) => ({ ...prev, leWorkorder: leTotal }));
    } catch {
      setPcecCount(0);
      setDieCount(0);
      setHcuReadyCount(0);
      setPoliceClearancePendingCount(0);
      setRvCount(0);
      setStats((prev) => ({ ...prev, leWorkorder: 0 }));
    } finally {
      setExtraLoading(false);
    }
  }, []);

  const fetchCandidates = async () => {
    try {
      setLoading(true);
      setError("");

      const apiStatus = filterToApiStatus[filter];
      // console.log(
      //   `📋 Fetching candidates for filter: ${filter}, API status: ${apiStatus}`
      // );

      const res = isVisaTeam
        ? await getVisaTeamCandidatesByStatus(apiStatus)
        : await getVisaHeadCandidatesByStatus(apiStatus);

      if (res?.success) {
        const candidatesData = res.data || [];
        setCandidates(candidatesData);
        // console.log(
        //   `✅ Loaded ${candidatesData.length} candidates for ${filter}`
        // );
      } else {
        setCandidates([]);
        setError(res?.message || "Failed to fetch candidates");
      }
    } catch (err: any) {
      setError(err?.message || "Something went wrong");
      setCandidates([]);
    } finally {
      setLoading(false);
    }
  };

  /** Date view: cards open the records behind their number. */
  const STATS_CARD_BY_FILTER: Record<string, string> = {
    total: "received",
    pending: "pending",
    approved: "approved",
    reverted: "reverted",
    "le-workorder": "leWorkorder",
  };
  const handleFilterClick = (newFilter: string) => {
    const statsCard = STATS_CARD_BY_FILTER[newFilter];
    const withCard =
      hasClickableStats && hasDateFilter && period.dateFilterOn && statsCard;
    router.push(
      withCard
        ? `${basePath}/${newFilter}?statsCard=${statsCard}&statsDate=${period.date}`
        : `${basePath}/${newFilter as FilterType}`,
    );
  };

  const handleRefresh = async () => {
    await Promise.all([fetchStats(), fetchCandidates(), fetchExtraStats()]);
  };



  // ✅ Fetch stats on initial load
  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  useEffect(() => {
    fetchExtraStats();
  }, [fetchExtraStats]);

  // ✅ Fetch candidates when filter changes
  useEffect(() => {
    fetchCandidates();
  }, [filter]);

  const pageTitle =
    filter === "total"
      ? "Visa Team Head Dashboard"
      : filter === "pending"
        ? "Pending Visa Applications"
        : filter === "approved"
          ? "Approved Visa Applications"
          : filter === "le-workorder"
            ? "LE Workorder"
            : "Returned Visa Applications";

  const lastUpdatedLabel = lastUpdated
    ? formatDistanceToNow(new Date(lastUpdated), { addSuffix: true })
    : undefined;

  const handleCandidateClick = (
    candidateId: string,
    candidateName?: string
  ) => {
    const nameParam = candidateName?.trim()
      ? `?name=${encodeURIComponent(slugify(candidateName))}`
      : "";
    router.push(`${basePath}/total/${candidateId}${nameParam}`);
  };

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
      <DashboardHeader
        onRefresh={() => {
          handleRefresh();
          setStatsRefreshKey((k) => k + 1);
        }}
        lastUpdated={statsLoading ? undefined : lastUpdatedLabel}
        variant={variant}
        policeClearanceHref={`${basePath}/police-clearance`}
        policeClearancePendingCount={policeClearancePendingCount}
      />

      <div className="p-6 space-y-6">
        {hasDateFilter ? (
          <>
            <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4 space-y-4">
              <VisaTeamDateFilterBar period={period} />
              {statsLoading ? (
                <StatsOverviewSkeleton />
              ) : (
                <StatsOverview
                  stats={
                    period.dateFilterOn
                      ? {
                          total: period.stats?.day.received ?? 0,
                          pending: period.stats?.day.pending ?? 0,
                          approved: period.stats?.day.approved ?? 0,
                          reverted: period.stats?.day.reverted ?? 0,
                          leWorkorder: period.stats?.day.leWorkorder ?? 0,
                        }
                      : stats
                  }
                  activeFilter={filter}
                  onFilterClick={handleFilterClick}
                />
              )}
            </div>
            <VisaTeamPeriodTables period={period} />
          </>
        ) : statsLoading ? (
          <StatsOverviewSkeleton />
        ) : (
          <StatsOverview
            stats={stats}
            activeFilter={filter}
            onFilterClick={handleFilterClick}
          />
        )}

        {/* Recent Activity + Chart (dashboard summary) */}
        {filter === "total" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:items-start">
            <div className="lg:col-span-2">
              {statsLoading ? (
                <RecentActivitySkeleton />
              ) : (
                <RecentActivity
                  items={recentActivity}
                  maxItems={5}
                  onCandidateClick={handleCandidateClick}
                />
              )}
            </div>
            <div className="lg:col-span-1">
              {statsLoading ? (
                <div className="min-h-[220px] rounded-2xl border border-slate-200 bg-white p-5 shadow-sm animate-pulse" />
              ) : (
                <ReviewerSummaryChart
                  pending={stats.pending}
                  approved={stats.approved}
                  reverted={stats.reverted}
                />
              )}
            </div>
          </div>
        )}

        {/* Quick links: PCEC, DIE & HCU Booking */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
          {extraLoading ? (
            <>
              <div className="rounded-2xl p-6 animate-pulse bg-white shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="h-4 bg-gray-200 rounded w-24 mb-2" />
                    <div className="h-8 bg-gray-200 rounded w-12" />
                    <div className="h-3 bg-gray-200 rounded w-40 mt-2" />
                  </div>
                  <div className="p-3 rounded-xl bg-gray-200 w-12 h-12" />
                </div>
              </div>
              <div className="rounded-2xl p-6 animate-pulse bg-white shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="h-4 bg-gray-200 rounded w-24 mb-2" />
                    <div className="h-8 bg-gray-200 rounded w-12" />
                    <div className="h-3 bg-gray-200 rounded w-44 mt-2" />
                  </div>
                  <div className="p-3 rounded-xl bg-gray-200 w-12 h-12" />
                </div>
              </div>
            </>
          ) : (
            <>
              <button
                onClick={() => router.push(`${basePath}/pcec`)}
                className="text-left p-6 rounded-2xl border border-gray-200 bg-white hover:border-blue-300 hover:shadow-md transition-all group"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-500 mb-1">
                      PCEC Batches
                    </p>
                    <p className="text-2xl font-bold text-gray-900">
                      {pcecCount}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      View and download PCEC batches
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-100 text-emerald-600 group-hover:bg-emerald-200 transition-colors">
                    <FileCheck className="h-6 w-6" />
                  </div>
                </div>
              </button>
              <button
                onClick={() => router.push(`${basePath}/die`)}
                className="text-left p-6 rounded-2xl border border-gray-200 bg-white hover:border-blue-300 hover:shadow-md transition-all group"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-500 mb-1">
                      DIE Batches
                    </p>
                    <p className="text-2xl font-bold text-gray-900">
                      {dieCount}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      Create and manage DIE request batches
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-indigo-100 text-indigo-600 group-hover:bg-indigo-200 transition-colors">
                    <Send className="h-6 w-6" />
                  </div>
                </div>
              </button>
              {hcuReadyCount > 0 && (
                <button
                  onClick={() => router.push(`${basePath}/hcu`)}
                  className="text-left p-6 rounded-2xl border border-gray-200 bg-white hover:border-blue-300 hover:shadow-md transition-all group"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-500 mb-1">
                        HCU
                      </p>
                      <p className="text-2xl font-bold text-gray-900">
                        {hcuReadyCount}
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        Booking & status (Division ER done)
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-teal-100 text-teal-600 group-hover:bg-teal-200 transition-colors">
                      <CalendarCheck2 className="h-6 w-6" />
                    </div>
                  </div>
                </button>
              )}
              {(stats.leWorkorder ?? 0) > 0 && (
                <button
                  onClick={() => router.push(`${basePath}/le-workorder`)}
                  className="text-left p-6 rounded-2xl border border-gray-200 bg-white hover:border-blue-300 hover:shadow-md transition-all group"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-500 mb-1">
                        LE Workorder
                      </p>
                      <p className="text-2xl font-bold text-gray-900">
                        {stats.leWorkorder}
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        Landing endorsement batches
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-100 text-amber-600 group-hover:bg-amber-200 transition-colors">
                      <FileText className="h-6 w-6" />
                    </div>
                  </div>
                </button>
              )}
              {rvCount > 0 && (
                <button
                  onClick={() => router.push(`${basePath}/rv`)}
                  className="text-left p-6 rounded-2xl border border-gray-200 bg-white hover:border-blue-300 hover:shadow-md transition-all group"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-500 mb-1">
                        RV
                      </p>
                      <p className="text-2xl font-bold text-gray-900">
                        {rvCount}
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        Renewal visa batches
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-violet-100 text-violet-600 group-hover:bg-violet-200 transition-colors">
                      <RefreshCw className="h-6 w-6" />
                    </div>
                  </div>
                </button>
              )}
            </>
          )}
        </div>

        {/* Debug info - remove in production */}
        {/* <div className="p-3 bg-blue-50 rounded-lg text-sm text-blue-700">
          <div className="font-semibold">Debug Info:</div>
          <div>Current Filter: <span className="font-mono">{filter}</span></div>
          <div>Stats: total={stats.total}, pending={stats.pending}, approved={stats.approved}, reverted={stats.reverted}</div>
          <div>Candidates loaded: {candidates.length}</div>
          <div>Stats Loading: {statsLoading ? "Yes" : "No"}</div>
          <div>Candidates Loading: {loading ? "Yes" : "No"}</div>
        </div> */}

        {/* Loading State for candidates */}
        {/* {loading && (
          <div className="p-8 bg-white border rounded-xl flex justify-center items-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            <span className="ml-3">Loading applications...</span>
          </div>
        )} */}

        {/* Error State */}
        {error && !loading && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700">
            <div className="flex items-center justify-between">
              <div>
                <strong>Error:</strong> {error}
              </div>
              <button
                onClick={handleRefresh}
                className="ml-4 px-4 py-2 bg-red-100 hover:bg-red-200 rounded-md text-red-700 font-medium"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {/* Data Table */}
        {/* {!loading && !error && (
          <div className="bg-white border rounded-xl overflow-hidden shadow-sm">
            <div className="p-4 border-b bg-gray-50">
              <h2 className="text-lg font-semibold">Applications List</h2>
              <p className="text-sm text-gray-500 mt-1">
                Showing {candidates.length} application{candidates.length !== 1 ? 's' : ''}
              </p>
            </div>
            
            {candidates.length === 0 ? (
              <div className="p-8 text-center text-gray-500">
                <svg className="w-12 h-12 mx-auto text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z" />
                </svg>
                <p className="mt-2 text-gray-400">No applications found for this filter</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="p-3 text-left font-medium text-gray-700">Employee ID</th>
                      <th className="p-3 text-left font-medium text-gray-700">Full Name</th>
                      <th className="p-3 text-left font-medium text-gray-700">Email</th>
                      <th className="p-3 text-left font-medium text-gray-700">Contact</th>
                      <th className="p-3 text-left font-medium text-gray-700">Position</th>
                      <th className="p-3 text-left font-medium text-gray-700">Division</th>
                      <th className="p-3 text-left font-medium text-gray-700">Status</th>
                      <th className="p-3 text-left font-medium text-gray-700">Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {candidates.map((candidate) => (
                      <tr 
                        key={candidate.id} 
                        className="border-b hover:bg-gray-50 last:border-none"
                      >
                        <td className="p-3">{candidate.employeeId || "N/A"}</td>
                        <td className="p-3 font-medium">{candidate.fullName}</td>
                        <td className="p-3">{candidate.email}</td>
                        <td className="p-3">{candidate.contactNumber}</td>
                        <td className="p-3">{candidate.positionAppliedFor}</td>
                        <td className="p-3">{candidate.divisionCode}</td>
                        <td className="p-3">
                          <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                            candidate.status === 'APPROVED' 
                              ? 'bg-green-100 text-green-800'
                              : candidate.status === 'PENDING'
                              ? 'bg-yellow-100 text-yellow-800'
                              : candidate.status === 'RETURNED'
                              ? 'bg-orange-100 text-orange-800'
                              : 'bg-gray-100 text-gray-800'
                          }`}>
                            {candidate.status || 'PENDING'}
                          </span>
                        </td>
                        <td className="p-3">
                          <button 
                            onClick={() => router.push(`${basePath}/total/${candidate.id}`)}
                            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-sm font-medium transition-colors"
                          >
                            View Details
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )} */}
      </div>
    </div>
  );
}
