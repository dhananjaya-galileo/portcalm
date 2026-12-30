"use client";

import { useCallback, useEffect, useState } from "react";
import { Ban, CheckCircle2, Loader2, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RejectReasonDialog } from "@/components/modules/shared/RejectReasonDialog";
import type { OfficialLetterRequest } from "@/api/employee/officialLetter";
import { decideLetterCancelWithdraw, getLetterCancelWithdrawals } from "@/api/division-head/officialLetter";

const fmt = (v?: string | null) =>
  v
    ? `${new Date(v).toLocaleDateString(undefined, { dateStyle: "medium" })} ${new Date(v).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`
    : "";

/**
 * Division Head: official letter cancel / withdraw requests raised in their division.
 * Pending ones can be approved or rejected; decided (cancelled) ones are listed for history.
 */
export function LetterCancelApprovals({ onChanged }: { onChanged: () => void }) {
  const [rows, setRows] = useState<OfficialLetterRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectRow, setRejectRow] = useState<OfficialLetterRequest | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getLetterCancelWithdrawals();
      setRows(res?.data ?? []);
    } catch {
      toast.error("Failed to load cancel / withdraw requests");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (row: OfficialLetterRequest, action: "approve" | "reject", comment?: string) => {
    setBusyId(row.id);
    try {
      await decideLetterCancelWithdraw(row.id, action, comment);
      toast.success(action === "approve" ? "Cancellation approved" : "Cancellation rejected, the request continues");
      setRejectRow(null);
      await load();
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusyId(null);
    }
  };

  const pending = rows.filter((r) => r.cancelWithdrawStatus === "PENDING_APPROVAL");
  const decided = rows.filter((r) => r.status === "CANCELLED");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Ban className="h-5 w-5" />
          Cancel / Withdraw Requests
          {pending.length > 0 && (
            <span className="ml-1 rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-700">
              {pending.length} pending
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center gap-2 py-6">
            <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
            <span className="text-sm text-slate-500">Loading…</span>
          </div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-slate-500">No cancel or withdraw requests.</p>
        ) : (
          <div className="space-y-3">
            {[...pending, ...decided].map((r) => {
              const isPending = r.cancelWithdrawStatus === "PENDING_APPROVAL";
              return (
                <div key={r.id} className="rounded-lg border border-slate-200 bg-white p-4 flex items-start justify-between gap-4 flex-wrap">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900">
                      {r.letterType.name} <span className="text-slate-400">for</span> {r.employee?.fullName ?? "—"}
                    </p>
                    <p className="text-sm text-slate-600 mt-1">
                      {r.cancelWithdrawType === "WITHDRAW" ? "Withdraw" : "Cancel"}: {r.cancelWithdrawReason}
                    </p>
                    <p className="text-xs text-slate-600 mt-1">
                      Requested {fmt(r.cancelWithdrawRequestedAt)}
                      {r.cancelWithdrawRequestedByName ? ` by ${r.cancelWithdrawRequestedByName}` : ""}
                      {!isPending && r.cancelWithdrawDecisionAt
                        ? ` · Cancelled ${fmt(r.cancelWithdrawDecisionAt)}${r.cancelWithdrawDecisionByName ? ` by ${r.cancelWithdrawDecisionByName}` : ""}`
                        : ""}
                    </p>
                  </div>
                  {isPending ? (
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === r.id}
                        onClick={() => setRejectRow(r)}
                        className="border-rose-200 text-rose-700 hover:bg-rose-50"
                      >
                        <XCircle className="h-4 w-4 mr-1" />
                        Reject
                      </Button>
                      <Button
                        size="sm"
                        disabled={busyId === r.id}
                        onClick={() => decide(r, "approve")}
                        className="bg-blue-700 hover:bg-blue-800 text-white"
                      >
                        {busyId === r.id ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <CheckCircle2 className="h-4 w-4 mr-1" />}
                        Approve
                      </Button>
                    </div>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">Cancelled</span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      <RejectReasonDialog
        open={!!rejectRow}
        onOpenChange={(open) => { if (!open) setRejectRow(null); }}
        submitting={!!busyId}
        title="Reject Cancellation"
        subjectLabel="The request stays active and HR Ops can continue. The person who asked is told your comment."
        reasonLabel="Comment"
        submitLabel="Reject cancellation"
        onSubmit={(comment) => rejectRow && decide(rejectRow, "reject", comment)}
      />
    </Card>
  );
}
