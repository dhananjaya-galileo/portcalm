"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  XCircle,
  MessageSquare,
  ShieldCheck,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import { approvePettyCash, rejectPettyCash } from "@/api/petty-cash";

type ApprovalType = "hr" | "finance" | "visa";

function getApprovalType(role: string | undefined): ApprovalType | null {
  if (!role) return null;
  if (role === Role.SENIOR_MANAGER_HR || role === Role.GENERAL_HR_MANAGER) return "hr";
  if (role === Role.FINANCE_TEAM || role === Role.FINANCE_HEAD) return "finance";
  if (role === Role.VISA_TEAM || role === Role.VISA_TEAM_HEAD) return "visa";
  return null;
}

interface PettyCashActionsProps {
  pettyCashId?: string;
  onSuccess?: () => void;
  approvals?: {
    approvedBy?: string | null;
    rejectedBy?: string | null;
  }[];
}

export default function PettyCashActions({
  pettyCashId,
  onSuccess,
  approvals,
}: PettyCashActionsProps) {
  const router = useRouter();
  const role = useAuthStore((s) => s.auth?.user?.role);
  const userId = useAuthStore((s) => s.auth?.user?.id);
  const approvalType = getApprovalType(role);

  const [remarks, setRemarks] = useState("");
  const [remarksError, setRemarksError] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [status, setStatus] = useState<"idle" | "success" | "rejected" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasAlreadyActed =
    !!userId &&
    !!approvals?.some(
      (a) => a.approvedBy === userId || a.rejectedBy === userId,
    );

  const canAct = pettyCashId && approvalType && !hasAlreadyActed;

  const titleMap: Record<ApprovalType, string> = {
    hr: "HR Approval",
    finance: "Finance Approval",
    visa: "Visa Team Approval",
  };

  const handleApprove = async () => {
    if (!canAct) return;
    setIsApproving(true);
    setRemarksError(false);
    setErrorMsg(null);
    try {
      await approvePettyCash(pettyCashId!, approvalType, undefined, remarks.trim() || undefined);
      setStatus("success");
      onSuccess?.();
      setTimeout(() => {
        setStatus("idle");
        router.refresh();
      }, 2500);
    } catch (err) {
      setStatus("error");
      setErrorMsg(err instanceof Error ? err.message : "Approval failed. Please try again.");
    } finally {
      setIsApproving(false);
    }
  };

  const handleReject = async () => {
    if (!canAct) return;
    if (!remarks.trim()) {
      setRemarksError(true);
      return;
    }
    setRemarksError(false);
    setIsRejecting(true);
    setErrorMsg(null);
    try {
      await rejectPettyCash(pettyCashId!, approvalType, remarks.trim());
      setStatus("rejected");
      onSuccess?.();
      setTimeout(() => {
        setStatus("idle");
        router.refresh();
      }, 2500);
    } catch (err) {
      setStatus("error");
      setErrorMsg(err instanceof Error ? err.message : "Rejection failed. Please try again.");
    } finally {
      setIsRejecting(false);
    }
  };

  if (hasAlreadyActed) {
    return (
      <div className="flex items-center gap-3 p-4 rounded-2xl border border-emerald-200 bg-emerald-50">
        <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
        <div>
          <p className="text-sm font-semibold text-emerald-700">Already Acted</p>
          <p className="text-xs text-emerald-600 mt-0.5">You have already submitted your decision on this request.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-sm">

      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-4 bg-gray-50 border-b border-gray-100">
        <div className="w-9 h-9 rounded-xl bg-indigo-100 flex items-center justify-center shrink-0">
          <ShieldCheck className="h-5 w-5 text-indigo-600" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-gray-900">
            {approvalType ? titleMap[approvalType] : "Approval Required"}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">Review and submit your decision below</p>
        </div>
      </div>

      <div className="p-5 space-y-4">

        {/* Status banners */}
        {status === "success" && (
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
            <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-emerald-700">Approved successfully</p>
              <p className="text-xs text-emerald-600 mt-0.5">Refreshing page…</p>
            </div>
          </div>
        )}

        {status === "rejected" && (
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-red-50 border border-red-200">
            <XCircle className="h-5 w-5 text-red-500 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-red-700">Request rejected</p>
              <p className="text-xs text-red-600 mt-0.5">Refreshing page…</p>
            </div>
          </div>
        )}

        {status === "error" && (
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-red-50 border border-red-200">
            <AlertTriangle className="h-5 w-5 text-red-500 shrink-0" />
            <p className="text-sm text-red-700">{errorMsg}</p>
          </div>
        )}

        {/* Remarks */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">
            <MessageSquare className="h-3.5 w-3.5" />
            Remarks
            {remarksError && (
              <span className="ml-1 text-xs font-medium text-red-500 normal-case tracking-normal">
                — required when rejecting
              </span>
            )}
          </label>
          <textarea
            value={remarks}
            onChange={(e) => {
              setRemarks(e.target.value);
              if (e.target.value.trim()) setRemarksError(false);
            }}
            placeholder="Add comments or reason for your decision…"
            rows={4}
            className={`w-full px-3.5 py-3 text-sm border rounded-xl resize-none transition-colors
              placeholder:text-gray-300 text-gray-700
              focus:outline-none focus:ring-2 focus:ring-offset-0
              ${remarksError
                ? "border-red-400 bg-red-50 focus:ring-red-200"
                : "border-gray-200 bg-white focus:border-indigo-400 focus:ring-indigo-100"
              }`}
          />
          <div className="flex items-center justify-between mt-1.5">
            <span className={`text-xs ${remarksError ? "text-red-500 font-medium" : "text-gray-400"}`}>
              {remarksError ? "Remarks are required when rejecting a request." : `${remarks.length}/500`}
            </span>
            {remarks && (
              <button
                onClick={() => { setRemarks(""); setRemarksError(false); }}
                className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Quick responses */}
        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Quick responses</p>
          <div className="flex flex-wrap gap-1.5">
            {[
              "Approved as requested",
              "Requires additional documentation",
              "Amount verified and approved",
              "Please provide receipts",
              "Insufficient justification",
            ].map((text) => (
              <button
                key={text}
                onClick={() => { setRemarks(text); setRemarksError(false); }}
                className="px-2.5 py-1 text-xs bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200 transition-colors"
              >
                {text}
              </button>
            ))}
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex items-center justify-end gap-2.5 pt-1">
          {approvalType !== "visa" && (
            <button
              onClick={handleReject}
              disabled={!canAct || isRejecting || isApproving}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold
                cursor-pointer bg-white text-red-600 border border-red-300
                hover:bg-red-50 hover:border-red-400 active:scale-[0.98]
                transition-all duration-150
                disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
            >
              {isRejecting ? (
                <><Loader2 className="h-4 w-4 animate-spin" />Rejecting…</>
              ) : (
                <><XCircle className="h-4 w-4" />Reject</>
              )}
            </button>
          )}

          <button
            onClick={handleApprove}
            disabled={!canAct || isApproving || isRejecting}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold
              cursor-pointer bg-emerald-600 text-white
              hover:bg-emerald-700 active:scale-[0.98]
              transition-all duration-150
              disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
          >
            {isApproving ? (
              <><Loader2 className="h-4 w-4 animate-spin" />Approving…</>
            ) : (
              <><CheckCircle2 className="h-4 w-4" />Approve</>
            )}
          </button>
        </div>

        <p className="text-xs text-gray-400 text-center">
          This action will notify the requester and update the approval trail.
        </p>
      </div>
    </div>
  );
}
