"use client";

import { useState } from "react";
import { Ban, Hourglass } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { CancelWithdrawDialog } from "@/components/modules/shared/CancelWithdrawDialog";
import {
  cancelOrWithdrawOfficialLetter,
  type OfficialLetterRequest,
} from "@/api/employee/officialLetter";

/** A request can be cancelled until it is completed (and not while a cancellation is already pending). */
export function canCancelLetter(req: Pick<OfficialLetterRequest, "status" | "cancelWithdrawStatus">) {
  return (
    req.status !== "COMPLETED" &&
    req.status !== "CANCELLED" &&
    req.status !== "REJECTED" &&
    req.cancelWithdrawStatus !== "PENDING_APPROVAL"
  );
}

const fmtDateTime = (v?: string | null) =>
  v
    ? `${new Date(v).toLocaleDateString(undefined, { dateStyle: "medium" })} ${new Date(v).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`
    : "";

/** Who asked for the cancellation, who approved it, the reason and the times. Shown on a cancelled request. */
export function CancelledInfo({ req }: { req: OfficialLetterRequest }) {
  if (req.status !== "CANCELLED") return null;
  const by = (name?: string | null) => (name ? ` by ${name}` : "");
  return (
    <div className="text-xs text-slate-600 mt-1 space-y-0.5">
      <p className="font-medium text-slate-700">
        {req.cancelWithdrawType === "WITHDRAW" ? "Withdrawn" : "Cancelled"}
        {req.cancelWithdrawReason ? `: ${req.cancelWithdrawReason}` : ""}
      </p>
      {req.cancelWithdrawRequestedAt && (
        <p>Requested {fmtDateTime(req.cancelWithdrawRequestedAt)}{by(req.cancelWithdrawRequestedByName)}</p>
      )}
      {req.cancelWithdrawDecisionAt && (
        <p>Cancelled {fmtDateTime(req.cancelWithdrawDecisionAt)}{by(req.cancelWithdrawDecisionByName)}</p>
      )}
    </div>
  );
}

/** "Cancellation pending" badge, shown next to the normal status badge. */
export function CancellationPendingBadge({
  req,
}: {
  req: Pick<OfficialLetterRequest, "cancelWithdrawStatus" | "cancelWithdrawType">;
}) {
  if (req.cancelWithdrawStatus !== "PENDING_APPROVAL") return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-orange-700">
      <Hourglass className="h-3 w-3" />
      {req.cancelWithdrawType === "WITHDRAW" ? "Withdrawal pending" : "Cancellation pending"}
    </span>
  );
}

/** Cancel / Withdraw button with the reason dialog. `onDone` gets the updated request. */
export function CancelLetterButton({
  req,
  onDone,
  isDivisionHead = false,
}: {
  req: OfficialLetterRequest;
  onDone: (updated?: OfficialLetterRequest) => void;
  /** The Division Head's request takes effect immediately, so say so. */
  isDivisionHead?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!canCancelLetter(req)) return null;

  const submit = async (type: "CANCEL" | "WITHDRAW", reason: string) => {
    setSubmitting(true);
    try {
      const res = await cancelOrWithdrawOfficialLetter(req.id, type, reason.trim());
      toast.success(
        isDivisionHead
          ? "Request cancelled"
          : "Sent to the Division Head for approval. HR Ops cannot generate it meanwhile.",
      );
      setOpen(false);
      onDone(res?.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to cancel the request");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="border-rose-200 text-rose-700 hover:bg-rose-50"
      >
        <Ban className="h-4 w-4 mr-1" />
        Cancel / Withdraw
      </Button>
      <CancelWithdrawDialog
        open={open}
        onOpenChange={setOpen}
        submitting={submitting}
        subjectLabel={`${req.letterType.name} for ${req.employee?.fullName ?? "the employee"}.${
          isDivisionHead ? " It is cancelled straight away." : " The Division Head must approve."
        }`}
        onSubmit={submit}
      />
    </>
  );
}
