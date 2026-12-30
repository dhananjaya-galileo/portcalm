"use client";

import {
  BarChart3,
  Building,
  ClipboardList,
  LayoutDashboard,
  UserCheck,
  Users,
} from "lucide-react";
// import { HrStatCard } from "../HrStatCard";
import { useAuthStore } from "@/store/auth/auth.store";

const DUMMY_DIVISION_SUMMARY = [
  {
    division: "IT & Operations",
    headcount: 120,
    openRoles: 8,
    attrition: "5.2%",
  },
  {
    division: "Customer Care",
    headcount: 260,
    openRoles: 15,
    attrition: "7.8%",
  },
  {
    division: "Finance & Legal",
    headcount: 80,
    openRoles: 3,
    attrition: "3.1%",
  },
];

const DUMMY_HRBP_PERFORMANCE = [
  {
    name: "Alex (HRBP – IT)",
    activeCases: 18,
    overdue: 2,
    satisfaction: "92%",
  },
  {
    name: "Nisha (HRBP – Ops)",
    activeCases: 24,
    overdue: 4,
    satisfaction: "88%",
  },
  {
    name: "Ravi (HRBP – Care)",
    activeCases: 30,
    overdue: 1,
    satisfaction: "95%",
  },
];

const DUMMY_STRATEGIC_ITEMS = [
  "Finalize headcount plan for Q3 across all divisions.",
  "Review high‑risk attrition pockets in Customer Care.",
  "Align onboarding SLAs with division heads.",
];

/**
 * HRBP Head / Senior Manager HR view – strategic overview, division summary, HRBP metrics.
 * Reusable; rendered by HrDashboardPage when role is HRBP_HEAD or SENIOR_MANAGER_HR.
 */
export function HrHeadDashboardView() {
  const auth = useAuthStore((s) => s.auth);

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
            and HRBP performance. Wire APIs to replace dummy data.
          </p>
        </div>
      </div>

      {/* <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <HrStatCard
          title="Total Headcount"
          description="Across all mapped divisions (dummy)"
          value="460"
          icon={Users}
          highlight
        />
        <HrStatCard
          title="Open Roles"
          description="Positions in recruitment / onboarding (dummy)"
          value="26"
          icon={ClipboardList}
        />
        <HrStatCard
          title="Overall Attrition"
          description="Last 12 months (dummy)"
          value="5.9%"
          icon={BarChart3}
        />
      </div> */}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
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
                  <tr key={row.division} className="border-t">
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
                className="border border-gray-200 rounded-xl px-4 py-3 flex flex-col gap-1"
              >
                <p className="font-medium text-gray-900">{h.name}</p>
                <div className="flex flex-wrap gap-3 text-xs text-gray-700">
                  <span>Active: {h.activeCases}</span>
                  <span>Overdue: {h.overdue}</span>
                  <span>Engagement: {h.satisfaction}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white shadow-sm p-5">
        <h2 className="text-sm font-semibold text-gray-900">Strategic Items</h2>
        <p className="text-xs text-gray-600 mt-1">
          API: GET /hrbp-head/strategic-items
        </p>
        <ul className="mt-3 space-y-1 text-sm text-gray-800">
          {DUMMY_STRATEGIC_ITEMS.map((item) => (
            <li key={item}>• {item}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
