"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RotateCcw, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { reopenCandidate } from "@/api/candidates";
import { useAuthStore } from "@/store/auth/auth.store";

interface ReopenCandidateDialogProps {
  candidateId: string;
  candidateName?: string;
  isExpat?: boolean;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export default function ReopenCandidateDialog({
  candidateId,
  candidateName,
  isExpat = false,
  isOpen,
  onClose,
  onSuccess,
}: ReopenCandidateDialogProps) {
  const [remark, setRemark] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const userRole = useAuthStore((s) => s.auth?.user?.role as string | undefined);
  const isDivisionEr = userRole === "DIVISION_ER";

  const approverRole = isExpat ? "Visa Team Head" : "Onboarding Team Head";

  const handleSubmit = async () => {
    if (!remark.trim()) {
      toast.error("Please provide a remark stating the reason for reopening");
      return;
    }

    setSubmitting(true);
    try {
      const res = await reopenCandidate(candidateId, remark.trim());
      toast.success(
        res?.message ??
          (isDivisionEr
            ? "Reopen request submitted successfully. Awaiting approval from Division Head."
            : `Reopen request submitted successfully. Awaiting approval from ${approverRole}.`),
      );
      setRemark("");
      onClose();
      onSuccess?.();
    } catch (err: any) {
      toast.error(
        err?.message || "Failed to submit reopen request. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          setRemark("");
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-emerald-700">
            <RotateCcw className="h-5 w-5" />
            Reopen Withdrawn Application
          </DialogTitle>
          <DialogDescription className="space-y-2 pt-2 text-sm text-gray-600">
            <span>
              Submit a request to reopen the application for{" "}
              <strong>{candidateName || "this candidate"}</strong>.
            </span>
            <div className="rounded-md border border-blue-200 bg-blue-50 p-2.5 text-xs text-blue-900">
              <span className="font-semibold">Approval Routing:</span>{" "}
              {isDivisionEr ? (
                <>
                  This request will first be routed to the{" "}
                  <strong>Division Head</strong> for approval, and then to the{" "}
                  <strong>{approverRole}</strong> ({isExpat ? "Expat" : "Local"}{" "}
                  candidate) for final approval.
                </>
              ) : (
                <>
                  This request will be routed to the{" "}
                  <strong>{approverRole}</strong> ({isExpat ? "Expat" : "Local"}{" "}
                  candidate) for review and approval.
                </>
              )}
            </div>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 py-2">
          <Label htmlFor="reopen-remark" className="text-sm font-medium">
            Reason for Reopening <span className="text-red-500">*</span>
          </Label>
          <Textarea
            id="reopen-remark"
            placeholder="Please explain why this withdrawn application should be reopened..."
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            rows={4}
            className="resize-none text-sm"
          />
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setRemark("");
              onClose();
            }}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || !remark.trim()}
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            {submitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Submitting...
              </>
            ) : (
              "Submit Reopen Request"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
