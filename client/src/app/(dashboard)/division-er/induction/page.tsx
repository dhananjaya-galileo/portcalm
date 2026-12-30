"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import InductionWorkspace from "@/components/modules/induction/InductionWorkspace";

export default function DivisionErInductionPage() {
  return (
    <div className="min-h-screen bg-slate-50/80 p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex items-center gap-3">
          <Link
            href="/division-er"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <span className="text-xs font-medium text-slate-500">Back to Division ER</span>
        </div>

        <InductionWorkspace
          title="Induction Booking"
          subtitle="Book New Joiner & Annual Refresher induction slots for your sub-division."
        />
      </div>
    </div>
  );
}
