"use client";

import { useEffect, useState } from "react";
import { Eye, ShieldCheck } from "lucide-react";
import { getHrbpScope, type HrbpScopeEntry } from "@/api/hrbp-reports";

/**
 * Explains the HRBP report scope: every division is visible, the caller's
 * assigned sub-divisions can be acted on, everything else is view only.
 */
export default function HrbpScopeBanner() {
  const [scope, setScope] = useState<HrbpScopeEntry[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    getHrbpScope()
      .then((data) => !cancelled && setScope(data))
      .catch(() => {
        // Informational only.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!scope) return null;
  const assigned = scope.filter((s) => s.isAssigned);

  return (
    <div className="mb-6 flex flex-col gap-2 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-sm text-blue-900 sm:flex-row sm:items-start sm:gap-4">
      <div className="flex items-center gap-2 font-medium">
        <Eye className="h-4 w-4 shrink-0" />
        All {scope.length} sub-divisions are visible (view only).
      </div>
      <div className="flex items-start gap-2">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          {assigned.length
            ? `Your sub-divisions: ${assigned.map((s) => `${s.divisionName} – ${s.subDivisionName}`).join(", ")}.`
            : "No sub-divisions are assigned to you yet."}
        </span>
      </div>
    </div>
  );
}
