"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { XCircle } from "lucide-react";
import toast from "react-hot-toast";
import { requestBehavioralIssueCancelWithdraw } from "@/api/hris/behavioral-issue";
import { CancelWithdrawDialog } from "@/components/modules/shared/CancelWithdrawDialog";

const TERMINAL_STATUSES = new Set(["COMPLETED", "REJECTED", "CANCELLED"]);

export function BehavioralIssueCancelWithdrawButton({
  issueId,
  status,
  cancelWithdrawStatus,
  onSuccess,
  className,
}: {
  issueId: string;
  status: string;
  cancelWithdrawStatus?: string;
  /** Called after a successful request so the caller can refresh its data. */
  onSuccess: () => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (TERMINAL_STATUSES.has(status) || cancelWithdrawStatus === "PENDING_APPROVAL") {
    return null;
  }

  const handleSubmit = async (type: "CANCEL" | "WITHDRAW", reason: string) => {
    setSubmitting(true);
    try {
      const res = await requestBehavioralIssueCancelWithdraw(issueId, reason, type);
      if (res?.success) {
        toast.success(`Behavioral issue ${type === "WITHDRAW" ? "withdrawn" : "cancelled"}.`);
        setOpen(false);
        onSuccess();
      } else {
        toast.error(res?.message ?? "Failed to submit request");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to submit request");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        className={className ?? "w-full border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl gap-1.5"}
      >
        <XCircle className="h-4 w-4" />
        Cancel / Withdraw
      </Button>
      <CancelWithdrawDialog
        open={open}
        onOpenChange={setOpen}
        submitting={submitting}
        onSubmit={handleSubmit}
      />
    </>
  );
}
