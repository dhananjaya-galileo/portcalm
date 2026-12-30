"use client";

import { useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { bulkSubmitExtendRvRequests, type RenewalTrackerRow } from "@/api/division-er";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// Same options as the single "Extend RV Request" modal
const CONTRACT_PERIOD_OPTIONS = [
  { value: "1", label: "1 Year" },
  { value: "2", label: "2 Years" },
  { value: "3", label: "3 Years" },
  { value: "4", label: "4 Years" },
];

/** Current contract end (YYYY-MM-DD) + N years, as the single request computes it. */
function addYears(dayKey: string, years: string) {
  const [y, m, d] = dayKey.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y + Number(years), m - 1, d)).toISOString().slice(0, 10);
}

function fmtDate(val: string) {
  return new Date(val).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

/**
 * Division ER submits RV extension requests for several employees at once. One
 * contract period applies to all, and can be changed per employee.
 */
export default function BulkExtensionDialog({
  rows,
  onClose,
  onDone,
}: {
  rows: RenewalTrackerRow[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [allPeriod, setAllPeriod] = useState("1");
  const [periods, setPeriods] = useState<Record<string, string>>(() =>
    Object.fromEntries(rows.map((r) => [r.employeeId, "1"])),
  );
  const [submitting, setSubmitting] = useState(false);

  const applyToAll = (value: string) => {
    setAllPeriod(value);
    setPeriods(Object.fromEntries(rows.map((r) => [r.employeeId, value])));
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const res = await bulkSubmitExtendRvRequests(
        rows.map((r) => ({
          employeeId: r.employeeId,
          contractEndDate: addYears(r.contractEndDate!, periods[r.employeeId]),
          contractYears: Number(periods[r.employeeId]),
        })),
      );
      if (res.submittedCount > 0) {
        toast.success(
          `${res.submittedCount} RV extension request${res.submittedCount === 1 ? "" : "s"} submitted`,
        );
      }
      if (res.failedCount > 0) {
        const nameById = new Map(rows.map((r) => [r.employeeId, r.name]));
        const failures = res.results
          .filter((r) => !r.success)
          .map((r) => `${nameById.get(r.employeeId) ?? r.employeeId}: ${r.message}`);
        toast.error(`${res.failedCount} not submitted — ${failures.join("; ")}`, { duration: 10000 });
      }
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit RV extension requests");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !submitting && onClose()}>
      <DialogContent className="sm:max-w-2xl bg-white">
        <DialogHeader>
          <DialogTitle>
            Extend RV Request — {rows.length} employee{rows.length === 1 ? "" : "s"}
          </DialogTitle>
          <DialogDescription>
            Each request goes through the same checks and approval as a single request. Employees that
            aren&apos;t eligible yet are reported back and not submitted.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2 min-w-0">
          <div className="flex items-center gap-3">
            <Label className="text-sm shrink-0">Contract period for all</Label>
            <Select value={allPeriod} onValueChange={applyToAll} disabled={submitting}>
              <SelectTrigger className="w-36 bg-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CONTRACT_PERIOD_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="max-h-72 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100">
            {rows.map((r) => (
              <div key={r.employeeId} className="flex items-center justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{r.name}</p>
                  <p className="text-xs text-gray-500">
                    {r.employeeNo ? `#${r.employeeNo} · ` : ""}Contract ends {fmtDate(r.contractEndDate!)}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <Select
                    value={periods[r.employeeId]}
                    onValueChange={(v) => setPeriods((prev) => ({ ...prev, [r.employeeId]: v }))}
                    disabled={submitting}
                  >
                    <SelectTrigger className="w-28 h-8 bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CONTRACT_PERIOD_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <span className="text-xs text-gray-600 w-36 text-right whitespace-nowrap">
                    New end: {fmtDate(addYears(r.contractEndDate!, periods[r.employeeId]))}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting}
            className="bg-blue-600 hover:bg-blue-700 text-white"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <FileText className="w-4 h-4 mr-1.5" />}
            Submit {rows.length} Request{rows.length === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
