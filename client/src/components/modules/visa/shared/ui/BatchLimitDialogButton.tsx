"use client";

import { useState } from "react";
import { SlidersHorizontal, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuthStore } from "@/store/auth/auth.store";
import {
  getBatchEntryLimitConfig,
  updateBatchEntryLimitConfig,
} from "@/api/super-admin";

/** Button + modal allowing Visa Team Head and Super Admin to configure BATCH_ENTRY_LIMIT. */
export default function BatchLimitDialogButton() {
  const role = useAuthStore((s) => s.auth?.user?.role);
  const canEdit = role === "VISA_TEAM_HEAD" || role === "SUPER_ADMIN";

  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("10");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  if (!canEdit) return null;

  const handleOpen = async () => {
    setOpen(true);
    setLoading(true);
    try {
      const cfg = await getBatchEntryLimitConfig();
      setValue(cfg?.value || "10");
    } catch {
      setValue("10");
      toast.error("Failed to load current batch limit");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    const parsed = parseInt(value, 10);
    if (isNaN(parsed) || parsed < 1 || parsed > 100) {
      toast.error("Batch entry limit must be between 1 and 100");
      return;
    }
    setSaving(true);
    try {
      await updateBatchEntryLimitConfig(String(parsed));
      toast.success(`Batch entry limit updated to ${parsed}`);
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update batch limit");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button
        variant="outline"
        onClick={handleOpen}
        className="gap-2 border-slate-200 bg-white hover:bg-slate-100 rounded-lg h-10 px-4 cursor-pointer shrink-0"
      >
        <SlidersHorizontal className="h-4 w-4 text-slate-600" />
        <span className="text-slate-700">Batch Limit</span>
      </Button>

      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !saving) setOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-900">
              <SlidersHorizontal className="h-4 w-4 text-indigo-600" />
              Configure Batch Entry Limit
            </DialogTitle>
            <DialogDescription>
              Set the maximum number of entries allowed per LE and DIE batch (1–100). Default is 10.
            </DialogDescription>
          </DialogHeader>
          <div className="py-3 space-y-2">
            <Label htmlFor="batch-limit-input" className="text-sm font-medium">
              Maximum Entries per Batch
            </Label>
            {loading ? (
              <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading current limit...
              </div>
            ) : (
              <Input
                id="batch-limit-input"
                type="number"
                min={1}
                max={100}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="h-10"
              />
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving || loading}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              Save Limit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

