"use client";

import {
  LayoutDashboard,
  Users,
  Loader2,
  Clock,
  CheckCircle2,
  Hourglass,
  XCircle,
  UserPlus,
  UserCog,
  TrendingUp,
  AlertCircle,
} from "lucide-react";
import { useAuthStore } from "@/store/auth/auth.store";
import { useEffect, useMemo } from "react";
import { useHrbpHeadStore, type HrbpHeadStore } from "@/store/hrbp-head/hrbpHeadStore";
import Link from "next/link";
import { HrStatCard } from "../hrbp/HrStatCard";

export interface HrHeadDashboardViewProps {
  /** Route prefix for the stat card links (e.g. "/hrbp-head" or "/client-service"). */
  basePath?: string;
  /** Store hook providing the dashboard-stats slice; swap to reuse this UI for another scope. */
  useStore?: () => Pick<HrbpHeadStore, "dashboardStats" | "loading" | "fetchDashboardStats">;
  /** Badge text shown above the heading (e.g. "HRBP Head Dashboard" or "Client Service Dashboard"). */
  badgeLabel?: string;
  /** Main heading. */
  heading?: string;
  /** Sub-heading; receives the signed-in user's name. */
  description?: (userName: string) => string;
  /** Name shown when the signed-in user's own name isn't loaded yet. */
  fallbackUserName?: string;
  /** Replaces the two stat-card rows when given (HRBP Head's date-based stats).
   *  Other roles omit it and keep the original cards. */
  statsSection?: React.ReactNode;
}

/**
 * HRBP Head / Senior Manager HR view – strategic overview, division summary, HRBP metrics.
 * Reusable; rendered by HrDashboardPage when role is HRBP_HEAD or SENIOR_MANAGER_HR, and by
 * Client Service Head/Team's dashboard (same UI, scoped to their assigned Division/Sub-Division).
 */
export function HrHeadDashboardView({
  basePath = "/hrbp-head",
  useStore = useHrbpHeadStore,
  badgeLabel = "HRBP Head Dashboard",
  heading = "Strategic HR Overview",
  description = (userName) =>
    `Welcome, ${userName}. Division-level analytics and HRBP performance.`,
  fallbackUserName = "HRBP Head",
  statsSection,
}: HrHeadDashboardViewProps = {}) {
  const auth = useAuthStore((s) => s.auth);
  const { dashboardStats, loading, fetchDashboardStats } = useStore();

  const statusChart = useMemo(() => {
    const inProgress = dashboardStats?.inProgress ?? 0;
    const pending = dashboardStats?.pending ?? 0;
    const completed = dashboardStats?.completed ?? 0;
    const rejected = dashboardStats?.rejected ?? 0;
    const total = Math.max(inProgress + pending + completed + rejected, 1);

    const p1 = (inProgress / total) * 100;
    const p2 = (pending / total) * 100;
    const p3 = (completed / total) * 100;
    const p4 = (rejected / total) * 100;

    return {
      total,
      items: [
        { label: "In Progress", value: inProgress, color: "#3b82f6" },
        { label: "Pending", value: pending, color: "#f59e0b" },
        { label: "Completed", value: completed, color: "#22c55e" },
        { label: "Rejected", value: rejected, color: "#ef4444" },
      ],
      conic: `conic-gradient(
        #3b82f6 0% ${p1}%,
        #f59e0b ${p1}% ${p1 + p2}%,
        #22c55e ${p1 + p2}% ${p1 + p2 + p3}%,
        #ef4444 ${p1 + p2 + p3}% 100%
      )`,
    };
  }, [dashboardStats]);

  const stepChart = useMemo(() => {
    const steps = dashboardStats?.byStepOrder;
    const values = steps
      ? [
          { label: "Step 1", value: steps[0] ?? 0 },
          { label: "Step 2", value: steps[1] ?? 0 },
          { label: "Step 3", value: steps[2] ?? 0 },
          { label: "Step 4", value: steps[3] ?? 0 },
          { label: "Step 5", value: steps[4] ?? 0 },
          { label: "Step 6", value: steps[5] ?? 0 },
          { label: "Step 7", value: steps[6] ?? 0 },
        ]
      : [];

    const max = Math.max(...values.map((v) => v.value), 1);
    return { values, max };
  }, [dashboardStats]);

  useEffect(() => {
    const loadData = async () => {
      try {
        await fetchDashboardStats();
      } catch (error) {
        console.error("Error loading dashboard data:", error);
      }
    };
    void loadData();
  }, [fetchDashboardStats]);

  // Calculate conversion rate
  const getConversionRate = (): string => {
    if (!dashboardStats) return "0%";
    return `${dashboardStats.conversionRate ?? 0}%`;
  };

  if (loading && !dashboardStats) {
    return (
      <div className="min-h-screen bg-gray-50 p-6 flex items-center justify-center">
        <div className="flex items-center gap-2 text-gray-600">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>Loading dashboard data...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6 space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-50 text-purple-700 text-xs font-medium border border-purple-100 mb-2">
            <LayoutDashboard className="h-3 w-3" />
            {badgeLabel}
          </span>
          <h1 className="text-2xl font-bold text-gray-900">
            {heading}
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            {description(auth?.user?.name || fallbackUserName)}
          </p>
        </div>
      </div>

      {statsSection}
      {!statsSection && (
      <>
      {/* Main Stats Cards with Links */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Link
          href={`${basePath}/candidates`}
          className="block transition-transform hover:scale-105"
        >
          <HrStatCard
            title="Total Candidates"
            description="All candidates in onboarding pipeline"
            value={dashboardStats?.totalCandidates?.toString() || "0"}
            icon={Users}
            highlight
          />
        </Link>

        <Link
          href={`${basePath}/employees`}
          className="block transition-transform hover:scale-105"
        >
          <HrStatCard
            title="Total Employees"
            description="Employees in your division scope"
            value={(dashboardStats?.totalEmployees ?? 0).toString()}
            icon={UserCog}
          />
        </Link>

        <HrStatCard
          title="Conversion Rate"
          description="Candidates converted to employees"
          value={getConversionRate()}
          icon={TrendingUp}
        />

        <HrStatCard
          title="Division ER Tasks"
          description="Candidates awaiting division ER action"
          value={(dashboardStats?.divisionErTasks ?? 0).toString()}
          icon={AlertCircle}
        />
      </div>

      {/* Status Cards with Icons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 flex items-center gap-1">
                <Clock className="h-4 w-4 text-blue-500" />
                In Progress
              </p>
              <p className="text-2xl font-bold text-gray-900 mt-1">
                {dashboardStats?.inProgress || 0}
              </p>
            </div>
            <div className="p-3 bg-blue-50 rounded-lg">
              <Clock className="h-6 w-6 text-blue-500" />
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-2">
            Candidates actively processing
          </p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 flex items-center gap-1">
                <CheckCircle2 className="h-4 w-4 text-green-500" />
                Completed
              </p>
              <p className="text-2xl font-bold text-gray-900 mt-1">
                {(dashboardStats?.completed ?? 0).toString()}
              </p>
            </div>
            <div className="p-3 bg-green-50 rounded-lg">
              <CheckCircle2 className="h-6 w-6 text-green-500" />
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-2">
            Successfully hired employees
          </p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 flex items-center gap-1">
                <Hourglass className="h-4 w-4 text-amber-500" />
                Pending
              </p>
              <p className="text-2xl font-bold text-gray-900 mt-1">
                {dashboardStats?.pending || 0}
              </p>
            </div>
            <div className="p-3 bg-amber-50 rounded-lg">
              <Hourglass className="h-6 w-6 text-amber-500" />
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-2">Awaiting action</p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 flex items-center gap-1">
                <XCircle className="h-4 w-4 text-red-500" />
                Rejected
              </p>
              <p className="text-2xl font-bold text-gray-900 mt-1">
                {dashboardStats?.rejected || 0}
              </p>
            </div>
            <div className="p-3 bg-red-50 rounded-lg">
              <XCircle className="h-6 w-6 text-red-500" />
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-2">Applications rejected</p>
        </div>
      </div>
      </>
      )}

      {/* Candidate type breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 flex items-center gap-1">
                <UserPlus className="h-4 w-4 text-green-600" />
                Local Candidates
              </p>
              <p className="text-2xl font-bold text-gray-900">
                {dashboardStats?.localCandidates || 0}
              </p>
            </div>
            <div className="p-3 bg-green-50 rounded-lg">
              <UserPlus className="h-6 w-6 text-green-600" />
            </div>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-green-600 h-2 rounded-full"
              style={{
                width: dashboardStats?.totalCandidates
                  ? `${((dashboardStats?.localCandidates || 0) / dashboardStats.totalCandidates) * 100}%`
                  : "0%",
              }}
            />
          </div>
          <p className="text-xs text-gray-500 mt-2">
            {dashboardStats?.totalCandidates
              ? `${(((dashboardStats?.localCandidates || 0) / dashboardStats.totalCandidates) * 100).toFixed(1)}% of total candidates`
              : "0% of total candidates"}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 flex items-center gap-1">
                <UserCog className="h-4 w-4 text-indigo-600" />
                Expat Candidates
              </p>
              <p className="text-2xl font-bold text-gray-900">
                {dashboardStats?.expatCandidates || 0}
              </p>
            </div>
            <div className="p-3 bg-indigo-50 rounded-lg">
              <UserCog className="h-6 w-6 text-indigo-600" />
            </div>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-indigo-600 h-2 rounded-full"
              style={{
                width: dashboardStats?.totalCandidates
                  ? `${((dashboardStats?.expatCandidates || 0) / dashboardStats.totalCandidates) * 100}%`
                  : "0%",
              }}
            />
          </div>
          <p className="text-xs text-gray-500 mt-2">
            {dashboardStats?.totalCandidates
              ? `${(((dashboardStats?.expatCandidates || 0) / dashboardStats.totalCandidates) * 100).toFixed(1)}% of total candidates`
              : "0% of total candidates"}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-gray-200 bg-white shadow-sm p-5">
          <h2 className="text-sm font-semibold text-gray-900 mb-4">
            Pipeline Status Distribution
          </h2>
          <div className="flex items-center gap-6">
            <div
              className="h-44 w-44 rounded-full border border-gray-200 relative shrink-0"
              style={{ background: statusChart.conic }}
            >
              <div className="absolute inset-6 rounded-full bg-white border border-gray-100 flex items-center justify-center">
                <div className="text-center">
                  <p className="text-xs text-gray-500">Total</p>
                  <p className="text-xl font-bold text-gray-900">
                    {dashboardStats?.totalCandidates ?? 0}
                  </p>
                </div>
              </div>
            </div>
            <div className="space-y-2 w-full">
              {statusChart.items.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between text-sm"
                >
                  <div className="flex items-center gap-2 text-gray-700">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.label}
                  </div>
                  <span className="font-semibold text-gray-900">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* <div className="rounded-2xl border border-gray-200 bg-white shadow-sm p-5">
          <h2 className="text-sm font-semibold text-gray-900 mb-4">
            Workflow Step Distribution
          </h2>
          <div className="space-y-3">
            {stepChart.values.map((step) => (
              <div key={step.label}>
                <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
                  <span>{step.label}</span>
                  <span>{step.value}</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-gray-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-linear-to-r from-indigo-500 to-purple-500"
                    style={{ width: `${(step.value / stepChart.max) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div> */}
      </div>
    </div>
  );
}
