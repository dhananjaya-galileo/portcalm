"use client";

import { BarChart3, Users, UserPlus } from "lucide-react";
import { Role } from "@/constants/roles";
import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { HrPageShell } from "@/components/modules/hrbp/HrPageShell";

export default function HrAnalyticsPage() {
  return (
    <HrGuard allowedRoles={[Role.HRBP_HEAD, Role.SENIOR_MANAGER_HR]}>
      <HrPageShell
        title="HR Analytics"
        description="Division-level analytics – HRBP Head / Senior Manager HR only. Wire APIs to replace dummy data."
        roleBadge
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-xs font-semibold text-gray-600 uppercase">
                Headcount by division (dummy)
              </p>
              <div className="p-2 rounded-lg bg-indigo-50 text-indigo-700">
                <Users className="h-4 w-4" />
              </div>
            </div>
            <p className="text-[11px] text-gray-600 mb-2">
              Example endpoint: <code>/hrbp-head/analytics/headcount</code>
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
                Onboarding funnel (dummy)
              </p>
              <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
                <UserPlus className="h-4 w-4" />
              </div>
            </div>
            <p className="text-[11px] text-gray-600 mb-2">
              Example endpoint:{" "}
              <code>/hrbp-head/analytics/onboarding-funnel</code>
            </p>
            <ul className="text-sm text-gray-800 space-y-1">
              <li>• Applied → 100%</li>
              <li>• Interviewed → 60%</li>
              <li>• Offered → 30%</li>
              <li>• Joined → 20%</li>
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
              Example endpoint: <code>/hrbp-head/analytics/attrition</code>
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
