"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, Send, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import {
  getAllowanceRejections,
  resubmitOnboardingAllowanceReview,
  type AllowanceRejection,
} from "@/api/hr-ops/onboardingAllowanceReview";

/**
 * Division ER / Division Head: onboarding allowance reviews that HR Ops rejected.
 * After the allowances are corrected, "Resubmit" sends the review back to HR Ops.
 */
export function AllowanceRejectionsPage() {
  const [rows, setRows] = useState<AllowanceRejection[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAllowanceRejections();
      setRows(res?.success ? res.data : []);
    } catch {
      toast.error("Failed to load rejected allowance reviews");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resubmit = async (row: AllowanceRejection) => {
    setBusyId(row.candidateId);
    try {
      const res = await resubmitOnboardingAllowanceReview(row.candidateId);
      toast.success(res?.message || "Resubmitted to HR Ops");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to resubmit");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Rejected Allowance Reviews</h1>
          <p className="text-gray-600 mt-2 text-sm">
            HR Ops rejected these onboarding allowance reviews. Correct the allowances, then resubmit
            so HR Ops can confirm and generate the letter.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-1 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center min-h-[200px]">
          <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
        </div>
      ) : rows.length === 0 ? (
        <p className="text-sm text-slate-500">No rejected allowance reviews.</p>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => (
            <div key={row.id} className="rounded-lg border border-slate-200 bg-white p-4 flex items-start justify-between gap-4 flex-wrap">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-900">{row.candidateName}</p>
                <p className="mt-1 text-sm text-rose-600 flex items-start gap-1">
                  <XCircle className="h-4 w-4 mt-0.5 shrink-0" />
                  <span>{row.reason}</span>
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Rejected {new Date(row.rejectedAt).toLocaleDateString(undefined, { dateStyle: "medium" })} by{" "}
                  {row.rejectedByRole.replace(/_/g, " ")}
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => resubmit(row)}
                disabled={busyId === row.candidateId}
                className="bg-blue-700 hover:bg-blue-800 text-white"
              >
                {busyId === row.candidateId ? (
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                ) : (
                  <Send className="h-4 w-4 mr-1" />
                )}
                Resubmit to HR Ops
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
