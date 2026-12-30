"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import InductionWorkspace from "@/components/modules/induction/InductionWorkspace";

export default function HrbpHeadInductionPage() {
  return (
    <div className="min-h-screen bg-slate-50/80 p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex items-center gap-3">
          <Link
            href="/hrbp-head/dashboard"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <span className="text-xs font-medium text-slate-500">Back to HRBP Head</span>
        </div>

        <InductionWorkspace
          title="HRBP Head Induction"
          subtitle="Monitor overdue inductions, manage bookings, and download portfolio reports."
        />
      </div>
    </div>
  );
}
