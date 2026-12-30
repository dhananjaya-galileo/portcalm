"use client";

import { BarChart3, Users, UserPlus } from "lucide-react";
import { Role } from "@/constants/roles";
import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { HrPageShell } from "@/components/modules/hrbp/HrPageShell";

export default function HrManagerAnalyticsPage() {
  return (
    <HrGuard allowedRoles={[Role.HR_MANAGER]}>
      <HrPageShell
        title="HR Analytics"
        description="Division-level analytics for HR Manager. Wire HRIS APIs to replace dummy data."
        roleBadge
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-xs font-semibold text-gray-600 uppercase">
                Headcount by division (dummy)
              </p>
              <div className="p-2 rounded-lg bg-violet-50 text-violet-700">
                <Users className="h-4 w-4" />
              </div>
            </div>
            <p className="text-[11px] text-gray-600 mb-2">
              Wire HRIS or employee API for headcount
            </p>
            <ul className="text-sm text-gray-800 space-y-1">
              <li>• IT &amp; Operations – 120</li>
              <li>• Customer Care – 260</li>
              <li>• Finance &amp; Legal – 80</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-xs font-semibold text-gray-600 uppercase">
                Probation &amp; PIP overview (dummy)
              </p>
              <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
                <UserPlus className="h-4 w-4" />
              </div>
            </div>
            <p className="text-[11px] text-gray-600 mb-2">
              Use HRIS division-head-approvals data
            </p>
            <ul className="text-sm text-gray-800 space-y-1">
              <li>• Pending reviews – 12</li>
              <li>• Pending PIPs – 3</li>
              <li>• Pending confirmations – 5</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-xs font-semibold text-gray-600 uppercase">
                Attrition trend (dummy)
              </p>
              <div className="p-2 rounded-lg bg-amber-50 text-amber-700">
                <BarChart3 className="h-4 w-4" />
              </div>
            </div>
            <p className="text-[11px] text-gray-600 mb-2">
              Wire analytics API for attrition
            </p>
            <ul className="text-sm text-gray-800 space-y-1">
              <li>• Q1 – 5.1%</li>
              <li>• Q2 – 5.8%</li>
              <li>• Q3 – 6.0%</li>
              <li>• Q4 – 5.9%</li>
            </ul>
          </div>
        </div>
      </HrPageShell>
    </HrGuard>
  );
}
