"use client";

import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { Role } from "@/constants/roles";
import { HrPageShell } from "@/components/modules/hrbp/HrPageShell";
import { GraduationCap } from "lucide-react";
import Link from "next/link";

export default function HrManagerProbationPage() {
  return (
    <HrGuard allowedRoles={[Role.HR_MANAGER]}>
      <HrPageShell
        title="Probation Tracking"
        description="Overview of probation-related workflows from HRIS. View pending confirmations and related items."
        roleBadge
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <p className="text-sm text-gray-600">
              Probation and confirmation data is managed through the HRIS module.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/division-head/confirmations"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-violet-50 text-violet-700 hover:bg-violet-100 text-sm font-medium"
              >
                <GraduationCap className="h-4 w-4" />
                Pending Confirmations
              </Link>
              <Link
                href="/hr-manager/dashboard"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-200 hover:bg-gray-50 text-sm font-medium"
              >
                Back to Dashboard
              </Link>
            </div>
          </div>
        </div>
      </HrPageShell>
    </HrGuard>
  );
}
