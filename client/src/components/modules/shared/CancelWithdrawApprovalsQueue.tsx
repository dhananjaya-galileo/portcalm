"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  RotateCcw,
  User,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  getCancelWithdrawApprovals,
  actOnCancelWithdrawApproval,
  type CancelWithdrawApprovalRequest,
} from "@/api/cancel-withdraw";
import type { PaginationMeta } from "@/api/division-er";

const PAGE_SIZE = 10;

function fmtDate(val: string | null | undefined) {
  if (!val) return "—";
  return new Date(val).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function TypeBadge({ type, isReopen }: { type: "CANCEL" | "WITHDRAW"; isReopen?: boolean }) {
  if (isReopen) {
    return (
      <Badge className="text-xs bg-emerald-100 text-emerald-800 border-emerald-300">Reopen</Badge>
    );
  }
  return type === "WITHDRAW" ? (
    <Badge className="text-xs bg-orange-100 text-orange-700 border-orange-200">Withdraw</Badge>
  ) : (
    <Badge className="text-xs bg-red-100 text-red-700 border-red-200">Cancel</Badge>
  );
}

function ActionDialog({
  request,
  action,
  endpoint,
  onClose,
  onDone,
}: {
  request: CancelWithdrawApprovalRequest;
  action: "APPROVE" | "REJECT";
  endpoint: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const isReject = action === "REJECT";
  const isReopen = request.reason.startsWith("[REOPEN]") || request.form.status === "CANCELLED";
  const actionLabel = isReopen
    ? "reopen"
    : request.type === "WITHDRAW"
    ? "withdrawal"
    : "cancellation";
  const displayReason = request.reason.startsWith("[REOPEN]")
    ? request.reason.replace(/^\[REOPEN\]\s*/, "")
    : request.reason;

  const handleSubmit = async () => {
    if (isReject && !comment.trim()) {
      toast.error("Please provide a reason for rejection");
      return;
    }
    setSubmitting(true);
    try {
      const res = await actOnCancelWithdrawApproval(endpoint, request.id, action, comment.trim() || undefined);
      toast.success(res.message || (isReject ? "Request rejected" : "Request approved"));
      onDone();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md bg-white">
        <DialogHeader>
          <DialogTitle className={isReject ? "text-red-600" : "text-emerald-600"}>
            {isReject
              ? "Reject"
              : isReopen && endpoint.includes("division")
              ? "Approve & Forward"
              : "Approve"} {actionLabel} request
          </DialogTitle>
        </DialogHeader>

        <div className="py-2 space-y-3">
          <p className="text-sm text-gray-600">
            {isReject
              ? isReopen
                ? `Rejecting will keep ${request.form.candidateName}'s application withdrawn — it will not be reopened.`
                : `Rejecting will keep ${request.form.candidateName}'s onboarding active — the ${actionLabel} will not go through.`
              : isReopen
              ? endpoint.includes("division")
                ? `Approving will confirm the reopen request from Division ER and forward it to the ${(request.form as any)?.candidateType === "EXPAT" ? "Visa Team Head" : (request.form as any)?.candidateType === "LOCAL" ? "Onboarding Team Head" : "Visa Team Head / Onboarding Team Head"} for final approval.`
                : `Approving will reopen ${request.form.candidateName}'s application, reactivate their account, and resume onboarding at the previous step.`
              : `Approving will ${request.type === "WITHDRAW" ? "withdraw" : "cancel"} ${request.form.candidateName}'s onboarding and deactivate their account.`}
          </p>
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm space-y-1">
            <p className="text-xs text-gray-500 mb-1">Reason given by requester</p>
            <p className="text-gray-800">{displayReason}</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="comment" className="text-sm">
              Comment {isReject && <span className="text-red-500">*</span>}
            </Label>
            <Textarea
              id="comment"
              placeholder={isReject ? "Reason for rejection (required)" : "Optional comment"}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting}
            className={
              isReject
                ? "bg-red-600 hover:bg-red-700 text-white"
                : "bg-emerald-600 hover:bg-emerald-700 text-white"
            }
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
            ) : isReject ? (
              <XCircle className="w-4 h-4 mr-1.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 mr-1.5" />
            )}
            {isReject
              ? "Reject"
              : isReopen && endpoint.includes("division-head")
              ? "Approve & Forward"
              : "Approve"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RequestCard({
  request,
  onAct,
}: {
  request: CancelWithdrawApprovalRequest;
  onAct: (action: "APPROVE" | "REJECT") => void;
}) {
  const isReopen = request.reason.startsWith("[REOPEN]") || request.form.status === "CANCELLED";
  const displayReason = request.reason.startsWith("[REOPEN]")
    ? request.reason.replace(/^\[REOPEN\]\s*/, "")
    : request.reason;

  return (
    <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-9 h-9 rounded-full bg-red-100 flex items-center justify-center shrink-0">
            <User className="w-4 h-4 text-red-600" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-gray-900 text-sm leading-tight">
              {request.form.candidateName}
            </p>
            <p className="text-xs text-gray-500">
              Requested by {request.requestedByUser.name} ({request.requestedByUser.email})
            </p>
          </div>
          <TypeBadge type={request.type} isReopen={isReopen} />
          <span className="text-xs text-gray-400">{fmtDate(request.createdAt)}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0 ml-4">
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 border-red-200 text-red-600 hover:bg-red-50"
            onClick={() => onAct("REJECT")}
          >
            <XCircle className="w-3.5 h-3.5" />
            Reject
          </Button>
          <Button
            size="sm"
            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            onClick={() => onAct("APPROVE")}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Approve
          </Button>
        </div>
      </div>
      <div className="border-t border-gray-100 px-5 py-3 bg-gray-50/40">
        <p className="text-xs text-gray-500 mb-1">Reason</p>
        <p className="text-sm text-gray-800">{displayReason}</p>
      </div>
    </div>
  );
}

function PaginationBar({
  pagination,
  page,
  loading,
  onPageChange,
}: {
  pagination: PaginationMeta | null;
  page: number;
  loading: boolean;
  onPageChange: (p: number) => void;
}) {
  if (!pagination) return null;
  const start = (page - 1) * pagination.limit + 1;
  const end = Math.min(page * pagination.limit, pagination.totalCount);
  return (
    <div className="flex items-center justify-between pt-4 mt-2 border-t border-gray-100 text-sm text-gray-500">
      <span>
        Showing {pagination.totalCount === 0 ? 0 : start}–{end} of {pagination.totalCount} requests
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="gap-1"
          disabled={page === 1 || loading}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="w-4 h-4" />
          Previous
        </Button>
        <span className="text-sm text-gray-600 px-1">
          Page {page} of {pagination.totalPages}
        </span>
        <Button
          variant="outline"
          size="sm"
          className="gap-1"
          disabled={page === pagination.totalPages || loading}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}

interface CancelWithdrawApprovalsQueueProps {
  title?: string;
  description?: string;
  endpoint?: string;
  category?: "REOPEN" | "CANCEL_WITHDRAW";
}

export default function CancelWithdrawApprovalsQueue({
  title = "Cancel / Withdraw Approvals",
  description = "Review and decide pending candidate cancellation and withdrawal requests.",
  endpoint = "/onboarding/cancel-withdraw-approvals",
  category,
}: CancelWithdrawApprovalsQueueProps) {
  const [requests, setRequests] = useState<CancelWithdrawApprovalRequest[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [dialogState, setDialogState] = useState<{
    request: CancelWithdrawApprovalRequest;
    action: "APPROVE" | "REJECT";
  } | null>(null);

  const fetchRequests = useCallback(async (p: number) => {
    setLoading(true);
    try {
      const res = await getCancelWithdrawApprovals(endpoint, { page: p, limit: PAGE_SIZE, category });
      if (res.success) {
        setRequests(res.data ?? []);
        setPagination(res.pagination ?? null);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to load requests");
    } finally {
      setLoading(false);
    }
  }, [endpoint, category]);

  useEffect(() => {
    fetchRequests(page);
  }, [page, fetchRequests]);

  const handleActionDone = () => {
    setDialogState(null);
    fetchRequests(page);
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            {category === "REOPEN" ? (
              <RotateCcw className="w-6 h-6 text-emerald-600" />
            ) : (
              <Ban className="w-6 h-6 text-red-600" />
            )}
            {title}
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            {description}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          onClick={() => fetchRequests(page)}
          disabled={loading}
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-gray-400 gap-2">
          <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
          <span className="text-sm">Loading requests...</span>
        </div>
      ) : requests.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white border border-dashed border-gray-200 rounded-2xl text-center px-4">
          <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mb-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-500" />
          </div>
          <p className="font-semibold text-gray-800 text-base">No pending approvals</p>
          <p className="text-sm text-gray-400 mt-1 max-w-xs">
            {category === "REOPEN"
              ? "There are no reopen application requests awaiting your action."
              : "There are no cancellation or withdrawal requests awaiting your action."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((req) => (
            <RequestCard
              key={req.id}
              request={req}
              onAct={(action) => setDialogState({ request: req, action })}
            />
          ))}

          <PaginationBar
            pagination={pagination}
            page={page}
            loading={loading}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Action Dialog */}
      {dialogState && (
        <ActionDialog
          request={dialogState.request}
          action={dialogState.action}
          endpoint={endpoint}
          onClose={() => setDialogState(null)}
          onDone={handleActionDone}
        />
      )}
    </div>
  );
}
