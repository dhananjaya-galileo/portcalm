"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, AlertTriangle, FileText, CheckCircle, Info } from "lucide-react";
import { hrbpReviewBehavioralIssue } from "@/api/hris/behavioral-issue";
import toast from "react-hot-toast";

interface HrbpReviewModalProps {
  issue: any;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function HrbpReviewModal({ issue, isOpen, onClose, onSuccess }: HrbpReviewModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [comment, setComment] = useState("");
  const [feedbackNotes, setFeedbackNotes] = useState("");

  if (!issue) return null;

  const isPendingReview = issue.status === "PENDING_HRBP_REVIEW";

  const handleAction = async (approved: boolean) => {
    if (!approved && !comment.trim()) {
      toast.error("Please provide a comment for rejection.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await hrbpReviewBehavioralIssue(issue.id, { approved, comment, feedbackNotes });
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
      <DialogContent className="max-w-xl bg-white rounded-3xl border-gray-100 shadow-2xl p-0 overflow-hidden">
        <DialogHeader className="p-6 bg-slate-50 border-b border-slate-100">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-rose-100 rounded-xl">
                <FileText className="h-5 w-5 text-rose-600" />
              </div>
              <div>
                <DialogTitle className="text-xl font-bold text-slate-900">Case Details</DialogTitle>
                <DialogDescription className="text-[10px] text-slate-500 font-medium mt-0.5 uppercase tracking-wider">
                  Registry Record: {issue.id.split('-')[0]}
                </DialogDescription>
              </div>
            </div>
            <div className={`px-3 py-1 rounded-full text-[10px] font-bold border ${issue.status === "COMPLETED"
              ? "bg-emerald-50 text-emerald-700 border-emerald-100"
              : "bg-amber-50 text-amber-700 border-amber-100"
              }`}>
              {issue.status.replace(/_/g, " ")}
            </div>
          </div>
        </DialogHeader>

        <div className="p-6 space-y-6 max-h-[55vh] overflow-y-auto custom-scrollbar">
          {/* Main Info - Stacked */}
          <div className="space-y-4">
            {/* Employee Card */}
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-3">
              <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                <Info className="h-3 w-3" />
                Employee Information
              </h4>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900">{issue.employee?.fullName}</p>
                <p className="text-xs text-slate-500 font-medium">{issue.employee?.designation?.title}</p>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tight">{issue.employee?.employeeNo} • {issue.employee?.department?.name}</p>
              </div>
            </div>

            {/* Incident Card */}
            <div className="p-4 bg-rose-50/30 rounded-2xl border border-rose-100/50 space-y-3">
              <h4 className="text-[10px] font-bold text-rose-400 uppercase tracking-widest flex items-center gap-2">
                <AlertTriangle className="h-3 w-3" />
                Incident Details
              </h4>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[9px] text-slate-400 uppercase font-bold">Type</p>
                  <p className="text-xs font-bold text-slate-700">{issue.issueType.replace(/_/g, " ")}</p>
                </div>
                <div>
                  <p className="text-[9px] text-slate-400 uppercase font-bold">Incident Date</p>
                  <p className="text-xs font-bold text-slate-700">{new Date(issue.incidentDate).toLocaleDateString()}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Description Section */}
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Case Description</label>
            <div className="p-5 bg-white border border-slate-100 rounded-2xl text-sm text-slate-700 leading-relaxed shadow-sm min-h-[80px]">
              {issue.description}
            </div>
          </div>

          {/* Timeline/Approvals */}
          <div className="grid grid-cols-1 gap-4">
            {/* Initiator */}
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Initiated By</label>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-slate-200 flex items-center justify-center text-[10px] font-bold text-slate-600 uppercase">
                  {issue.initiator?.fullName?.charAt(0)}
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900">{issue.initiator?.fullName}</p>
                  <p className="text-[9px] text-slate-400 uppercase font-bold">{issue.initiatorRole} • {new Date(issue.createdAt).toLocaleDateString()}</p>
                </div>
              </div>
            </div>

            {/* Division Head */}
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Division Head Review</label>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                {issue.divisionHeadComment ? (
                  <div className="space-y-1">
                    <p className="text-[10px] text-slate-600 italic">"{issue.divisionHeadComment}"</p>
                    <p className="text-[9px] text-slate-400 font-bold uppercase mt-1">Status: Approved</p>
                  </div>
                ) : (
                  <p className="text-[10px] text-slate-400 italic">Waiting for review or no comments provided.</p>
                )}
              </div>
            </div>
          </div>

          {/* Action Form for HRBP */}
          {isPendingReview && (
            <div className="mt-4 p-6 bg-rose-50/50 rounded-3xl border-2 border-dashed border-rose-100 space-y-4">
              <h3 className="text-sm font-bold text-rose-700 flex items-center gap-2">
                <CheckCircle className="h-4 w-4" />
                HRBP Review Required
              </h3>

              <div className="flex flex-col gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Review Comments (Required for rejection)</label>
                  <Textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Enter approval/rejection notes..."
                    className="min-h-[80px] rounded-2xl border-rose-100 focus:border-rose-300 focus:ring-rose-500/10 transition-all resize-none text-sm bg-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Internal Feedback Notes (Optional)</label>
                  <Textarea
                    value={feedbackNotes}
                    onChange={(e) => setFeedbackNotes(e.target.value)}
                    placeholder="Internal HR notes (only visible to HR team)..."
                    className="min-h-[80px] rounded-2xl border-rose-100 focus:border-rose-300 focus:ring-rose-500/10 transition-all resize-none text-sm bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Previous HRBP Review Details */}
          {!isPendingReview && (issue.hrbpComment || issue.hrbpFeedbackNotes) && (
            <div className="p-4 bg-emerald-50/30 rounded-2xl border border-emerald-100 space-y-4">
              <h4 className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">HRBP Review History</h4>
              <div className="flex flex-col gap-4">
                {issue.hrbpComment && (
                  <div>
                    <p className="text-[9px] text-slate-400 uppercase font-bold mb-1">Public Remark</p>
                    <p className="text-xs text-slate-700 italic bg-white p-2 rounded-lg border border-slate-50">"{issue.hrbpComment}"</p>
                  </div>
                )}
                {issue.hrbpFeedbackNotes && (
                  <div>
                    <p className="text-[9px] text-slate-400 uppercase font-bold mb-1">Internal Notes</p>
                    <p className="text-xs text-slate-700 italic bg-white p-2 rounded-lg border border-slate-50">"{issue.hrbpFeedbackNotes}"</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="p-6 bg-slate-50 border-t border-slate-100 flex flex-row gap-3">
          <Button
            variant="ghost"
            onClick={onClose}
            className="px-6 rounded-xl text-slate-500 hover:bg-slate-200 font-bold text-sm h-11"
          >
            {isPendingReview ? "Cancel" : "Close Details"}
          </Button>

          {isPendingReview && (
            <div className="flex-1 flex gap-2">
              <Button
                variant="outline"
                onClick={() => handleAction(false)}
                disabled={submitting}
                className="flex-1 border-rose-200 text-rose-600 hover:bg-rose-50 rounded-xl font-bold text-sm h-11"
              >
                Reject Case
              </Button>
              <Button
                onClick={() => handleAction(true)}
                disabled={submitting}
                className="flex-[2] bg-green-500 hover:bg-green-600 text-white rounded-xl font-bold text-sm h-11 shadow-lg shadow-rose-100"
              >
                {submitting ? <Loader2 className="animate-spin h-4 w-4" /> : "Approve"}
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
