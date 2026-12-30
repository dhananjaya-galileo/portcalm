"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, AlertTriangle, FileText, CheckCircle } from "lucide-react";
import { divisionHeadApproveBehavioralIssue } from "@/api/hris/behavioral-issue";
import toast from "react-hot-toast";
import { BehavioralIssueCancelWithdrawButton } from "@/components/modules/shared/BehavioralIssueCancelWithdrawButton";

interface ReviewModalProps {
  issue: any;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function ReviewModal({ issue, isOpen, onClose, onSuccess }: ReviewModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [comment, setComment] = useState("");

  if (!issue) return null;

  const handleAction = async (approved: boolean) => {
    if (!approved && !comment.trim()) {
      toast.error("Please provide a comment for rejection.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await divisionHeadApproveBehavioralIssue(issue.id, { approved, comment });
      if (res?.success) {
        toast.success(approved ? "Approved request." : "Rejected request.");
        onSuccess();
        onClose();
      } else {
        toast.error(res?.message || "Failed to process.");
      }
    } catch (e: any) {
      toast.error(e.message || "An error occurred.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-xl bg-white rounded-xl border-gray-100 shadow-2xl p-0 overflow-hidden">
        <DialogHeader className="p-4 bg-slate-50/50 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-slate-100 rounded-xl">
              <FileText className="h-5 w-5 text-slate-600" />
            </div>
            <div>
              <DialogTitle className="text-xl font-semibold text-slate-900">Review Behavioral Issue</DialogTitle>
              <DialogDescription className="text-xs text-slate-500 mt-0.5">
                Reviewing request for {issue.employee?.fullName}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="p-5 space-y-4 max-h-[55vh] overflow-y-auto custom-scrollbar">
          {/* Issue Summary - Stacked */}
          <div className="space-y-4 p-4 bg-slate-50/50 rounded-2xl border border-slate-100">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-500">Employee</p>
                <div>
                  <p className="text-sm font-medium text-slate-900">{issue.employee?.fullName}</p>
                  <p className="text-xs text-slate-500">{issue.employee?.employeeNo}</p>
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-500">Issue Type</p>
                <span className="inline-flex items-center px-2.5 py-1 bg-white border border-slate-200 rounded-md text-xs font-medium text-slate-700 shadow-sm">
                  {issue.issueType.replace(/_/g, " ")}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-200/60">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-500">Initiator</p>
                <div>
                  <p className="text-sm font-medium text-slate-900">{issue.initiator?.fullName}</p>
                  <p className="text-xs text-slate-500">{issue.initiatorRole}</p>
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-500">Incident Date</p>
                <p className="text-sm font-medium text-slate-900">{new Date(issue.incidentDate).toLocaleDateString()}</p>
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-500">Description</label>
            <div className="p-4 bg-slate-50/50 border border-slate-100 rounded-2xl text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
              {issue.description}
            </div>
          </div>

          {/* Cancel / Withdraw info */}
          {(issue.status === "CANCELLED" || issue.cancelWithdrawStatus === "PENDING_APPROVAL") && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-rose-600 flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5" />
                {issue.status === "CANCELLED"
                  ? `${issue.cancelWithdrawType === "WITHDRAW" ? "Withdrawn" : "Cancelled"}`
                  : `${issue.cancelWithdrawType === "WITHDRAW" ? "Withdrawal" : "Cancellation"} Requested`}
              </label>
              <div className="p-4 bg-rose-50/50 border border-rose-100 rounded-2xl text-sm text-slate-700 space-y-1">
                <p>
                  By <span className="font-semibold">{issue.cancelWithdrawRequestedBy?.name ?? "—"}</span>
                  {issue.cancelWithdrawRequestedBy?.role && (
                    <span className="text-slate-500"> ({issue.cancelWithdrawRequestedBy.role})</span>
                  )}
                </p>
                {issue.cancelWithdrawReason && <p className="text-slate-600 italic">"{issue.cancelWithdrawReason}"</p>}
                {issue.status === "CANCELLED" && issue.cancelWithdrawDecisionBy && (
                  <p className="text-slate-500 text-xs pt-1 border-t border-rose-100/80">
                    Approved by {issue.cancelWithdrawDecisionBy.name}
                    {issue.cancelWithdrawDecisionComment ? `: "${issue.cancelWithdrawDecisionComment}"` : ""}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Approval Action */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <label className="text-xs font-medium text-slate-500 flex items-center gap-2">
              <CheckCircle className="h-3.5 w-3.5 text-emerald-500" />
              {issue.status === "PENDING_INITIAL_APPROVAL" ? "Your Decision & Remarks" : "Decision & Remarks"}
            </label>
            {issue.status === "PENDING_INITIAL_APPROVAL" ? (
              <Textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Enter your approval/rejection notes here..."
                className="min-h-[80px] rounded-lg border-slate-200 focus:border-emerald-500 focus:ring-emerald-500/10 transition-all resize-none text-sm"
              />
            ) : (
              <div className="p-4 bg-slate-50/50 border border-slate-100 rounded-2xl text-sm text-slate-600">
                {issue.divisionHeadComment || "No remarks provided."}
              </div>
            )}
          </div>

          {/* Cancel / Withdraw on behalf — applies immediately since Division Head is the approver */}
          <div className="pt-4 border-t border-slate-100">
            <BehavioralIssueCancelWithdrawButton
              issueId={issue.id}
              status={issue.status}
              cancelWithdrawStatus={issue.cancelWithdrawStatus}
              onSuccess={() => {
                onSuccess();
                onClose();
              }}
            />
          </div>
        </div>

        <DialogFooter className="p-4 bg-slate-50/30 border-t border-slate-100 flex flex-row gap-3">
          {issue.status === "PENDING_INITIAL_APPROVAL" ? (
            <>
              <Button
                variant="ghost"
                onClick={onClose}
                className="flex-1 rounded-xl text-slate-600 hover:bg-slate-100 font-medium text-sm"
              >
                Cancel
              </Button>
              <div className="flex-[2] flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => handleAction(false)}
                  disabled={submitting}
                  className="flex-1 border-slate-200 text-rose-600 hover:bg-rose-50 hover:border-rose-200 rounded-lg font-medium text-sm transition-colors"
                >
                  Reject
                </Button>
                <Button
                  onClick={() => handleAction(true)}
                  disabled={submitting}
                  className="flex-[2] bg-sky-600 hover:bg-sky-700 text-white rounded-lg font-medium text-sm shadow-sm transition-colors"
                >
                  {submitting ? <Loader2 className="animate-spin h-4 w-4" /> : "Approve"}
                </Button>
              </div>
            </>
          ) : (
            <Button
              onClick={onClose}
              className="w-full bg-slate-800 hover:bg-slate-900 text-white rounded-xl font-medium text-sm shadow-sm"
            >
              Close Details
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
