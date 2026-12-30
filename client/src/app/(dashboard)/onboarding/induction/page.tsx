"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import InductionWorkspace from "@/components/modules/induction/InductionWorkspace";
import { Role } from "@/constants/roles";
import { useAuthStore } from "@/store/auth/auth.store";

export default function OnboardingInductionPage() {
  const role = useAuthStore((state) => state.auth?.user?.role);
  const backHref =
    role === Role.ONBOARDING_HEAD ? "/onboarding/hr-revenue" : "/onboarding/reviewer";

  return (
    <div className="min-h-screen bg-slate-50/80 p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex items-center gap-3">
          <Link
            href={backHref}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <span className="text-xs font-medium text-slate-500">Back to Onboarding</span>
        </div>

        <InductionWorkspace
          title="Induction Management"
          subtitle="Manage slots, flow settings, booking reviews, session rosters, and organization-wide induction reports."
        />
      </div>
    </div>
  );
}
