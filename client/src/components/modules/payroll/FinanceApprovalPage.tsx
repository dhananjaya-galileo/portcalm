"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle, CreditCard, Eye, FileText, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getPayrollCycleById,
  getPayrollReport,
  getPayrollsByCycle,
  advancePayrollCycle,
  PayrollCycle,
  Payroll,
  SummaryReport,
} from "@/api/payroll";
import { CyclePicker } from "./CyclePicker";
import PayrollDetailModal from "./PayrollDetailModal";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import toast from "react-hot-toast";

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

const STATUS_BADGE: Record<string, string> = {
  DRAFT:                      "bg-slate-100 text-slate-700",
  ATTENDANCE_REVIEW:          "bg-yellow-100 text-yellow-800",
  PAYROLL_PROCESSING:         "bg-orange-100 text-orange-800",
  DIVISION_HEAD_REVIEW:       "bg-amber-100 text-amber-800",
  PAYROLL_HEAD_REVIEW:        "bg-blue-100 text-blue-800",
  SENIOR_MANAGER_REVIEW:      "bg-indigo-100 text-indigo-800",
  FINANCE_CONTROLLER_REVIEW:  "bg-violet-100 text-violet-800",
  CEO_REVIEW:                 "bg-purple-100 text-purple-800",
  APPROVED:                   "bg-green-100 text-green-800",
  PAID:                       "bg-teal-100 text-teal-800",
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT:                      "Draft",
  ATTENDANCE_REVIEW:          "Attendance Review",
  PAYROLL_PROCESSING:         "Payroll Processing",
  DIVISION_HEAD_REVIEW:       "Division Head Review",
  PAYROLL_HEAD_REVIEW:        "Payroll Head Review",
  SENIOR_MANAGER_REVIEW:      "Senior Manager Review",
  FINANCE_CONTROLLER_REVIEW:  "Finance Controller Review",
  CEO_REVIEW:                 "CEO Review",
  APPROVED:                   "Approved",
  PAID:                       "Paid",
};

export default function FinanceApprovalPage() {
  const auth = useAuthStore((s) => s.auth);
  const userRole = auth?.user?.role as Role;

  // Finance Controller acts at APPROVED → PAID
  const canApprove = [Role.SUPER_ADMIN, Role.FINANCE_CONTROLLER].includes(userRole);

  // Finance Controller acts at APPROVED → PAID
  const canFinalize = [Role.SUPER_ADMIN, Role.FINANCE_CONTROLLER].includes(userRole);

  const [selectedCycleId, setSelectedCycleId] = useState("");
  const [selectedCycle, setSelectedCycle] = useState<PayrollCycle | null>(null);
  const [summary, setSummary] = useState<SummaryReport | null>(null);
  const [payrolls, setPayrolls] = useState<Payroll[]>([]);
  const [payrollPage, setPayrollPage] = useState(1);
  const [totalPayrollPages, setTotalPayrollPages] = useState(1);
  const [totalPayrollCount, setTotalPayrollCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<"approve" | "finalize" | null>(null);
  const [selectedPayroll, setSelectedPayroll] = useState<Payroll | null>(null);

  // Reject dialog
  const [showReject, setShowReject] = useState(false);
  const [rejectComment, setRejectComment] = useState("");
  const [rejecting, setRejecting] = useState(false);

  const loadData = useCallback(async (cycleId: string, pg = 1) => {
    setLoading(true);
    try {
      const [summaryRes, payrollRes] = await Promise.all([
        getPayrollReport(cycleId, "Summary").catch(() => null),
        getPayrollsByCycle(cycleId, { page: pg, limit: 10 }),
      ]);
      if (summaryRes?.data) setSummary(summaryRes.data as SummaryReport);
      if (payrollRes?.data) {
        setPayrolls(payrollRes.data.items || []);
        setTotalPayrollPages(payrollRes.data.totalPages);
        setTotalPayrollCount(payrollRes.data.totalCount);
      }
    } catch {
      toast.error("Failed to load payroll data");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleCycleChange = (id: string, cycle: PayrollCycle | undefined) => {
    setSelectedCycleId(id);
    setSelectedCycle(cycle ?? null);
    setSummary(null);
    setPayrolls([]);
    setPayrollPage(1);
    if (id) loadData(id, 1);
  };

  const refreshCycle = async (id: string) => {
    try {
      const res = await getPayrollCycleById(id);
      if (res?.data) setSelectedCycle(res.data);
    } catch {}
  };

  const handleApprove = async () => {
    if (!selectedCycleId) return;
    setActionLoading("approve");
    try {
      await advancePayrollCycle(selectedCycleId, "APPROVED");
      toast.success("Payroll cycle approved");
      await refreshCycle(selectedCycleId);
    } catch (e: any) {
      toast.error(e?.message || "Failed to approve");
    } finally {
      setActionLoading(null);
    }
  };

  const handleFinalize = async () => {
    if (!selectedCycleId) return;
    setActionLoading("finalize");
    try {
      await advancePayrollCycle(selectedCycleId, "APPROVED");
      toast.success("Payroll finalized — status set to PAID");
      await refreshCycle(selectedCycleId);
    } catch (e: any) {
      toast.error(e?.message || "Failed to finalize");
    } finally {
      setActionLoading(null);
    }
  };

  const handleRejectSubmit = async () => {
    if (!selectedCycleId || !rejectComment.trim()) return;
    setRejecting(true);
    try {
      await advancePayrollCycle(selectedCycleId, "REJECTED", rejectComment.trim());
      toast.success("Cycle sent back to Draft");
      setShowReject(false);
      setRejectComment("");
      await refreshCycle(selectedCycleId);
    } catch (e: any) {
      toast.error(e?.message || "Failed to reject");
    } finally {
      setRejecting(false);
    }
  };

  const fmt = (v: string) =>
    parseFloat(v || "0").toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const canActOnCycle =
    (canFinalize && selectedCycle?.status === "APPROVED");

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Finance Payroll Approval</h1>
          <p className="text-sm text-slate-500 mt-1">Review payroll details and approve or mark as paid</p>
        </div>
        {selectedCycleId && (
          <Button variant="outline" size="sm" onClick={() => loadData(selectedCycleId, payrollPage)}>
            <RefreshCw className="h-4 w-4 mr-1" /> Refresh
          </Button>
        )}
      </div>

      {/* Cycle Selector */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 mb-6">
        <div className="flex flex-wrap gap-4 items-end">
          <CyclePicker value={selectedCycleId} onChange={handleCycleChange} />
        </div>
      </div>

      {selectedCycleId && (
        <>
          {/* Summary Cards */}
          {loading ? (
            <div className="grid grid-cols-4 gap-4 mb-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="bg-white rounded-xl border border-slate-200 p-4">
                  <div className="h-3 bg-slate-200 rounded animate-pulse mb-2 w-20" />
                  <div className="h-6 bg-slate-200 rounded animate-pulse w-32" />
                </div>
              ))}
            </div>
          ) : summary ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              {[
                { label: "Total Employees",    value: String(summary.totals.headCount), color: "text-slate-700" },
                { label: "Total Gross Payroll", value: fmt(summary.totals.grossSalary),  color: "text-blue-700" },
                { label: "Total Deductions",    value: fmt(summary.totals.totalDeduction), color: "text-red-600" },
                { label: "Total Net Payroll",   value: fmt(summary.totals.netSalary),    color: "text-green-700" },
              ].map((card) => (
                <div key={card.label} className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
                  <p className="text-xs text-slate-500 uppercase tracking-wide font-medium">{card.label}</p>
                  <p className={`text-2xl font-bold mt-1.5 ${card.color}`}>{card.value}</p>
                </div>
              ))}
            </div>
          ) : null}

          {/* Statutory Contributions */}
          {summary && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 mb-6">
              <h3 className="text-sm font-semibold text-slate-700 mb-3">Statutory Contributions</h3>
              <div className="grid grid-cols-3 gap-6">
                <div>
                  <p className="text-xs text-slate-500">EPF (Employee 8%)</p>
                  <p className="text-lg font-semibold text-slate-800 mt-0.5">{fmt(summary.totals.epfEmployee)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">EPF (Employer 12%)</p>
                  <p className="text-lg font-semibold text-slate-800 mt-0.5">{fmt(summary.totals.epfEmployer)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">ETF (Employer 3%)</p>
                  <p className="text-lg font-semibold text-slate-800 mt-0.5">{fmt(summary.totals.etfEmployer)}</p>
                </div>
              </div>
            </div>
          )}

          {/* Employee Payroll Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-6">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-semibold text-slate-700">
                Employee Payrolls {totalPayrollCount > 0 && `(${totalPayrollCount})`}
              </h3>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  {["Employee","Basic Salary","Gross Salary","Deductions","Net Salary",""].map((h) => (
                    <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-slate-500 uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>
                      {Array.from({ length: 6 }).map((__, j) => (
                        <td key={j} className="px-4 py-3"><div className="h-4 bg-slate-200 rounded animate-pulse" /></td>
                      ))}
                    </tr>
                  ))
                ) : payrolls.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                      <FileText className="h-6 w-6 mx-auto mb-1 opacity-40" />
                      No payroll records for this cycle
                    </td>
                  </tr>
                ) : (
                  payrolls.map((p) => {
                    const emp = p.employee as any;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-800">{emp?.fullName || "—"}</div>
                          <div className="text-xs text-slate-400">{emp?.employeeNo || emp?.employeeId || ""}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {parseFloat(p.basicSalary || "0").toLocaleString("en-US", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800">
                          {parseFloat(p.grossSalary || "0").toLocaleString("en-US", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-4 py-3 text-red-600">
                          {parseFloat(p.totalDeduction || "0").toLocaleString("en-US", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-4 py-3 font-semibold text-green-700">
                          {parseFloat(p.netSalary || "0").toLocaleString("en-US", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-4 py-3">
                          <Button size="sm" variant="ghost" onClick={() => setSelectedPayroll(p)} className="h-7 text-xs">
                            <Eye className="h-3 w-3 mr-1" /> View
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>

            {totalPayrollPages > 1 && (
              <div className="px-4 py-2.5 border-t border-slate-200 flex items-center justify-between bg-slate-50">
                <span className="text-xs text-slate-500">Page {payrollPage} of {totalPayrollPages}</span>
                <div className="flex gap-1">
                  <Button size="sm" variant="outline" disabled={payrollPage <= 1} className="h-6 text-xs px-2"
                    onClick={() => { const p = payrollPage - 1; setPayrollPage(p); loadData(selectedCycleId, p); }}>
                    Prev
                  </Button>
                  <Button size="sm" variant="outline" disabled={payrollPage >= totalPayrollPages} className="h-6 text-xs px-2"
                    onClick={() => { const p = payrollPage + 1; setPayrollPage(p); loadData(selectedCycleId, p); }}>
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Action Bar */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-700 mb-1">Current Stage</p>
              {selectedCycle && (
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_BADGE[selectedCycle.status] || ""}`}>
                  {STATUS_LABELS[selectedCycle.status] || selectedCycle.status}
                </span>
              )}
            </div>
            <div className="flex gap-3">
              {canFinalize && selectedCycle?.status === "APPROVED" && (
                <Button
                  onClick={handleApprove}
                  disabled={actionLoading === "approve" || !summary || payrolls.length === 0}
                  className="bg-green-600 hover:bg-green-700 text-white"
                >
                  <CheckCircle className="h-4 w-4 mr-2" />
                  {actionLoading === "approve" ? "Approving…" : "Approve Payroll"}
                </Button>
              )}

              {canFinalize && selectedCycle?.status === "APPROVED" && (
                <Button
                  onClick={handleFinalize}
                  disabled={actionLoading === "finalize"}
                  className="bg-teal-600 hover:bg-teal-700 text-white"
                >
                  <CreditCard className="h-4 w-4 mr-2" />
                  {actionLoading === "finalize" ? "Finalizing…" : "Mark as Paid"}
                </Button>
              )}

              {canActOnCycle && (
                <Button
                  variant="outline"
                  onClick={() => { setShowReject(true); setRejectComment(""); }}
                  className="text-red-600 border-red-200 hover:bg-red-50"
                >
                  <XCircle className="h-4 w-4 mr-2" /> Reject
                </Button>
              )}

              {selectedCycle?.status === "PAID" && (
                <div className="flex items-center gap-2 text-teal-700 font-medium">
                  <CheckCircle className="h-5 w-5" /> Payroll finalized and paid
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {!selectedCycleId && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-12 text-center text-slate-400">
          Select a payroll cycle to review and approve
        </div>
      )}

      {/* Payroll Detail Modal */}
      <PayrollDetailModal payroll={selectedPayroll} onClose={() => setSelectedPayroll(null)} />

      {/* Reject Dialog */}
      <Dialog open={showReject} onOpenChange={setShowReject}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-red-600">Reject Payroll Cycle</DialogTitle>
          </DialogHeader>
          <div className="py-2 space-y-3">
            <p className="text-sm text-slate-600">This will send the cycle back to <span className="font-medium">Draft</span>.</p>
            <div>
              <label className="text-sm font-medium text-slate-700 mb-1.5 block">
                Reason <span className="text-red-500">*</span>
              </label>
              <Textarea
                value={rejectComment}
                onChange={(e) => setRejectComment(e.target.value)}
                placeholder="Explain the reason for rejection…"
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowReject(false)}>Cancel</Button>
            <Button
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={handleRejectSubmit}
              disabled={rejecting || !rejectComment.trim()}
            >
              {rejecting ? "Rejecting…" : "Reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
