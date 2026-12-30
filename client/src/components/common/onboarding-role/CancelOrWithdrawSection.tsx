"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AlertTriangle, Ban, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import {
  cancelOrWithdrawCandidate,
  type CancelOrWithdrawType,
} from "@/api/candidates";
import {
  CANCEL_WITHDRAW_ALLOWED_ROLES,
  type CancelWithdrawAllowedRole,
} from "@/constants/cancelWithdrawRoles";
import { useAuthStore } from "@/store/auth/auth.store";

const TERMINAL_STATUSES = new Set([
  "CANCELLED",
  "APPROVED",
  "REJECTED",
]);

interface CancelOrWithdrawSectionProps {
  candidateId: string;
  candidateName?: string;
  status?: string;
  onSuccess?: () => void;
  /** When set, redirect here after a successful action. */
  redirectOnSuccess?: string;
}

export default function CancelOrWithdrawSection({
  candidateId,
  candidateName,
  status,
  onSuccess,
  redirectOnSuccess,
}: CancelOrWithdrawSectionProps) {
  const router = useRouter();
  const userRole = useAuthStore((s) => s.auth?.user?.role as string | undefined);

  const [open, setOpen] = useState(false);
  const [type, setType] = useState<CancelOrWithdrawType>("CANCEL");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);

  const canAct =
    userRole &&
    CANCEL_WITHDRAW_ALLOWED_ROLES.includes(userRole as CancelWithdrawAllowedRole);
  const isTerminal = status ? TERMINAL_STATUSES.has(status.toUpperCase()) : false;

  if (!canAct || isTerminal) {
    return null;
  }

  const handleConfirm = async () => {
    if (!reason.trim()) {
      toast.error("Please provide a reason");
      return;
    }

    setLoading(true);
    try {
      const res = await cancelOrWithdrawCandidate(candidateId, { reason: reason.trim(), type });
      toast.success(res.message ?? "Candidate updated successfully");
      setOpen(false);
      setReason("");
      onSuccess?.();
      if (redirectOnSuccess) {
        router.push(redirectOnSuccess);
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to cancel or withdraw candidate",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Card className="border-red-100 bg-red-50/40">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold text-gray-900 flex items-center gap-2">
            <Ban className="h-4 w-4 text-red-600" />
            Cancel or Withdraw
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-gray-600">
            End this onboarding application for{" "}
            <span className="font-medium">{candidateName ?? "the candidate"}</span>.
            The candidate account will be deactivated and they will no longer be able to sign in.
          </p>
          <Button
            type="button"
            variant="outline"
            className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
            onClick={() => setOpen(true)}
          >
            Cancel / Withdraw Candidate
          </Button>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg bg-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-gray-900">
              <AlertTriangle className="h-5 w-5 text-red-600" />
              Cancel or Withdraw Candidate
            </DialogTitle>
            <DialogDescription className="text-gray-600">
              This action cannot be undone. The onboarding workflow will be marked as cancelled
              and the candidate will become inactive.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="cancel-type">Action type</Label>
              <Select
                value={type}
                onValueChange={(v) => setType(v as CancelOrWithdrawType)}
              >
                <SelectTrigger id="cancel-type" className="bg-white">
                  <SelectValue placeholder="Select action" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CANCEL">Cancel (initiated by company/HR)</SelectItem>
                  <SelectItem value="WITHDRAW">Withdraw (candidate withdrew)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="cancel-reason">
                Reason <span className="text-red-500">*</span>
              </Label>
              <Textarea
                id="cancel-reason"
                placeholder="Provide the reason for cancelling or withdrawing this application..."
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
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={handleConfirm}
              disabled={loading || !reason.trim()}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                "Confirm"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
