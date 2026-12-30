"use client";

import {
  BarChart3,
  Building,
  ClipboardList,
  LayoutDashboard,
  UserCheck,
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
import { HrStatCard } from "../HrStatCard";
import { useAuthStore } from "@/store/auth/auth.store";
import { useEffect } from "react";
import { useHrbpHeadStore } from "@/store/hrbp-head/hrbpHeadStore";
import Link from "next/link";
import { HrisEmployeeApprovalsSection } from "../HrisEmployeeApprovalsSection";

/**
 * HRBP Head / Senior Manager HR view – strategic overview, division summary, HRBP metrics.
 * Reusable; rendered by HrDashboardPage when role is HRBP_HEAD or SENIOR_MANAGER_HR.
 */
export function HrHeadDashboardView() {
  const auth = useAuthStore((s) => s.auth);
  const { dashboardStats, loading, fetchDashboardStats } = useHrbpHeadStore();

  useEffect(() => {
    void fetchDashboardStats();
  }, [fetchDashboardStats]);

  const conversionRate = dashboardStats?.conversionRate
    ? `${dashboardStats.conversionRate}%`
    : "0%";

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
            HRBP Head Dashboard
          </span>
          <h1 className="text-2xl font-bold text-gray-900">
            Strategic HR Overview
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            Welcome, {auth?.user?.name || "HRBP Head"}. Division-level analytics
            and HRBP performance.
          </p>
        </div>
      </div>

      {/* Main Stats Cards with Links */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Link href="/hrbp-head/candidates" className="block transition-transform hover:scale-105">
          <HrStatCard
            title="Total Candidates"
            description="All candidates in onboarding pipeline"
            value={dashboardStats?.totalCandidates?.toString() || "0"}
            icon={Users}
            highlight
          />
        </Link>
        
        <Link href="/hrbp-head/employees" className="block transition-transform hover:scale-105">
          <HrStatCard
            title="Total Employees"
            description="Employees in your division scope"
            value={dashboardStats?.totalEmployees?.toString() || "0"}
            icon={UserCog}
          />
        </Link>
        
        <HrStatCard
          title="Conversion Rate"
          description="Candidates converted to employees"
          value={conversionRate}
          icon={TrendingUp}
        />
        
        <HrStatCard
          title="Division ER Tasks"
          description="Candidates awaiting division ER action"
          value={dashboardStats?.divisionErTasks?.toString() || "0"}
          icon={AlertCircle}
        />
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5">
        <HrisEmployeeApprovalsSection />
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
              <p className="text-2xl font-bold text-gray-900 mt-1">{dashboardStats?.inProgress || 0}</p>
            </div>
            <div className="p-3 bg-blue-50 rounded-lg">
              <Clock className="h-6 w-6 text-blue-500" />
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-2">Candidates actively processing</p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 flex items-center gap-1">
                <CheckCircle2 className="h-4 w-4 text-green-500" />
                Completed
              </p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{dashboardStats?.completed || 0}</p>
            </div>
            <div className="p-3 bg-green-50 rounded-lg">
              <CheckCircle2 className="h-6 w-6 text-green-500" />
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-2">Onboarding completed</p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 flex items-center gap-1">
                <Hourglass className="h-4 w-4 text-amber-500" />
                Pending
              </p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{dashboardStats?.pending || 0}</p>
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
              <p className="text-2xl font-bold text-gray-900 mt-1">{dashboardStats?.rejected || 0}</p>
            </div>
            <div className="p-3 bg-red-50 rounded-lg">
              <XCircle className="h-6 w-6 text-red-500" />
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-2">Applications rejected</p>
        </div>
      </div>

      {/* Candidate type breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 flex items-center gap-1">
                <UserPlus className="h-4 w-4 text-green-600" />
                Local Candidates
              </p>
              <p className="text-2xl font-bold text-gray-900">{dashboardStats?.localCandidates || 0}</p>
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
                  : '0%' 
              }}
            />
          </div>
          <p className="text-xs text-gray-500 mt-2">
            {dashboardStats?.totalCandidates 
              ? `${((dashboardStats?.localCandidates || 0) / dashboardStats.totalCandidates * 100).toFixed(1)}% of total candidates`
              : '0% of total candidates'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 flex items-center gap-1">
                <UserCog className="h-4 w-4 text-indigo-600" />
                Expat Candidates
              </p>
              <p className="text-2xl font-bold text-gray-900">{dashboardStats?.expatCandidates || 0}</p>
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
                  : '0%' 
              }}
            />
          </div>
          <p className="text-xs text-gray-500 mt-2">
            {dashboardStats?.totalCandidates 
              ? `${((dashboardStats?.expatCandidates || 0) / dashboardStats.totalCandidates * 100).toFixed(1)}% of total candidates`
              : '0% of total candidates'}
          </p>
        </div>
      </div>

      {/* <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-200 flex items-center gap-2">
            <div className="p-2 rounded-lg bg-gray-100 text-gray-800">
              <Building className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">
                Division Summary
              </h2>
              <p className="text-xs text-gray-600">
                API: GET /hrbp-head/divisions/summary
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr className="text-left">
                  <th className="px-5 py-3 font-medium">Division</th>
                  <th className="px-5 py-3 font-medium">Headcount</th>
                  <th className="px-5 py-3 font-medium">Open Roles</th>
                  <th className="px-5 py-3 font-medium">Attrition</th>
                </tr>
              </thead>
              <tbody>
                {DUMMY_DIVISION_SUMMARY.map((row) => (
                  <tr key={row.division} className="border-t hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-3 font-medium text-gray-900">
                      {row.division}
                    </td>
                    <td className="px-5 py-3 text-gray-700">{row.headcount}</td>
                    <td className="px-5 py-3 text-gray-700">{row.openRoles}</td>
                    <td className="px-5 py-3 text-gray-700">{row.attrition}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-gray-900">
              HRBP Performance
            </h2>
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-700">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="text-xs text-gray-600">
            API: GET /hrbp-head/hrbps/metrics
          </p>
          <ul className="space-y-3 text-sm">
            {DUMMY_HRBP_PERFORMANCE.map((h) => (
              <li
                key={h.name}
                className="border border-gray-200 rounded-xl px-4 py-3 flex flex-col gap-1 hover:border-indigo-200 transition-colors"
              >
                <p className="font-medium text-gray-900">{h.name}</p>
                <div className="flex flex-wrap gap-3 text-xs text-gray-700">
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3 text-blue-500" />
                    Active: {h.activeCases}
                  </span>
                  <span className="flex items-center gap-1">
                    <AlertCircle className="h-3 w-3 text-red-500" />
                    Overdue: {h.overdue}
                  </span>
                  <span className="flex items-center gap-1">
                    <TrendingUp className="h-3 w-3 text-green-500" />
                    Engagement: {h.satisfaction}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div> */}

      <div className="rounded-2xl border border-gray-200 bg-white shadow-sm p-5">
        <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-amber-500" />
          Action items
        </h2>
        <p className="text-xs text-gray-600 mt-1">
          Live workload indicators from your candidate pipeline.
        </p>
        <ul className="mt-3 space-y-2 text-sm text-gray-800">
          <li className="flex items-start gap-2">
            <span className="text-purple-600 font-medium mt-0.5">•</span>
            <span>{dashboardStats?.inProgress || 0} candidate(s) in progress across divisions</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-purple-600 font-medium mt-0.5">•</span>
            <span>{dashboardStats?.pending || 0} candidate(s) pending action</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-purple-600 font-medium mt-0.5">•</span>
            <span>{dashboardStats?.divisionHeadTasks || 0} candidate(s) with division head tasks</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-purple-600 font-medium mt-0.5">•</span>
            <span>{dashboardStats?.hrbpTasks || 0} candidate(s) assigned to HRBP workflow steps</span>
          </li>
        </ul>
      </div>
    </div>
  );
}