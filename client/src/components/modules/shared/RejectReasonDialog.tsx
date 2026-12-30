"use client";

import { useState } from "react";
import { Loader2, XCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const MIN_REASON_LENGTH = 5;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  submitting: boolean;
  title: string;
  subjectLabel?: string;
  submitLabel?: string;
  reasonLabel?: string;
  onSubmit: (reason: string) => void;
  /** Extra fields shown above the reason (e.g. "Send to"). */
  children?: React.ReactNode;
};

/** Reject / return dialog: the reason is mandatory (the server enforces it too). */
export function RejectReasonDialog({ open, onOpenChange, submitting, title, subjectLabel, ...rest }: Props) {
  return (
    <Dialog open={open} onOpenChange={(o) => !submitting && onOpenChange(o)}>
      <DialogContent className="bg-white max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold text-rose-700">
            <XCircle className="h-5 w-5" />
            {title}
          </DialogTitle>
          {subjectLabel && <DialogDescription>{subjectLabel}</DialogDescription>}
        </DialogHeader>
        {/* the form state unmounts with the dialog content, so the reason resets on every open */}
        <ReasonForm onClose={() => onOpenChange(false)} submitting={submitting} {...rest} />
      </DialogContent>
    </Dialog>
  );
}

function ReasonForm({
  onClose,
  submitting,
  submitLabel,
  reasonLabel,
  onSubmit,
  children,
}: Pick<Props, "submitting" | "submitLabel" | "reasonLabel" | "onSubmit" | "children"> & {
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const trimmed = reason.trim();

  return (
    <>
      <div className="space-y-4 py-2">
        {children}
        <div className="space-y-1.5">
          <Label>
            {reasonLabel ?? "Reason"} <span className="text-red-500">*</span>
          </Label>
          <Textarea
            placeholder="Explain why (the requester will see this)..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            maxLength={1000}
          />
          {trimmed.length > 0 && trimmed.length < MIN_REASON_LENGTH && (
            <p className="text-xs text-red-500">Please enter at least {MIN_REASON_LENGTH} characters.</p>
          )}
        </div>
      </div>

      <DialogFooter className="gap-2">
        <Button variant="outline" onClick={onClose} disabled={submitting}>
          Close
        </Button>
        <Button
          onClick={() => onSubmit(trimmed)}
          disabled={submitting || trimmed.length < MIN_REASON_LENGTH}
          className="bg-rose-600 hover:bg-rose-700 text-white gap-2"
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
          {submitLabel ?? "Reject"}
        </Button>
      </DialogFooter>
    </>
  );
}
