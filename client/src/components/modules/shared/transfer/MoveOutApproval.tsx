"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Calendar, CheckCircle2, ClipboardList, Loader2, LogOut, User, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { approveMoveOut, getMoveOutById, rejectMoveOut, TransferRequest } from "@/api/transfer";

const CHECKLIST_LABELS: { key: keyof NonNullable<TransferRequest["moveOut"]>; label: string }[] = [
  { key: "isSalaryAllowancesVerified", label: "Salary and allowances verified" },
  { key: "isReimbursementsCleared", label: "Pending reimbursements cleared" },
  { key: "isAssetsReturned", label: "Company assets returned" },
  { key: "isDisciplinaryCasesReviewed", label: "Disciplinary cases reviewed" },
  { key: "isOutstandingTasksCompleted", label: "Outstanding tasks completed" },
];

const STATUS_BADGE: Record<string, string> = {
  PENDING_OLD_DIVISION_HEAD_APPROVAL: "bg-amber-100 text-amber-700 border-amber-200",
  APPROVED: "bg-emerald-100 text-emerald-700 border-emerald-200",
  REJECTED: "bg-rose-100 text-rose-700 border-rose-200",
};

interface MoveOutApprovalProps {
  transferId: string;
  backHref: string;
}

export function MoveOutApproval({ transferId, backHref }: MoveOutApprovalProps) {
  const router = useRouter();
  const [transfer, setTransfer] = useState<TransferRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [comment, setComment] = useState("");
  const [acting, setActing] = useState(false);

  useEffect(() => {
    const fetch = async () => {
      try {
        const res = await getMoveOutById(transferId);
        if (res?.success) setTransfer(res.data);
      } catch {
        toast.error("Failed to load transfer details");
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [transferId]);

  const handleApprove = async () => {
    setActing(true);
    try {
      const res = await approveMoveOut(transferId, comment || undefined);
      if (res?.success) {
        toast.success("Move-Out approved");
        router.push(backHref);
      }
    } catch {
      toast.error("Failed to approve Move-Out");
    } finally {
      setActing(false);
    }
  };

  const handleReject = async () => {
    if (!comment) {
      toast.error("Comment is required to reject");
      return;
    }
    setActing(true);
    try {
      const res = await rejectMoveOut(transferId, comment);
      if (res?.success) {
        toast.success("Move-Out checklist sent back for correction");
        router.push(backHref);
      }
    } catch {
      toast.error("Failed to reject Move-Out");
    } finally {
      setActing(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-gray-400 animate-spin" />
      </div>
    );
  }
  if (!transfer || !transfer.moveOut) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-rose-500 font-medium">Move-Out checklist not found</p>
      </div>
    );
  }

  const moveOut = transfer.moveOut;
  const isPending = moveOut.status === "PENDING_OLD_DIVISION_HEAD_APPROVAL";

  const checklistEntries = [
    ...CHECKLIST_LABELS,
    ...(moveOut.isPipApplicable ? [{ key: "isPipCompleted" as const, label: "PIP completed" }] : []),
  ];
  const completedCount = checklistEntries.filter((item) => moveOut[item.key]).length;

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-2xl mx-auto space-y-6 pb-8">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
            className="hover:bg-white rounded-full bg-white shadow-sm h-10 w-10 text-gray-500 hover:text-gray-900 cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="h-11 w-11 rounded-full bg-linear-to-br from-amber-100 to-amber-50 flex items-center justify-center shrink-0">
            <LogOut className="h-5 w-5 text-amber-600" />
          </div>
          <div className="flex-1">
            <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Move-Out Approval</h1>
            <p className="text-sm text-gray-500 mt-0.5">Review the exit checklist before signing off</p>
          </div>
          <Badge className={`px-3 py-1 rounded-full border font-medium ${STATUS_BADGE[moveOut.status] ?? "bg-gray-100 text-gray-700 border-gray-200"}`}>
            {moveOut.status.replace(/_/g, " ")}
          </Badge>
        </div>

        {/* Employee card */}
        <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 flex items-center gap-4">
          <div className="h-12 w-12 rounded-full bg-indigo-50 flex items-center justify-center shrink-0">
            <User className="h-6 w-6 text-indigo-600" />
          </div>
          <div>
            <p className="font-semibold text-gray-900">{transfer.employee.fullName}</p>
            <p className="text-sm text-gray-500">Emp No: {transfer.employee.employeeNo ?? "—"}</p>
          </div>
        </div>

        {/* Checklist */}
        <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-gray-900 flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-indigo-500" />
              Checklist
            </h2>
            <Badge
              className={`rounded-full border font-medium ${
                completedCount === checklistEntries.length
                  ? "bg-emerald-100 text-emerald-700 border-emerald-200"
                  : "bg-amber-100 text-amber-700 border-amber-200"
              }`}
            >
              {completedCount}/{checklistEntries.length} completed
            </Badge>
          </div>

          {moveOut.lastWorkingDate && (
            <div className="flex items-center gap-2 text-sm bg-gray-50 border border-gray-100 rounded-xl px-3 py-2 text-gray-700">
              <Calendar className="h-4 w-4 text-gray-400 shrink-0" />
              Last Working Date:{" "}
              <span className="font-semibold text-gray-900">
                {new Date(moveOut.lastWorkingDate).toLocaleDateString("en-GB")}
              </span>
            </div>
          )}

          <div className="space-y-1">
            {CHECKLIST_LABELS.map((item) => (
              <div key={item.key} className="flex items-center gap-3 text-sm py-1.5">
                {moveOut[item.key] ? (
                  <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="h-4.5 w-4.5 text-gray-300 shrink-0" />
                )}
                <span className={moveOut[item.key] ? "text-gray-800" : "text-gray-400"}>{item.label}</span>
              </div>
            ))}
            {moveOut.isPipApplicable && (
              <div className="flex items-center gap-3 text-sm py-1.5 pt-2 border-t border-gray-100 mt-1">
                {moveOut.isPipCompleted ? (
                  <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="h-4.5 w-4.5 text-gray-300 shrink-0" />
                )}
                <span className={moveOut.isPipCompleted ? "text-gray-800" : "text-gray-400"}>PIP completed</span>
              </div>
            )}
          </div>

          {moveOut.remarks && (
            <div className="pt-2 border-t border-gray-100">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Remarks</p>
              <p className="text-sm text-gray-700 bg-gray-50 rounded-xl p-3 italic">&quot;{moveOut.remarks}&quot;</p>
            </div>
          )}
        </div>

        {/* Approval action */}
        {isPending ? (
          <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
                Comment
              </label>
              <Textarea
                placeholder="Comment (required to reject, optional to approve)"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className="min-h-[100px] rounded-xl shadow-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Button
                onClick={handleApprove}
                disabled={acting}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-sm cursor-pointer"
              >
                {acting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Approve"}
              </Button>
              <Button
                onClick={handleReject}
                disabled={acting}
                variant="outline"
                className="w-full border-rose-200 text-rose-600 hover:bg-rose-50 rounded-xl shadow-sm cursor-pointer"
              >
                {acting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Reject"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="bg-gray-50 border border-gray-100 rounded-2xl p-4 text-center">
            <p className="text-gray-500 text-sm font-medium">Status: {moveOut.status.replace(/_/g, " ")}</p>
          </div>
        )}
      </div>
    </div>
  );
}
