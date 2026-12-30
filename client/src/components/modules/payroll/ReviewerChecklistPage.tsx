"use client";

import { useCallback, useState } from "react";
import { ClipboardList, RefreshCw, CheckCircle, AlertTriangle, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  getChecklist,
  updateChecklistItem,
  PayrollCycle,
  PayrollReviewChecklist,
  ChecklistItemKey,
  ChecklistStatus,
} from "@/api/payroll";
import toast from "react-hot-toast";
import { CyclePicker } from "./CyclePicker";

const CHECKLIST_LABELS: Record<ChecklistItemKey, string> = {
  RECRUITMENT_CHANGES: "Recruitment Changes Verified",
  RESIGNATION_TERMINATION: "Resignations / Terminations Verified",
  MASTER_DATA_UPDATES: "Master Data Updates Verified",
  SALARY_INCREMENTS: "Salary Increments Verified",
  ALLOWANCE_CHANGES: "Allowance Changes Verified",
  LOAN_DEDUCTIONS: "Loan Deductions Verified",
};

const ALL_ITEMS: ChecklistItemKey[] = [
  "RECRUITMENT_CHANGES",
  "RESIGNATION_TERMINATION",
  "MASTER_DATA_UPDATES",
  "SALARY_INCREMENTS",
  "ALLOWANCE_CHANGES",
  "LOAN_DEDUCTIONS",
];

const STATUS_CONFIG: Record<ChecklistStatus, { label: string; icon: React.ReactNode; badge: string }> = {
  PENDING: { label: "Pending", icon: <Clock className="h-4 w-4 text-slate-400" />, badge: "bg-slate-100 text-slate-600" },
  VERIFIED: { label: "Verified", icon: <CheckCircle className="h-4 w-4 text-green-500" />, badge: "bg-green-100 text-green-700" },
  FLAGGED: { label: "Flagged", icon: <AlertTriangle className="h-4 w-4 text-amber-500" />, badge: "bg-amber-100 text-amber-700" },
};

export default function ReviewerChecklistPage() {
  const [selectedCycleId, setSelectedCycleId] = useState("");
  const [selectedCycle, setSelectedCycle] = useState<PayrollCycle | null>(null);
  const [checklist, setChecklist] = useState<PayrollReviewChecklist[]>([]);
  const [isComplete, setIsComplete] = useState(false);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<ChecklistItemKey | null>(null);
  const [editNote, setEditNote] = useState("");
  const [saving, setSaving] = useState(false);

  const loadChecklist = useCallback(async (cycleId: string) => {
    if (!cycleId) return;
    setLoading(true);
    try {
      const res = await getChecklist(cycleId);
      setChecklist(res?.data?.items || []);
      setIsComplete(res?.data?.isComplete ?? false);
    } catch {
      toast.error("Failed to load checklist");
    } finally {
      setLoading(false);
    }
  }, []);

  const isEditable = selectedCycle?.status === "PAYROLL_PROCESSING";

  const getItemStatus = (item: ChecklistItemKey): ChecklistStatus => {
    return checklist.find((c) => c.item === item)?.status ?? "PENDING";
  };

  const getItemNote = (item: ChecklistItemKey): string => {
    return checklist.find((c) => c.item === item)?.note ?? "";
  };

  const handleUpdate = async (item: ChecklistItemKey, status: ChecklistStatus) => {
    if (!selectedCycleId) return;
    setSaving(true);
    try {
      await updateChecklistItem(selectedCycleId, item, status, editNote || undefined);
      await loadChecklist(selectedCycleId);
      setEditing(null);
      setEditNote("");
      toast.success("Checklist item updated");
    } catch (e: any) {
      toast.error(e?.message || "Failed to update checklist");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      <div className="mb-6 flex items-center gap-3">
        <ClipboardList className="h-6 w-6 text-blue-600" />
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Review Checklist</h1>
          <p className="text-sm text-slate-500">Verify all 6 checklist items before advancing the cycle</p>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <CyclePicker
          value={selectedCycleId}
          onChange={(id, cycle) => {
            setSelectedCycleId(id);
            setSelectedCycle(cycle ?? null);
            setEditing(null);
            if (id) loadChecklist(id);
          }}
        />

        {selectedCycleId && (
          <Button variant="outline" size="sm" onClick={() => loadChecklist(selectedCycleId)} className="shrink-0">
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
        )}

        {isComplete && (
          <span className="shrink-0 rounded-full bg-green-100 px-3 py-1 text-sm font-medium text-green-700">
            ✓ Checklist Complete
          </span>
        )}
        {selectedCycleId && !isEditable && (
          <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-500">
            Read-only · Cycle advanced
          </span>
        )}
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <RefreshCw className="h-4 w-4 animate-spin" /> Loading checklist…
        </div>
      )}

      {selectedCycleId && !loading && (
        <div className="space-y-3 max-w-2xl">
          {ALL_ITEMS.map((item) => {
            const status = getItemStatus(item);
            const note = getItemNote(item);
            const cfg = STATUS_CONFIG[status];
            const isEditing = editing === item;

            return (
              <div
                key={item}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {cfg.icon}
                    <span className="font-medium text-slate-800">{CHECKLIST_LABELS[item]}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${cfg.badge}`}>
                      {cfg.label}
                    </span>
                    {!isEditing && isEditable && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditing(item);
                          setEditNote(note);
                        }}
                      >
                        Update
                      </Button>
                    )}
                  </div>
                </div>

                {note && !isEditing && (
                  <p className="mt-2 text-sm text-slate-500 italic">{note}</p>
                )}

                {isEditing && (
                  <div className="mt-3 space-y-3">
                    <Textarea
                      placeholder="Add a note (optional)"
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      rows={2}
                      className="text-sm"
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        className="bg-green-600 hover:bg-green-700"
                        disabled={saving}
                        onClick={() => handleUpdate(item, "VERIFIED")}
                      >
                        <CheckCircle className="mr-1.5 h-4 w-4" /> Mark Verified
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-amber-400 text-amber-700 hover:bg-amber-50"
                        disabled={saving}
                        onClick={() => handleUpdate(item, "FLAGGED")}
                      >
                        <AlertTriangle className="mr-1.5 h-4 w-4" /> Flag Issue
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={saving}
                        onClick={() => { setEditing(null); setEditNote(""); }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!selectedCycleId && !loading && (
        <div className="text-center py-16 text-slate-400">
          <ClipboardList className="h-12 w-12 mx-auto mb-3 opacity-40" />
          <p>Select a payroll cycle to view the checklist</p>
        </div>
      )}
    </div>
  );
}
