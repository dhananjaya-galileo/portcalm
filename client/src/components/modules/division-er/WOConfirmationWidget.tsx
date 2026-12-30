"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Loader2,
  PauseCircle,
  PlayCircle,
  User,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import {
  getPcecApprovals,
  approvePcecCoverLetter,
  rejectPcecCoverLetter,
  type PcecApprovalRecord,
} from "@/api/division-er";

function getRawMs(expiresAt: string) {
  return new Date(expiresAt).getTime() - Date.now();
}
function formatCountdown(ms: number) {
  if (ms <= 0) return "Expired";
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1_000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
function countdownColor(ms: number) {
  if (ms <= 0) return "text-red-600 font-semibold";
  if (ms < 30 * 60_000) return "text-red-500 font-semibold";
  if (ms < 60 * 60_000) return "text-amber-500 font-semibold";
  return "text-emerald-600 font-medium";
}

type Props = {
  showActions?: boolean;
};

export default function WOConfirmationWidget({ showActions = false }: Props) {
  const router = useRouter();
  const [records, setRecords] = useState<PcecApprovalRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [, setTick] = useState(0);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [heldTimers, setHeldTimers] = useState<Map<string, number>>(new Map());
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const getMsLeft = (record: PcecApprovalRecord) => {
    const frozen = heldTimers.get(record.candidateId);
    return frozen !== undefined ? frozen : getRawMs(record.expiresAt);
  };

  const handleHold = (
    candidateId: string,
    msLeft: number,
    e: React.MouseEvent,
  ) => {
    e.stopPropagation();
    setHeldTimers((prev) =>
      new Map(prev).set(candidateId, Math.max(0, msLeft)),
    );
  };

  const handleResume = (candidateId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setHeldTimers((prev) => {
      const next = new Map(prev);
      next.delete(candidateId);
      return next;
    });
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getPcecApprovals("PENDING", 1, 5);
      setRecords(res.data ?? []);
      setTotal(res.total ?? 0);
    } catch {
      // silently fail on dashboard widget
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    tickRef.current = setInterval(() => setTick((n) => n + 1), 1000);
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
    };
  }, []);

  const handleApprove = async (candidateId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setApprovingId(candidateId);
    try {
      await approvePcecCoverLetter(candidateId);
      toast.success("PCEC cover letter approved");
      await fetchData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to approve");
    } finally {
      setApprovingId(null);
    }
  };

  const handleReject = async (candidateId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setRejectingId(candidateId);
    try {
      await rejectPcecCoverLetter(candidateId);
      toast.success("PCEC cover letter rejected");
      await fetchData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to reject");
    } finally {
      setRejectingId(null);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 bg-amber-100 rounded-lg">
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-900">
              WO Confirmation for LE/EV Process
            </h3>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {total > 0 && (
            <span className="text-xs font-semibold bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">
              {total} pending
            </span>
          )}
          <button
            onClick={() => router.push("/division-er/pcec-approval")}
            className="text-xs text-blue-600 hover:underline font-medium"
          >
            View All
          </button>
        </div>
      </div>

      {/* Body */}
      {loading ? (
        <div className="flex items-center justify-center py-10 gap-2 text-gray-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span className="text-sm">Loading...</span>
        </div>
      ) : records.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 gap-2 text-gray-400">
          <CheckCircle2 className="w-8 h-8 text-emerald-400" />
          <p className="text-sm">No pending WO confirmations</p>
        </div>
      ) : (
        <div className="divide-y divide-gray-50">
          {records.map((record) => {
            const c = record.candidate;
            const msLeft = getMsLeft(record);
            const isHeld = heldTimers.has(record.candidateId);
            const isExpired = msLeft <= 0;
            const passportNumber =
              c.visaImmigration.find(
                (vi) =>
                  vi.relationWithCandidate === "SELF" ||
                  vi.relationWithCandidate === null,
              )?.passportNumber ?? "—";

            return (
              <div
                key={record.id}
                onClick={() => router.push("/division-er/pcec-approval")}
                className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50 cursor-pointer transition-colors"
              >
                {/* Avatar */}
                <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4 text-amber-600" />
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate leading-tight">
                    {c.fullName}
                  </p>
                  <p className="text-xs text-gray-500 truncate">
                    {c.designation?.title ?? c.positionAppliedFor ?? "—"}
                  </p>
                  <p className="text-xs text-gray-400 truncate">
                    <span className="font-medium text-gray-500">PP:</span>{" "}
                    {passportNumber}
                  </p>
                </div>

                {/* Countdown */}
                <div className="shrink-0 text-right">
                  <div
                    className={`flex items-center gap-1 text-xs tabular-nums ${isHeld ? "text-blue-600 font-semibold" : countdownColor(msLeft)}`}
                  >
                    <Clock className="w-3 h-3" />
                    {formatCountdown(msLeft)}
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      isHeld
                        ? "text-blue-500"
                        : isExpired
                          ? "text-red-500"
                          : "text-amber-500"
                    }`}
                  >
                    {isHeld ? "Held" : isExpired ? "Expired" : "Pending"}
                  </span>
                </div>

                {/* Actions */}
                {showActions && (
                  <div
                    className="flex items-center gap-1 ml-2 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {isHeld ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => handleResume(record.candidateId, e)}
                        className="h-7 px-2 text-xs gap-1 border-blue-200 text-blue-600 hover:bg-blue-50"
                      >
                        <PlayCircle className="w-3 h-3" />
                        Resume
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) =>
                          handleHold(record.candidateId, msLeft, e)
                        }
                        disabled={approvingId === c.id || rejectingId === c.id}
                        className="h-7 px-2 text-xs gap-1 border-blue-200 text-blue-600 hover:bg-blue-50"
                      >
                        <PauseCircle className="w-3 h-3" />
                        Hold
                      </Button>
                    )}
                    <Button
                      size="sm"
                      onClick={(e) => handleApprove(c.id, e)}
                      disabled={approvingId === c.id || rejectingId === c.id}
                      className="h-7 px-2 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      {approvingId === c.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3 h-3" />
                      )}
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={(e) => handleReject(c.id, e)}
                      disabled={approvingId === c.id || rejectingId === c.id}
                      className="h-7 px-2 text-xs gap-1 border-red-200 text-red-600 hover:bg-red-50"
                    >
                      {rejectingId === c.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <XCircle className="w-3 h-3" />
                      )}
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Footer */}
      {!loading && total > 5 && (
        <div className="px-5 py-3 border-t border-gray-100 bg-gray-50">
          <button
            onClick={() => router.push("/division-er/pcec-approval")}
            className="text-xs text-blue-600 hover:underline font-medium"
          >
            + {total - 5} more pending — View All
          </button>
        </div>
      )}
    </div>
  );
}
