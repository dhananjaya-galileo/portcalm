"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertTriangle,
  ThumbsUp,
  Clock,
  Send,
  X,
  CheckCircle2,
  ShieldAlert,
  Info,
  XCircle,
} from "lucide-react";
import { canShowOnboardingProceedActions } from "@/utils/onboarding-workflow";
import toast from "react-hot-toast";

export interface OnboardingActionButtonsProps {
  id: string;
  fullName: string;
  positionAppliedFor?: string;
  status?: string;
  onApprove: (comment: string) => Promise<void>;
  onRequestCorrection: (comment: string) => Promise<void>;
  /** When provided, show Reject button and use this handler. */
  onReject?: (comment: string) => Promise<void>;
  /** Optional label/title override for the Reject button & modal. */
  rejectLabel?: string;
  /** If true, request correction requires a non-empty comment (e.g. onboarding reviewer/approver). */
  correctionCommentRequired?: boolean;
}

export default function OnboardingActionButtons({
  id,
  fullName,
  positionAppliedFor = "",
  status,
  onApprove,
  onRequestCorrection,
  onReject,
  rejectLabel = "Reject",
  correctionCommentRequired = true,
}: OnboardingActionButtonsProps) {
  const [openApproveModal, setOpenApproveModal] = useState(false);
  const [comment, setComment] = useState("");
  const [approveLoading, setApproveLoading] = useState(false);

  const [openCorrectionModal, setOpenCorrectionModal] = useState(false);
  const [correctionComment, setCorrectionComment] = useState("");
  const [correctionLoading, setCorrectionLoading] = useState(false);

  const [openRejectModal, setOpenRejectModal] = useState(false);
  const [rejectComment, setRejectComment] = useState("");
  const [rejectLoading, setRejectLoading] = useState(false);

  if (!canShowOnboardingProceedActions(status)) {
    return null;
  }

  const handleApprove = async () => {
    try {
      setApproveLoading(true);
      await onApprove(comment);
      setOpenApproveModal(false);
      setComment("");
    } catch (err: any) {
      toast.error(err?.message || "Failed to approve");
    } finally {
      setApproveLoading(false);
    }
  };

  const handleRequestCorrection = async () => {
    if (correctionCommentRequired && !correctionComment.trim()) return;
    try {
      setCorrectionLoading(true);
      await onRequestCorrection(correctionComment);
      setOpenCorrectionModal(false);
      setCorrectionComment("");
    } catch (err: any) {
      toast.error(err?.message || "Failed to request correction");
    } finally {
      setCorrectionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!rejectComment.trim()) return;
    if (!onReject) return;
    try {
      setRejectLoading(true);
      await onReject(rejectComment);
      setOpenRejectModal(false);
      setRejectComment("");
    } catch (err: any) {
      toast.error(err?.message || "Failed to reject");
    } finally {
      setRejectLoading(false);
    }
  };

  return (
    <div
      className="fixed bottom-0 right-0 z-40 bg-white border-t border-gray-200 shadow-lg"
      style={{ left: "var(--sidebar-width, 0px)" }}
    >
      <div className="max-w-7xl mx-auto px-4 md:px-6 py-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-sm text-gray-600">
            Reviewing <span className="font-medium">{fullName}</span>
            {positionAppliedFor && (
              <>
                {" "}
                • <span className="font-medium">{positionAppliedFor}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3">
            {/* Request Correction – Sheet (same as Division Head) */}
            <Sheet
              open={openCorrectionModal}
              onOpenChange={setOpenCorrectionModal}
            >
              <SheetTrigger asChild>
                <Button
                  variant="outline"
                  className="gap-2 border-amber-200 cursor-pointerl text-amber-700 hover:bg-amber-50 hover:text-amber-800 bg-white"
                >
                  <AlertTriangle className="h-4 w-4" />
                  Request Correction
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="sm:max-w-md bg-white p-2">
                <SheetHeader className="mb-6">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-gradient-to-br from-amber-50 to-amber-100">
                      <AlertTriangle className="h-6 w-6 text-amber-600" />
                    </div>
                    <div>
                      <SheetTitle className="text-xl font-bold text-gray-900">
                        Request Correction
                      </SheetTitle>
                      <SheetDescription className="text-gray-600">
                        Specify what needs to be corrected for this application
                        {correctionCommentRequired && (
                          <span className="block mt-1 text-amber-700">
                            Comment is required.
                          </span>
                        )}
                      </SheetDescription>
                    </div>
                  </div>
                </SheetHeader>

                <div className="space-y-6">
                  <div className="space-y-2">
                    <Label htmlFor="correction" className="text-gray-700">
                      Correction Details{" "}
                      {correctionCommentRequired ? (
                        <span className="text-amber-600">(Required)</span>
                      ) : (
                        <span className="text-gray-400">(Optional)</span>
                      )}
                    </Label>
                    <Textarea
                      id="correction"
                      placeholder="Describe what information needs to be corrected, updated, or clarified..."
                      value={correctionComment}
                      onChange={(e) => setCorrectionComment(e.target.value)}
                      className="min-h-[160px] resize-none bg-white"
                    />
                    <p className="text-xs text-gray-500">
                      This will be sent to the relevant team for review and
                      action.
                    </p>
                  </div>

                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                    <div className="flex items-start gap-3">
                      <Info className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-sm font-medium text-amber-800">
                          What happens next?
                        </p>
                        <ul className="text-xs text-amber-700 mt-2 space-y-1 list-disc pl-5">
                          <li>
                            The division ER will be notified to make corrections
                          </li>
                          <li>
                            Application will be moved back to previous stage
                          </li>
                          <li>
                            You&apos;ll be notified when corrections are
                            submitted
                          </li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 pt-6 ">
                  <Button
                    variant="outline"
                    onClick={() => setOpenCorrectionModal(false)}
                    disabled={correctionLoading}
                    className="flex-1 bg-white cursor-pointer border-gray-300"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleRequestCorrection}
                    disabled={
                      correctionLoading ||
                      (correctionCommentRequired && !correctionComment.trim())
                    }
                    className="flex-1 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white cursor-pointer"
                  >
                    {correctionLoading ? (
                      <>
                        <Clock className="h-4 w-4 mr-2 animate-spin" />
                        Submitting...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4 mr-2" />
                        Send Request
                      </>
                    )}
                  </Button>
                </div>
              </SheetContent>
            </Sheet>

            {/* Reject */}
            {onReject && (
              <Dialog open={openRejectModal} onOpenChange={setOpenRejectModal}>
                <DialogTrigger asChild>
                  <Button
                    variant="outline"
                    className="gap-2 border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800 bg-white cursor-pointer"
                  >
                    <XCircle className="h-4 w-4" />
                    {rejectLabel}
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-lg bg-white p-9">
                  <DialogHeader>
                    <DialogTitle className="text-xl font-bold text-gray-900">
                      {rejectLabel}
                    </DialogTitle>
                    <DialogDescription className="text-gray-600">
                      Comment is required before rejecting. This will be visible
                      in the timeline.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <Label htmlFor="reject-comment" className="text-gray-700">
                      Reason <span className="text-red-500">(Required)</span>
                    </Label>
                    <Textarea
                      id="reject-comment"
                      placeholder="Provide the reason for rejection..."
                      value={rejectComment}
                      onChange={(e) => setRejectComment(e.target.value)}
                      className="min-h-[120px] resize-none bg-white border-gray-300"
                    />
                  </div>
                  <DialogFooter className="gap-3">
                    <Button
                      variant="outline"
                      onClick={() => setOpenRejectModal(false)}
                      disabled={rejectLoading}
                      className="flex-1 bg-white cursor-pointer"
                    >
                      <X className="h-4 w-4 mr-2" />
                      Cancel
                    </Button>
                    <Button
                      onClick={handleReject}
                      disabled={rejectLoading || !rejectComment.trim()}
                      className="flex-1 bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                    >
                      {rejectLoading ? (
                        <>
                          <Clock className="h-4 w-4 mr-2 animate-spin" />
                          Processing...
                        </>
                      ) : (
                        <>
                          <XCircle className="h-4 w-4 mr-2" />
                          Confirm Reject
                        </>
                      )}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}

            {/* Approve Candidate – Dialog (same as Division Head) */}
            <Dialog open={openApproveModal} onOpenChange={setOpenApproveModal}>
              <DialogTrigger asChild>
                <Button className="gap-2 bg-gradient-to-r text-white from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 shadow-md cursor-pointer">
                  <ThumbsUp className="h-4 w-4" />
                  OK to Proceed
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-lg bg-white p-9">
                <div className="relative">
                  <div className="absolute -top-4 left-1/2 transform -translate-x-1/2">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-green-100 to-emerald-100 flex items-center justify-center">
                      <CheckCircle2 className="h-6 w-6 text-green-600" />
                    </div>
                  </div>

                  <DialogHeader className="pt-8">
                    <DialogTitle className="text-center text-2xl font-bold text-gray-900">
                      OK to Proceed
                    </DialogTitle>
                    <DialogDescription className="text-center text-gray-600">
                      Confirm approval for {fullName}
                    </DialogDescription>
                  </DialogHeader>

                  <div className="space-y-6 py-6">
                    <div className="space-y-3">
                      <Label htmlFor="comment" className="text-gray-700">
                        Add a remark{" "}
                        <span className="text-gray-400">(Optional)</span>
                      </Label>
                      <Textarea
                        id="comment"
                        placeholder="Add your comments, feedback, or notes about this approval..."
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        className="min-h-[120px] resize-none bg-white border-gray-300 border"
                      />
                      <p className="text-xs text-gray-500">
                        This remark will be visible in the approval timeline.
                      </p>
                    </div>

                    <div className="bg-blue-50 border border-blue-100 rounded-lg p-4">
                      <div className="flex items-start gap-3">
                        <ShieldAlert className="h-5 w-5 text-blue-600 mt-0.5 shrink-0" />
                        <div>
                          <p className="text-sm font-medium text-blue-800">
                            Approval Confirmation
                          </p>
                          <p className="text-xs text-blue-700 mt-1">
                            By approving, you confirm that all candidate
                            information has been reviewed and meets the
                            requirements.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <DialogFooter className="gap-3">
                    <Button
                      variant="outline"
                      onClick={() => setOpenApproveModal(false)}
                      disabled={approveLoading}
                      className="flex-1 bg-white cursor-pointer"
                    >
                      <X className="h-4 w-4 mr-2" />
                      Cancel
                    </Button>
                    <Button
                      onClick={handleApprove}
                      disabled={approveLoading}
                      className="flex-1 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white shadow-md cursor-pointer"
                    >
                      {approveLoading ? (
                        <>
                          <Clock className="h-4 w-4 mr-2 animate-spin" />
                          Processing...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4 mr-2" />
                          Confirm Approval
                        </>
                      )}
                    </Button>
                  </DialogFooter>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </div>
    </div>
  );
}
