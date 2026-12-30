"use client";

import { useState, useEffect } from "react";
import { Loader2, Ban } from "lucide-react";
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
import {
  RadioGroup,
  RadioGroupItem,
} from "@/components/ui/radio-group";

export function CancelWithdrawDialog({
  open,
  onOpenChange,
  submitting,
  subjectLabel,
  onSubmit,
  fixedType,
  title,
  submitLabel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  submitting: boolean;
  subjectLabel?: string;
  onSubmit: (type: "CANCEL" | "WITHDRAW", reason: string) => void;
  /** When set, locks the request to this type and hides the Cancel/Withdraw choice. */
  fixedType?: "CANCEL" | "WITHDRAW";
  title?: string;
  submitLabel?: string;
}) {
  const [type, setType] = useState<"CANCEL" | "WITHDRAW">(fixedType ?? "CANCEL");
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (open) {
      setType(fixedType ?? "CANCEL");
      setReason("");
    }
  }, [open, fixedType]);

  return (
    <Dialog open={open} onOpenChange={(o) => !submitting && onOpenChange(o)}>
      <DialogContent className="bg-white max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold text-rose-700">
            <Ban className="h-5 w-5" />
            {title ?? "Cancel / Withdraw Request"}
          </DialogTitle>
          {subjectLabel && (
            <DialogDescription>{subjectLabel}</DialogDescription>
          )}
        </DialogHeader>

        <div className="space-y-4 py-2">
          {!fixedType && (
            <div className="space-y-2">
              <Label>Action</Label>
              <RadioGroup value={type} onValueChange={(v) => setType(v as "CANCEL" | "WITHDRAW")} className="flex gap-6">
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="CANCEL" id="cw-cancel" />
                  <Label htmlFor="cw-cancel" className="cursor-pointer font-normal text-sm">Cancel</Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="WITHDRAW" id="cw-withdraw" />
                  <Label htmlFor="cw-withdraw" className="cursor-pointer font-normal text-sm">Withdraw</Label>
                </div>
              </RadioGroup>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Reason <span className="text-red-500">*</span></Label>
            <Textarea
              placeholder="Explain why this is being cancelled or withdrawn..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Close
          </Button>
          <Button
            onClick={() => onSubmit(type, reason)}
            disabled={submitting || !reason.trim()}
            className="bg-rose-600 hover:bg-rose-700 text-white gap-2"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="h-4 w-4" />}
            {submitLabel ?? "Submit Request"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
