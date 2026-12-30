"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft, RefreshCw, AlertTriangle, FileText, ChevronRight,
  XCircle, CheckCircle, FileSpreadsheet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import {
  getPayrollCycleById,
  getPayrollsByCycle,
  getPayrollReport,
  getHrisChanges,
  advancePayrollCycle,
  downloadPayrollSheet,
  downloadPayrollSheetExcel,
  PayrollCycle,
  Payroll,
  SummaryReport,
} from "@/api/payroll";
import PayrollDetailModal from "./PayrollDetailModal";
import toast from "react-hot-toast";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const STATUS_BADGE: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700",
  ATTENDANCE_REVIEW: "bg-yellow-100 text-yellow-800",
  PAYROLL_PROCESSING: "bg-orange-100 text-orange-800",
  DIVISION_HEAD_REVIEW: "bg-amber-100 text-amber-800",
  PAYROLL_HEAD_REVIEW: "bg-blue-100 text-blue-800",
  SENIOR_MANAGER_REVIEW: "bg-indigo-100 text-indigo-800",
  FINANCE_CONTROLLER_REVIEW: "bg-violet-100 text-violet-800",
  CEO_REVIEW: "bg-purple-100 text-purple-800",
  APPROVED: "bg-green-100 text-green-800",
  PAID: "bg-teal-100 text-teal-800",
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  ATTENDANCE_REVIEW: "Attendance Review",
  PAYROLL_PROCESSING: "Payroll Processing",
  DIVISION_HEAD_REVIEW: "Division Head Review",
  PAYROLL_HEAD_REVIEW: "Payroll Head Review",
  SENIOR_MANAGER_REVIEW: "Senior Manager Review",
  FINANCE_CONTROLLER_REVIEW: "Finance Controller Review",
  CEO_REVIEW: "CEO Review",
  APPROVED: "Approved",
  PAID: "Paid",
};

const STAGE_NEXT_LABEL: Record<string, string> = {
  DRAFT: "Submit Attendance",
  ATTENDANCE_REVIEW: "Approve Attendance",
  PAYROLL_PROCESSING: "Submit for Division Head Review",
  DIVISION_HEAD_REVIEW: "Submit for Payroll Head Review",
  PAYROLL_HEAD_REVIEW: "Submit for Senior Manager Review",
  SENIOR_MANAGER_REVIEW: "Submit for Finance Controller Review",
  FINANCE_CONTROLLER_REVIEW: "Submit for CEO Review",
  CEO_REVIEW: "Approve Payroll",
};

const STAGE_ADVANCE_ROLES: Record<string, Role[]> = {
  DRAFT: [Role.DIVISION_HEAD, Role.SUPER_ADMIN],
  ATTENDANCE_REVIEW: [Role.DIVISION_HEAD, Role.SUPER_ADMIN],
  PAYROLL_PROCESSING: [Role.PAYROLL_ANALYST, Role.SUPER_ADMIN],
  DIVISION_HEAD_REVIEW: [Role.DIVISION_HEAD, Role.SUPER_ADMIN],
  PAYROLL_HEAD_REVIEW: [Role.PAYROLL_HEAD, Role.SUPER_ADMIN],
  SENIOR_MANAGER_REVIEW: [Role.SENIOR_MANAGER_HR, Role.GENERAL_HR_MANAGER, Role.SUPER_ADMIN],
  FINANCE_CONTROLLER_REVIEW: [Role.FINANCE_CONTROLLER, Role.SUPER_ADMIN],
  CEO_REVIEW: [Role.CEO, Role.SUPER_ADMIN],
};

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

const fmtDateShort = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });

export default function PayrollReviewDetailPage() {
  const params = useParams();
  const router = useRouter();
  const cycleId = params.cycleId as string;
  const auth = useAuthStore((s) => s.auth);
  const userRole = auth?.user?.role as Role;

  const [cycle, setCycle] = useState<PayrollCycle | null>(null);
  const [payrolls, setPayrolls] = useState<Payroll[]>([]);
  const [summary, setSummary] = useState<SummaryReport | null>(null);
  const [hrisChanges, setHrisChanges] = useState<{ employeeId: string; fullName: string; employeeNo: string; changedAt: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [advancing, setAdvancing] = useState(false);
  const [selectedPayroll, setSelectedPayroll] = useState<Payroll | null>(null);

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectComment, setRejectComment] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [downloading, setDownloading] = useState<"pdf" | "excel" | null>(null);

  const fmt = (v: string | number) =>
    parseFloat(String(v || "0")).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const handleDownload = async (type: "pdf" | "excel") => {
    if (!cycle) return;
    setDownloading(type);
    try {
      const blob = type === "pdf"
        ? await downloadPayrollSheet(cycle.id)
        : await downloadPayrollSheetExcel(cycle.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `payroll_sheet_${cycle.month}_${cycle.year}.${type === "pdf" ? "pdf" : "xlsx"}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      toast.error(`Failed to download ${type === "pdf" ? "PDF" : "Excel"}`);
    } finally {
      setDownloading(null);
    }
  };

  const load = useCallback(async (pg = 1) => {
    setLoading(true);
    try {
      const [cycleRes, payrollRes, summaryRes, hrisRes] = await Promise.all([
        getPayrollCycleById(cycleId),
        getPayrollsByCycle(cycleId, { page: pg, limit: 10 }),
        getPayrollReport(cycleId, "Summary").catch(() => null),
        getHrisChanges(cycleId).catch(() => null),
      ]);
      if (cycleRes?.data) setCycle(cycleRes.data);
      if (payrollRes?.data) {
        setPayrolls(payrollRes.data.items || []);
        setTotalPages(payrollRes.data.totalPages);
        setTotalCount(payrollRes.data.totalCount);
      }
      if (summaryRes?.data) setSummary(summaryRes.data as SummaryReport);
      if (hrisRes?.data) setHrisChanges(hrisRes.data);
    } catch {
      toast.error("Failed to load payroll data");
    } finally {
      setLoading(false);
    }
  }, [cycleId]);

  useEffect(() => { load(1); }, [load]);

  const canAct = cycle ? (STAGE_ADVANCE_ROLES[cycle.status] ?? []).includes(userRole) : false;
  const isPaid = cycle?.status === "PAID";

  const handleAdvance = async () => {
    if (!cycle) return;
    setAdvancing(true);
    try {
      await advancePayrollCycle(cycle.id, "APPROVED");
      toast.success("Cycle advanced to next stage");
      router.back();
    } catch (e: any) {
      toast.error(e?.message || "Failed to advance cycle");
    } finally {
      setAdvancing(false);
    }
  };

  const handleRejectSubmit = async () => {
    if (!cycle) return;
    if (!rejectComment.trim()) return toast.error("Comment is required for rejection");
    setRejecting(true);
    try {
      await advancePayrollCycle(cycle.id, "REJECTED", rejectComment.trim());
      toast.success("Cycle sent back to Draft");
      router.back();
    } catch (e: any) {
      toast.error(e?.message || "Failed to reject cycle");
    } finally {
      setRejecting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      {/* Page Header */}
      <div className="mb-6">
        <button
          onClick={() => router.back()}
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 mb-4 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Payroll Cycles
        </button>

        <div className="flex items-start justify-between">
          <div>
            {loading || !cycle ? (
              <div className="h-7 w-64 bg-slate-200 rounded animate-pulse mb-1" />
            ) : (
              <>
                <h1 className="text-2xl font-bold text-slate-800">
                  {MONTHS[cycle.month - 1]} {cycle.year} — Payroll Review
                </h1>
                {cycle.startDate && cycle.endDate && (
                  <p className="text-sm text-slate-500 mt-0.5">
                    Pay period: {fmtDateShort(cycle.startDate)} → {fmtDate(cycle.endDate)}
                  </p>
                )}
              </>
            )}
          </div>
          <div className="flex items-center gap-3">
            {cycle && (
              <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${STATUS_BADGE[cycle.status] || ""}`}>
                {STATUS_LABELS[cycle.status] || cycle.status}
              </span>
            )}
            {cycle && payrolls.length > 0 && (
              <>
                <Button variant="outline" size="sm" disabled={!!downloading} onClick={() => handleDownload("excel")}>
                  <FileSpreadsheet className="h-4 w-4 mr-1" />
                  {downloading === "excel" ? "Downloading…" : "Excel"}
                </Button>
                <Button variant="outline" size="sm" disabled={!!downloading} onClick={() => handleDownload("pdf")}>
                  <FileText className="h-4 w-4 mr-1" />
                  {downloading === "pdf" ? "Downloading…" : "PDF"}
                </Button>
              </>
            )}
            <Button variant="outline" size="sm" onClick={() => load(page)} disabled={loading}>
              <RefreshCw className={`h-4 w-4 mr-1 ${loading ? "animate-spin" : ""}`} /> Refresh
            </Button>
          </div>
        </div>
      </div>

      {/* HRIS Change Warning */}
      {hrisChanges.length > 0 && (
        <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 mb-6">
          <AlertTriangle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-amber-700">HRIS data changed after cycle was created</p>
            <p className="text-xs text-amber-600 mt-0.5">
              {hrisChanges.length} employee record{hrisChanges.length > 1 ? "s" : ""} updated:{" "}
              {hrisChanges.slice(0, 5).map((e) => e.fullName).join(", ")}
              {hrisChanges.length > 5 ? ` and ${hrisChanges.length - 5} more` : ""}.
              Payroll figures may be stale — consider recalculating.
            </p>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
              <div className="h-3 bg-slate-200 rounded animate-pulse mb-2 w-20" />
              <div className="h-6 bg-slate-200 rounded animate-pulse w-28" />
            </div>
          ))}
        </div>
      ) : summary ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          {[
            { label: "Total Employees", value: String(summary.totals.headCount), color: "text-slate-700" },
            { label: "Total Gross", value: fmt(summary.totals.grossSalary), color: "text-blue-700" },
            { label: "Total Deductions", value: fmt(summary.totals.totalDeduction), color: "text-red-600" },
            { label: "Total Net Payroll", value: fmt(summary.totals.netSalary), color: "text-green-700" },
          ].map((card) => (
            <div key={card.label} className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
              <p className="text-xs text-slate-500 uppercase tracking-wide font-medium">{card.label}</p>
              <p className={`text-2xl font-bold mt-1 ${card.color}`}>{card.value}</p>
            </div>
          ))}
        </div>
      ) : null}

      {/* Statutory Contributions */}
      {summary && (
        <div className="bg-blue-50 border border-blue-100 rounded-xl px-6 py-4 mb-6 grid grid-cols-3 gap-6">
          <div>
            <p className="text-xs text-slate-500">EPF (Employee 8%)</p>
            <p className="text-base font-semibold text-slate-800">{fmt(summary.totals.epfEmployee)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">EPF (Employer 12%)</p>
            <p className="text-base font-semibold text-slate-800">{fmt(summary.totals.epfEmployer)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">ETF (Employer 3%)</p>
            <p className="text-base font-semibold text-slate-800">{fmt(summary.totals.etfEmployer)}</p>
          </div>
        </div>
      )}

      {/* Employee Payroll Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-6">
        <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-700">
            Employee Payrolls {totalCount > 0 && `(${totalCount})`}
          </span>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              {["Employee", "Basic Salary", "Gross Salary", "Deductions", "Net Salary"].map((h) => (
                <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}>
                  {Array.from({ length: 5 }).map((__, j) => (
                    <td key={j} className="px-4 py-3"><div className="h-4 bg-slate-200 rounded animate-pulse" /></td>
                  ))}
                </tr>
              ))
            ) : payrolls.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-16 text-center text-slate-400">
                  <FileText className="h-8 w-8 mx-auto mb-2 opacity-40" />
                  No payroll records found for this cycle
                </td>
              </tr>
            ) : (
              payrolls.map((p) => {
                const emp = p.employee as any;
                return (
                  <tr key={p.id} className="hover:bg-slate-50 cursor-pointer transition-colors" onClick={() => setSelectedPayroll(p)}>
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
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between bg-slate-50">
            <span className="text-sm text-slate-500">Page {page} of {totalPages}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1}
                onClick={() => { const p = page - 1; setPage(p); load(p); }}>
                Prev
              </Button>
              <Button size="sm" variant="outline" disabled={page >= totalPages}
                onClick={() => { const p = page + 1; setPage(p); load(p); }}>
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Action Bar */}
      <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200">
        <Button variant="outline" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-1.5" /> Back
        </Button>

        {isPaid && (
          <span className="flex items-center gap-1.5 text-teal-700 font-medium text-sm">
            <CheckCircle className="h-4 w-4" /> Payroll finalized and paid
          </span>
        )}

        {canAct && !isPaid && cycle && (
          <div className="flex gap-2">
            {cycle.status !== "DRAFT" && (
              <Button
                variant="outline"
                onClick={() => { setRejectComment(""); setRejectOpen(true); }}
                className="text-red-600 border-red-200 hover:bg-red-50"
              >
                <XCircle className="h-4 w-4 mr-1.5" /> Reject
              </Button>
            )}
            <Button
              onClick={handleAdvance}
              disabled={advancing || loading || payrolls.length === 0}
              className="bg-green-600 hover:bg-green-700 text-white"
            >
              <ChevronRight className="h-4 w-4 mr-1.5" />
              {advancing ? "Processing…" : STAGE_NEXT_LABEL[cycle.status] || "Advance"}
            </Button>
          </div>
        )}
      </div>

      {/* Reject Dialog */}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-red-600">Reject Payroll Cycle</DialogTitle>
          </DialogHeader>
          {cycle && (
            <div className="space-y-4">
              <p className="text-sm text-slate-600">
                Rejecting <span className="font-medium">{MONTHS[cycle.month - 1]} {cycle.year}</span> will send it back to <span className="font-medium">Draft</span>.
              </p>
              <div>
                <label className="text-sm font-medium text-slate-700 mb-1.5 block">
                  Reason for Rejection <span className="text-red-500">*</span>
                </label>
                <Textarea
                  value={rejectComment}
                  onChange={(e) => setRejectComment(e.target.value)}
                  placeholder="Explain why this cycle is being rejected…"
                  rows={3}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>Cancel</Button>
            <Button
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={handleRejectSubmit}
              disabled={rejecting || !rejectComment.trim()}
            >
              {rejecting ? "Rejecting…" : "Reject Cycle"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PayrollDetailModal payroll={selectedPayroll} onClose={() => setSelectedPayroll(null)} />
    </div>
  );
}
