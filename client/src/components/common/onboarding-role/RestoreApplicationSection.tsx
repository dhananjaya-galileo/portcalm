"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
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
import { RotateCcw, Loader2, Clock } from "lucide-react";
import toast from "react-hot-toast";
import { restoreCandidate, reopenCandidate } from "@/api/candidates";
import { RESTORE_ALLOWED_ROLES } from "@/constants/cancelWithdrawRoles";
import { useAuthStore } from "@/store/auth/auth.store";
import { Badge } from "@/components/ui/badge";

const WITHDRAWN_STATUSES = new Set(["CANCELLED", "REJECTED"]);

interface RestoreApplicationSectionProps {
  candidateId: string;
  candidateName?: string;
  status?: string;
  isExpat?: boolean;
  pendingRequest?: {
    id: string;
    reason: string;
    isReopen?: boolean;
    isDhApproved?: boolean;
    createdAt?: string;
  } | null;
  onSuccess?: () => void;
  /** When set, redirect here after a successful restore. */
  redirectOnSuccess?: string;
}

export default function RestoreApplicationSection({
  candidateId,
  candidateName,
  status,
  isExpat = false,
  pendingRequest,
  onSuccess,
  redirectOnSuccess,
}: RestoreApplicationSectionProps) {
  const router = useRouter();
  const userRole = useAuthStore((s) => s.auth?.user?.role as string | undefined);

  const [open, setOpen] = useState(false);
  const [remark, setRemark] = useState("");
  const [loading, setLoading] = useState(false);

  const canAct =
    userRole &&
    (RESTORE_ALLOWED_ROLES as readonly string[]).includes(userRole);
  const isWithdrawn = status ? WITHDRAWN_STATUSES.has(status.toUpperCase()) : false;

  if (!canAct || !isWithdrawn) {
    return null;
  }

  const isDivisionRole = userRole === "DIVISION_ER" || userRole === "DIVISION_HEAD";
  const approverName = isExpat ? "Visa Team Head" : "Onboarding Team Head";

  // Check if a reopen request is currently pending
  const isPendingReopen = Boolean(
    pendingRequest &&
      (pendingRequest.isReopen || pendingRequest.reason?.startsWith("[REOPEN]")),
  );

  const handleConfirm = async () => {
    if (isDivisionRole && !remark.trim()) {
      toast.error("Please provide a remark stating the reason for reopening");
      return;
    }

    setLoading(true);
    try {
      if (isDivisionRole) {
        const res = await reopenCandidate(candidateId, remark.trim());
        toast.success(res.message ?? "Reopen request submitted successfully");
      } else {
        const res = await restoreCandidate(candidateId, remark.trim() || undefined);
        toast.success(res.message ?? "Candidate application restored successfully");
      }

      setOpen(false);
      setRemark("");
      onSuccess?.();
      if (redirectOnSuccess) {
        router.push(redirectOnSuccess);
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to process application",
      );
    } finally {
      setLoading(false);
    }
  };

  if (isPendingReopen) {
    return (
      <Card className="border-amber-200 bg-amber-50/60 shadow-sm">
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Clock className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm text-amber-900">
                  Reopen Request Pending Approval
                </span>
                <Badge variant="outline" className="bg-amber-100 text-amber-800 border-amber-300 text-xs">
                  Pending
                </Badge>
              </div>
              <p className="text-xs text-amber-800 mt-1">
                {pendingRequest?.isDhApproved ? (
                  <>
                    A request to reopen this application was approved by the Division Head and is currently pending final approval from the{" "}
                    <span className="font-medium">{approverName}</span>.
                  </>
                ) : userRole === "DIVISION_ER" ? (
                  <>
                    A request to reopen this application was submitted and is currently pending approval from the{" "}
                    <span className="font-medium">Division Head</span> (and will then be routed to the{" "}
                    <span className="font-medium">{approverName}</span> for final approval).
                  </>
                ) : (
                  <>
                    A request to reopen this application was submitted and is currently pending approval from the{" "}
                    <span className="font-medium">{approverName}</span>.
                  </>
                )}
              </p>
              {pendingRequest?.reason && (
                <p className="text-xs text-amber-700 mt-1 italic">
                  Remark: &ldquo;{pendingRequest.reason.replace(/^\[REOPEN\]\s*/, "")}&rdquo;
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card className="border-emerald-100 bg-emerald-50/40">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold text-gray-900 flex items-center gap-2">
            <RotateCcw className="h-4 w-4 text-emerald-600" />
            {isDivisionRole ? "Reopen Withdrawn Application" : "Restore Application"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-gray-600">
            {isDivisionRole ? (
              userRole === "DIVISION_ER" ? (
                <>
                  Submit a request to reopen this withdrawn application for{" "}
                  <span className="font-medium">{candidateName ?? "the candidate"}</span>.
                  Your request along with a remark will first be routed to the{" "}
                  <span className="font-medium text-emerald-700">Division Head</span> for approval, and then to the{" "}
                  <span className="font-medium text-emerald-700">{approverName}</span> for final approval.
                </>
              ) : (
                <>
                  Submit a request to reopen this withdrawn application for{" "}
                  <span className="font-medium">{candidateName ?? "the candidate"}</span>.
                  Your request along with a remark will be routed to the{" "}
                  <span className="font-medium text-emerald-700">{approverName}</span> for approval.
                </>
              )
            ) : (
              <>
                Resume this onboarding application for{" "}
                <span className="font-medium">{candidateName ?? "the candidate"}</span>{" "}
                from where it was withdrawn — no re-approval needed. This is only possible
                before the Offer Letter (local) or LE (expat) has been issued; after that, use
                Re-Onboarding.
              </>
            )}
          </p>
          <Button
            type="button"
            variant="outline"
            className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
            onClick={() => setOpen(true)}
          >
            {isDivisionRole ? "Reopen Application" : "Restore Application"}
          </Button>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg bg-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-gray-900">
              <RotateCcw className="h-5 w-5 text-emerald-600" />
              {isDivisionRole ? "Reopen Application" : "Restore Application"}
            </DialogTitle>
            <DialogDescription className="text-gray-600">
              {isDivisionRole
                ? userRole === "DIVISION_ER"
                  ? `Submit a reopen request for ${candidateName ?? "the candidate"}. Please provide a remark stating the reason for reopening. This request will first be routed to the Division Head for review, and then to the ${approverName} for final approval.`
                  : `Submit a reopen request for ${candidateName ?? "the candidate"}. Please provide a remark stating the reason for reopening. This request will be routed to ${approverName} for approval.`
                : `This will resume the onboarding application at the same step it was at before withdrawal, and reactivate the candidate's account.`}
            </DialogDescription>
          </DialogHeader>

          {isDivisionRole && (
            <div className="py-2 space-y-2">
              <Label htmlFor="reopen-remark" className="text-sm font-medium text-gray-700">
                Remark / Reason for Reopening <span className="text-red-500">*</span>
              </Label>
              <Textarea
                id="reopen-remark"
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                placeholder="State the reason why this application should be reopened..."
                rows={3}
                className="resize-none"
              />
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setOpen(false);
                setRemark("");
              }}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={handleConfirm}
              disabled={loading || (isDivisionRole && !remark.trim())}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Submitting...
                </>
              ) : isDivisionRole ? (
                "Submit Reopen Request"
              ) : (
                "Confirm Restore"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
