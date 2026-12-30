"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RotateCcw, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { submitReOnboarding } from "@/api/division-er";
import { useAuthStore } from "@/store/auth/auth.store";

const WITHDRAWN_STATUSES = new Set(["CANCELLED", "REJECTED"]);

interface ReOnboardCandidateSectionProps {
  candidateId: string;
  candidateName?: string;
  status?: string;
  onSuccess?: () => void;
}

export default function ReOnboardCandidateSection({
  candidateId,
  candidateName,
  status,
  onSuccess,
}: ReOnboardCandidateSectionProps) {
  const userRole = useAuthStore((s) => s.auth?.user?.role as string | undefined);

  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);

  const canAct = userRole === "DIVISION_ER";
  const isWithdrawn = status ? WITHDRAWN_STATUSES.has(status.toUpperCase()) : false;

  if (!canAct || !isWithdrawn) {
    return null;
  }

  const handleConfirm = async () => {
    if (!reason.trim()) {
      toast.error("Please provide a reason");
      return;
    }

    setLoading(true);
    try {
      const res = await submitReOnboarding(candidateId, { reason: reason.trim() });
      toast.success(res.message ?? "Re-onboarding request submitted");
      setOpen(false);
      setReason("");
      onSuccess?.();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to submit re-onboarding request",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Card className="border-emerald-100 bg-emerald-50/40">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold text-gray-900 flex items-center gap-2">
            <RotateCcw className="h-4 w-4 text-emerald-600" />
            Re-Onboard Candidate
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-gray-600">
            Resume onboarding for{" "}
            <span className="font-medium">{candidateName ?? "the candidate"}</span> on the same
            offer, same division, and same joining date. This will require approval from
            Division Head, HRBP, and Onboarding Reviewer before the contract generation workflow
            resumes.
          </p>
          <Button
            type="button"
            variant="outline"
            className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
            onClick={() => setOpen(true)}
          >
            Re-Onboard Candidate
          </Button>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg bg-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-gray-900">
              <RotateCcw className="h-5 w-5 text-emerald-600" />
              Re-Onboard Candidate
            </DialogTitle>
            <DialogDescription className="text-gray-600">
              This will submit a re-onboarding request for approval by Division Head, HRBP, and
              Onboarding Reviewer, in that order. The candidate stays on the same division and
              joining date.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="reonboard-reason">
                Reason <span className="text-red-500">*</span>
              </Label>
              <Textarea
                id="reonboard-reason"
                placeholder="Provide the reason for re-onboarding this candidate..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="min-h-[120px] resize-none bg-white"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={loading}
            >
              Close
            </Button>
            <Button
              type="button"
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={handleConfirm}
              disabled={loading || !reason.trim()}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Submitting...
                </>
              ) : (
                "Submit for Approval"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
