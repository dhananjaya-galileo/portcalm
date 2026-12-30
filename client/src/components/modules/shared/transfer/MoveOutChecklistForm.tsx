"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Calendar, CheckCircle2, Loader2, LogOut, User, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getMoveOutById, submitMoveOutChecklist, TransferRequest } from "@/api/transfer";
import { getPayrollCycleSchedule, PayrollCycleSchedule } from "@/api/payroll";
import { getCurrentCycleWindow, formatCycleDate, toDateInputValue, CycleWindow } from "@/utils/payroll-cycle";

const CHECKLIST_ITEMS: { key: keyof ChecklistState; label: string }[] = [
  { key: "isSalaryAllowancesVerified", label: "Salary and allowances verified" },
  { key: "isReimbursementsCleared", label: "Pending reimbursements cleared" },
  { key: "isAssetsReturned", label: "Company assets returned (if applicable)" },
  { key: "isDisciplinaryCasesReviewed", label: "Disciplinary cases reviewed" },
  { key: "isOutstandingTasksCompleted", label: "Outstanding tasks completed" },
];

interface ChecklistState {
  isSalaryAllowancesVerified: boolean;
  isReimbursementsCleared: boolean;
  isAssetsReturned: boolean;
  isPipApplicable: boolean;
  isPipCompleted: boolean;
  isDisciplinaryCasesReviewed: boolean;
  isOutstandingTasksCompleted: boolean;
}

interface MoveOutChecklistFormProps {
  transferId: string;
  /** Where to navigate back to once submitted (role-scoped list page) */
  backHref: string;
}

const STATUS_LABELS: Record<string, string> = {
  PENDING_CHECKLIST: "Pending Checklist",
  PENDING_OLD_DIVISION_HEAD_APPROVAL: "Pending Division Head Approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

const STATUS_BADGE: Record<string, string> = {
  PENDING_CHECKLIST: "bg-amber-100 text-amber-700 border-amber-200",
  PENDING_OLD_DIVISION_HEAD_APPROVAL: "bg-amber-100 text-amber-700 border-amber-200",
  APPROVED: "bg-emerald-100 text-emerald-700 border-emerald-200",
  REJECTED: "bg-rose-100 text-rose-700 border-rose-200",
};

const statusLabel = (status?: string | null) => (status ? (STATUS_LABELS[status] ?? status) : "—");

const formatDate = (value?: string | null, withTime = false) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
};

export function MoveOutChecklistForm({ transferId, backHref }: MoveOutChecklistFormProps) {
  const router = useRouter();
  const [transfer, setTransfer] = useState<TransferRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [lastWorkingDate, setLastWorkingDate] = useState("");
  const [remarks, setRemarks] = useState("");
  const [currentDivisionCycle, setCurrentDivisionCycle] = useState<PayrollCycleSchedule | null>(null);
  const [cycleLoading, setCycleLoading] = useState(false);
  const [checklist, setChecklist] = useState<ChecklistState>({
    isSalaryAllowancesVerified: false,
    isReimbursementsCleared: false,
    isAssetsReturned: false,
    isPipApplicable: false,
    isPipCompleted: false,
    isDisciplinaryCasesReviewed: false,
    isOutstandingTasksCompleted: false,
  });

  useEffect(() => {
    const fetch = async () => {
      try {
        const res = await getMoveOutById(transferId);
        if (res?.success) setTransfer(res.data);
      } catch {
        toast.error("Failed to load transfer details");
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [transferId]);

  // Load the current division's payroll cycle so the last working date can be
  // aligned with the cycle end.
  useEffect(() => {
    const code = transfer?.fromSubdivisionCode;
    if (!code) return;
    setCycleLoading(true);
    getPayrollCycleSchedule(code)
      .then((res) => setCurrentDivisionCycle(res?.data ?? null))
      .catch(() => setCurrentDivisionCycle(null))
      .finally(() => setCycleLoading(false));
  }, [transfer?.fromSubdivisionCode]);

  const currentCycle: CycleWindow | null =
    currentDivisionCycle?.cycleStartDay != null && currentDivisionCycle?.cycleEndDay != null
      ? getCurrentCycleWindow(currentDivisionCycle.cycleStartDay, currentDivisionCycle.cycleEndDay)
      : null;

  const toggle = (key: keyof ChecklistState) => setChecklist((prev) => ({ ...prev, [key]: !prev[key] }));

  const handleSubmit = async () => {
    if (!lastWorkingDate) {
      toast.error("Last working date is required");
      return;
    }
    if (checklist.isPipApplicable && !checklist.isPipCompleted) {
      toast.error("PIP is marked applicable but not yet completed");
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitMoveOutChecklist(transferId, {
        lastWorkingDate,
        ...checklist,
        remarks: remarks || undefined,
      });
      if (res?.success) {
        toast.success("Move-Out checklist submitted for Division Head approval");
        router.push(backHref);
      }
    } catch {
      toast.error("Failed to submit Move-Out checklist");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-gray-400 animate-spin" />
      </div>
    );
  }
  if (!transfer) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-rose-500 font-medium">Transfer not found</p>
      </div>
    );
  }

  const alreadySubmitted = transfer.moveOut && transfer.moveOut.status !== "PENDING_CHECKLIST";

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-2xl mx-auto space-y-6 pb-8">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
            className="hover:bg-white rounded-full bg-white shadow-sm h-10 w-10 text-gray-500 hover:text-gray-900 cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="h-11 w-11 rounded-full bg-linear-to-br from-amber-100 to-amber-50 flex items-center justify-center shrink-0">
            <LogOut className="h-5 w-5 text-amber-600" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Move-Out Checklist</h1>
            <p className="text-sm text-gray-500 mt-0.5">Clear the employee before they leave the division</p>
          </div>
        </div>

        {/* Employee card */}
        <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 flex items-center gap-4">
          <div className="h-12 w-12 rounded-full bg-indigo-50 flex items-center justify-center shrink-0">
            <User className="h-6 w-6 text-indigo-600" />
          </div>
          <div>
            <p className="font-semibold text-gray-900">{transfer.employee.fullName}</p>
            <p className="text-sm text-gray-500">Emp No: {transfer.employee.employeeNo ?? "—"}</p>
          </div>
        </div>

        {alreadySubmitted ? (
          <div className="space-y-6">
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-sm text-amber-800 flex items-start gap-3">
              <Badge className={`shrink-0 rounded-full border font-medium ${STATUS_BADGE[transfer.moveOut?.status ?? ""] ?? "bg-amber-100 text-amber-700 border-amber-200"}`}>
                {statusLabel(transfer.moveOut?.status)}
              </Badge>
              <p>
                This Move-Out checklist has already been submitted.
                {transfer.oldDivisionHeadName && (
                  <>
                    {" "}
                    {transfer.moveOut?.status === "APPROVED" ? "Approved by" : "Pending approval from"}{" "}
                    <span className="font-semibold">{transfer.oldDivisionHeadName}</span>.
                  </>
                )}
              </p>
            </div>

            <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-5">
              <div className="flex items-center gap-2 text-sm bg-gray-50 border border-gray-100 rounded-xl px-3 py-2 text-gray-700 w-fit">
                <Calendar className="h-4 w-4 text-gray-400 shrink-0" />
                Last Working Date:{" "}
                <span className="font-semibold text-gray-900">{formatDate(transfer.moveOut?.lastWorkingDate)}</span>
              </div>

              <div className="space-y-1">
                {CHECKLIST_ITEMS.map((item) => (
                  <div key={item.key} className="flex items-center gap-3 text-sm py-1.5">
                    {transfer.moveOut?.[item.key] ? (
                      <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="h-4.5 w-4.5 text-gray-300 shrink-0" />
                    )}
                    <span className={transfer.moveOut?.[item.key] ? "text-gray-800" : "text-gray-400"}>{item.label}</span>
                  </div>
                ))}

                <div className="pt-2 border-t border-gray-100 mt-1 space-y-1">
                  <div className="flex items-center gap-3 text-sm py-1.5">
                    {transfer.moveOut?.isPipApplicable ? (
                      <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="h-4.5 w-4.5 text-gray-300 shrink-0" />
                    )}
                    <span className={transfer.moveOut?.isPipApplicable ? "text-gray-800" : "text-gray-400"}>
                      Performance Improvement Plan (PIP) applicable
                    </span>
                  </div>
                  {transfer.moveOut?.isPipApplicable && (
                    <div className="flex items-center gap-3 text-sm py-1.5 pl-7">
                      {transfer.moveOut?.isPipCompleted ? (
                        <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 shrink-0" />
                      ) : (
                        <XCircle className="h-4.5 w-4.5 text-gray-300 shrink-0" />
                      )}
                      <span className={transfer.moveOut?.isPipCompleted ? "text-gray-800" : "text-gray-400"}>PIP completed</span>
                    </div>
                  )}
                </div>
              </div>

              {transfer.moveOut?.remarks && (
                <div className="pt-2 border-t border-gray-100">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Remarks</p>
                  <p className="text-sm text-gray-700 bg-gray-50 rounded-xl p-3 whitespace-pre-wrap">{transfer.moveOut.remarks}</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 pt-2 border-t border-gray-100 text-sm">
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Submitted At</p>
                  <p className="text-gray-900 mt-1 font-medium">{formatDate(transfer.moveOut?.submittedAt, true)}</p>
                </div>
                {transfer.moveOut?.approvedAt && (
                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Approved At</p>
                    <p className="text-gray-900 mt-1 font-medium">{formatDate(transfer.moveOut.approvedAt, true)}</p>
                  </div>
                )}
              </div>

              {transfer.moveOut?.approvalComment && (
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Approval Comment</p>
                  <p className="text-sm text-gray-700 bg-gray-50 rounded-xl p-3 whitespace-pre-wrap">{transfer.moveOut.approvalComment}</p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-5">
            <div>
              <Label htmlFor="lastWorkingDate" className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
                Last Working Date
              </Label>
              <Input
                id="lastWorkingDate"
                type="date"
                value={lastWorkingDate}
                onChange={(e) => setLastWorkingDate(e.target.value)}
                className="mt-2 rounded-xl shadow-sm"
              />
              <div className="mt-2 text-xs rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2 text-indigo-800 space-y-1">
                <p>
                  Current division&apos;s payroll cycle:{" "}
                  <span className="font-semibold">
                    {cycleLoading
                      ? "Loading…"
                      : currentCycle
                        ? `${formatCycleDate(currentCycle.start)} → ${formatCycleDate(currentCycle.end)}`
                        : "Not configured"}
                  </span>
                </p>
                {currentCycle && (
                  <p>
                    Note: The last working date should be the payroll cycle end date. Please select{" "}
                    <button
                      type="button"
                      className="underline font-medium cursor-pointer"
                      onClick={() => setLastWorkingDate(toDateInputValue(currentCycle.end))}
                    >
                      {formatCycleDate(currentCycle.end)}
                    </button>{" "}
                    as the last working date.
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1">
              {CHECKLIST_ITEMS.map((item) => (
                <label key={item.key} className="flex items-center gap-3 text-sm text-gray-700 cursor-pointer py-1.5">
                  <Checkbox checked={checklist[item.key]} onCheckedChange={() => toggle(item.key)} />
                  {item.label}
                </label>
              ))}

              <div className="pt-2 border-t border-gray-100 mt-1 space-y-1">
                <label className="flex items-center gap-3 text-sm text-gray-700 cursor-pointer py-1.5">
                  <Checkbox
                    checked={checklist.isPipApplicable}
                    onCheckedChange={() => toggle("isPipApplicable")}
                  />
                  Performance Improvement Plan (PIP) applicable
                </label>
                {checklist.isPipApplicable && (
                  <label className="flex items-center gap-3 text-sm text-gray-700 cursor-pointer py-1.5 pl-7">
                    <Checkbox checked={checklist.isPipCompleted} onCheckedChange={() => toggle("isPipCompleted")} />
                    PIP completed
                  </label>
                )}
              </div>
            </div>

            <div>
              <Label htmlFor="remarks" className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
                Remarks (optional)
              </Label>
              <Textarea
                id="remarks"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="mt-2 rounded-xl shadow-sm"
              />
            </div>

            <Button
              onClick={handleSubmit}
              disabled={submitting}
              className="w-full bg-amber-600 hover:bg-amber-700 text-white rounded-xl shadow-sm cursor-pointer"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Submit Move-Out Checklist"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
