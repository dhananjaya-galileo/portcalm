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
} from "lucide-react";
import {
  approvePoea,
  requestCorrectionPoea,
} from "@/api/visa-poea";
import toast from "react-hot-toast";
import { canShowOnboardingProceedActions } from "@/utils/onboarding-workflow";

interface PoeaActionButtonsProps {
  id: string;
  data: Record<string, unknown>;
  onSuccess: (message: string) => void;
  onRefresh: () => void;
}

export default function PoeaActionButtons({
  id,
  data,
  onSuccess,
  onRefresh,
}: PoeaActionButtonsProps) {
  const [openApproveModal, setOpenApproveModal] = useState(false);
  const [comment, setComment] = useState("");
  const [approveLoading, setApproveLoading] = useState(false);

  const [openCorrectionModal, setOpenCorrectionModal] = useState(false);
  const [correctionComment, setCorrectionComment] = useState("");
  const [correctionLoading, setCorrectionLoading] = useState(false);

  const handleApprove = async () => {
    try {
      setApproveLoading(true);
      const res = await approvePoea(id, comment);

      if (res?.success) {
        setOpenApproveModal(false);
        setComment("");
        onSuccess("Candidate approved successfully!");
        onRefresh();
      } else {
        toast.error(res?.message || "Approval failed");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setApproveLoading(false);
    }
  };

  const handleRequestCorrection = async () => {
    try {
      setCorrectionLoading(true);
      const res = await requestCorrectionPoea(id, correctionComment);

      if (res?.success) {
        setOpenCorrectionModal(false);
        setCorrectionComment("");
        onSuccess("Correction request submitted successfully!");
        onRefresh();
      } else {
        toast.error(res?.message || "Request correction failed");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setCorrectionLoading(false);
    }
  };

  const status = String(data?.status ?? "").toUpperCase();

  if (!canShowOnboardingProceedActions(status)) {
    return null;
  }

  const isApproved = status === "APPROVED";

  const shouldShowApproveButton =
    !isApproved &&
    [
      "PENDING",
      "RETURNED",
      "UNDER_REVIEW",
      "UNDER REVIEW",
      "REVIEWING",
      "IN_REVIEW",
      "IN REVIEW",
      "IN_PROGRESS",
    ].includes(status);

  const shouldShowCorrectionButton = !isApproved;

  const fullName =
    (data?.fullName as string) || (data?.nameWithInitials as string) || "Candidate";
  const entryType = (data?.entryType as string) || "Visa Application";

  if (isApproved) {
    return (
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 shadow-lg">
        <div className="max-w-7xl mx-auto px-4 md:px-6 py-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-sm text-gray-600">
              <span className="font-medium">{fullName}</span> •{" "}
              <span className="font-medium">{entryType}</span>
            </div>
            <div className="flex items-center gap-2 text-green-600">
              <CheckCircle2 className="h-5 w-5" />
              <span className="font-medium">Application Approved</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 shadow-lg">
      <div className="max-w-7xl mx-auto px-4 md:px-6 py-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-sm text-gray-600">
            Reviewing <span className="font-medium">{fullName}</span> •{" "}
            <span className="font-medium">{entryType}</span>
          </div>

          <div className="flex items-center gap-3">
            {shouldShowCorrectionButton && (
              <Sheet
                open={openCorrectionModal}
                onOpenChange={setOpenCorrectionModal}
              >
                <SheetTrigger asChild>
                  <Button
                    variant="outline"
                    className="gap-2 border-amber-200 text-amber-700 hover:bg-amber-50 hover:text-amber-800 bg-white"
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
                          Specify what needs to be corrected for this POEA application
                        </SheetDescription>
                      </div>
                    </div>
                  </SheetHeader>

                  <div className="space-y-6">
                    <div className="space-y-2">
                      <Label htmlFor="correction" className="text-gray-700">
                        Correction Details{" "}
                        <span className="text-gray-400">(Optional)</span>
                      </Label>
                      <Textarea
                        id="correction"
                        placeholder="Describe what needs to be corrected..."
                        value={correctionComment}
                        onChange={(e) => setCorrectionComment(e.target.value)}
                        className="min-h-[160px] resize-none bg-white"
                      />
                    </div>
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                      <div className="flex items-start gap-3">
                        <Info className="h-5 w-5 text-amber-600 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium text-amber-800">
                            What happens next?
                          </p>
                          <ul className="text-xs text-amber-700 mt-2 space-y-1 list-disc pl-5">
                            <li>The applicant will be notified to make corrections</li>
                            <li>Application will be moved back to previous stage</li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-3 pt-6 border-t">
                    <Button
                      variant="outline"
                      onClick={() => setOpenCorrectionModal(false)}
                      disabled={correctionLoading}
                      className="flex-1 bg-white cursor-pointer"
                    >
                      Cancel
                    </Button>
                    <Button
                      onClick={handleRequestCorrection}
                      disabled={correctionLoading}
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
            )}

            {shouldShowApproveButton && (
              <Dialog
                open={openApproveModal}
                onOpenChange={setOpenApproveModal}
              >
                <DialogTrigger asChild>
                  <Button className="gap-2 bg-gradient-to-r text-white from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 shadow-md cursor-pointer">
                    <ThumbsUp className="h-4 w-4" />
                    Approve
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
                        Approve POEA Application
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
                          placeholder="Add your comments..."
                          value={comment}
                          onChange={(e) => setComment(e.target.value)}
                          className="min-h-[120px] resize-none bg-white border-gray-300 border"
                        />
                      </div>
                      <div className="bg-blue-50 border border-blue-100 rounded-lg p-4">
                        <div className="flex items-start gap-3">
                          <ShieldAlert className="h-5 w-5 text-blue-600 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-blue-800">
                              Approval Confirmation
                            </p>
                            <p className="text-xs text-blue-700 mt-1">
                              By approving, you confirm that the POEA application has been reviewed and meets the requirements.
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
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
