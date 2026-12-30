"use client";

import { useCallback, useState } from "react";
import { ShieldCheck, RefreshCw, CheckCircle, XCircle, Eye } from "lucide-react";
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
  getPayrollsByCycle,
  getPayrollReport,
  getCycleApprovals,
  advancePayrollCycle,
  downloadPayrollSheet,
  downloadPayrollSheetExcel,
  PayrollCycle,
  PayrollApproval,
  PayrollStatus,
  Payroll,
  SummaryReport,
} from "@/api/payroll";
import { CyclePicker } from "./CyclePicker";
import PayrollDetailModal from "./PayrollDetailModal";
import toast from "react-hot-toast";

const STATUS_LABEL: Record<string, string> = {
  FINANCE_CONTROLLER_REVIEW: "Pending Review",
  CEO_REVIEW: "Forwarded to CEO",
  APPROVED: "Approved",
  PAID: "Paid",
};

const STATUS_COLOR: Record<string, string> = {
  FINANCE_CONTROLLER_REVIEW: "bg-amber-100 text-amber-700",
  CEO_REVIEW: "bg-violet-100 text-violet-700",
  APPROVED: "bg-green-100 text-green-700",
  PAID: "bg-blue-100 text-blue-700",
};

export default function FinanceControllerApprovalPage() {
  const [selectedCycleId, setSelectedCycleId] = useState("");
  const [selectedCycle, setSelectedCycle] = useState<PayrollCycle | null>(null);
  const [payrolls, setPayrolls] = useState<Payroll[]>([]);
  const [summary, setSummary] = useState<SummaryReport | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [showReject, setShowReject] = useState(false);
  const [rejectComment, setRejectComment] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [selectedPayroll, setSelectedPayroll] = useState<Payroll | null>(null);
  const [downloadingSheet, setDownloadingSheet] = useState(false);
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [approvals, setApprovals] = useState<PayrollApproval[]>([]);

  const loadData = useCallback(async (cycleId: string, pg = 1) => {
    setLoading(true);
    try {
      const [payrollRes, summaryRes] = await Promise.all([
        getPayrollsByCycle(cycleId, { page: pg, limit: 10 }),
        getPayrollReport(cycleId, "Summary").catch(() => null),
      ]);
      if (payrollRes?.data) {
        setPayrolls(payrollRes.data.items || []);
        setTotalPages(payrollRes.data.totalPages);
      }
      if (summaryRes?.data) setSummary(summaryRes.data as SummaryReport);
    } catch {
      toast.error("Failed to load payroll data");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleCycleChange = (id: string, cycle: PayrollCycle | undefined) => {
    setSelectedCycleId(id);
    setSelectedCycle(cycle ?? null);
    setPage(1);
    if (id) {
      loadData(id, 1);
      getCycleApprovals(id).then((res) => setApprovals(res?.data || [])).catch(() => setApprovals([]));
    }
  };

  const handleApprove = async () => {
    if (!selectedCycleId) return;
    setAdvancing(true);
    try {
      await advancePayrollCycle(selectedCycleId, "APPROVED");
      toast.success("Approved — cycle forwarded to CEO Review");
      setSelectedCycle((prev) => prev ? { ...prev, status: "CEO_REVIEW" as PayrollStatus } : null);
      getCycleApprovals(selectedCycleId).then((res) => setApprovals(res?.data || [])).catch(() => {});
    } catch (e: any) {
      toast.error(e?.message || "Failed to approve");
    } finally {
      setAdvancing(false);
    }
  };

  const handleReject = async () => {
    if (!selectedCycleId) return;
    setRejecting(true);
    try {
      await advancePayrollCycle(selectedCycleId, "REJECTED", rejectComment);
      toast.success("Rejected — cycle returned to Payroll Processing");
      setSelectedCycleId("");
      setSelectedCycle(null);
      setApprovals([]);
      setShowReject(false);
    } catch (e: any) {
      toast.error(e?.message || "Failed to reject");
    } finally {
      setRejecting(false);
    }
  };

  const handleDownloadSheet = async () => {
    if (!selectedCycleId) return;
    setDownloadingSheet(true);
    try {
      const blob = await downloadPayrollSheet(selectedCycleId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `payroll_sheet_${selectedCycleId}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Failed to download payroll sheet");
    } finally {
      setDownloadingSheet(false);
    }
  };

  const handleDownloadExcel = async () => {
    if (!selectedCycleId) return;
    setDownloadingExcel(true);
    try {
      const blob = await downloadPayrollSheetExcel(selectedCycleId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `payroll_sheet_${selectedCycleId}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Failed to download payroll sheet as Excel");
    } finally {
      setDownloadingExcel(false);
    }
  };

  const fmt = (v: string | number) =>
    parseFloat(String(v || 0)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const isPendingReview = selectedCycle?.status === "FINANCE_CONTROLLER_REVIEW";

  const fcApprovals = approvals.filter(
    (a) => a.stage === "FINANCE_CONTROLLER_REVIEW",
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      <div className="mb-6 flex items-center gap-3">
        <ShieldCheck className="h-6 w-6 text-violet-600" />
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Finance Controller Review</h1>
          <p className="text-sm text-slate-500">Review payroll and forward to CEO for final approval</p>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap items-end gap-4">
        <CyclePicker
          value={selectedCycleId}
          onChange={handleCycleChange}
          statuses={["FINANCE_CONTROLLER_REVIEW", "CEO_REVIEW", "APPROVED", "PAID"]}
        />
        {selectedCycleId && (
          <>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_COLOR[selectedCycle?.status || ""] || "bg-slate-100 text-slate-600"}`}>
              {STATUS_LABEL[selectedCycle?.status || ""] || selectedCycle?.status}
            </span>
            <Button variant="outline" size="sm" onClick={() => loadData(selectedCycleId, page)}>
              <RefreshCw className="mr-2 h-4 w-4" /> Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={handleDownloadSheet} disabled={downloadingSheet}>
              {downloadingSheet ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : null}
              Download Pdf
            </Button>
            <Button variant="outline" size="sm" onClick={handleDownloadExcel} disabled={downloadingExcel}>
              {downloadingExcel ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : null}
              Download Excel
            </Button>
          </>
        )}
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <RefreshCw className="h-4 w-4 animate-spin" /> Loading…
        </div>
      )}

      {!selectedCycleId && !loading && (
        <div className="text-center py-16 text-slate-400">
          <ShieldCheck className="h-12 w-12 mx-auto mb-3 opacity-40" />
          <p>Select a cycle to review or view your approval history</p>
        </div>
      )}

      {selectedCycleId && !loading && (
        <div className="space-y-4">
          {/* FC Approval History */}
          {fcApprovals.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-700 mb-3">Your Approval Action</h3>
              <div className="space-y-2">
                {fcApprovals.map((a) => (
                  <div key={a.id} className="flex items-start gap-3 rounded-lg bg-slate-50 p-3">
                    {a.action === "APPROVED" ? (
                      <CheckCircle className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-500 mt-0.5 shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-semibold ${a.action === "APPROVED" ? "text-green-700" : "text-red-600"}`}>
                          {a.action}
                        </span>
                        <span className="text-xs text-slate-400">
                          {new Date(a.createdAt).toLocaleString()}
                        </span>
                      </div>
                      {a.comment && (
                        <p className="text-xs text-slate-500 mt-1 italic">"{a.comment}"</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {summary && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: "Total Employees", value: String(summary.totals.headCount) },
                { label: "Total Gross", value: fmt(summary.totals.grossSalary) },
                { label: "Total Net", value: fmt(summary.totals.netSalary) },
                { label: "Total Deductions", value: fmt(summary.totals.totalDeduction) },
              ].map((s) => (
                <div key={s.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <p className="text-xs text-slate-500 mb-1">{s.label}</p>
                  <p className="text-lg font-bold text-slate-800">{s.value}</p>
                </div>
              ))}
            </div>
          )}

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-left">Employee</th>
                  <th className="px-4 py-3 text-right">Basic</th>
                  <th className="px-4 py-3 text-right">Gross</th>
                  <th className="px-4 py-3 text-right">Deductions</th>
                  <th className="px-4 py-3 text-right">Net</th>
                  <th className="px-4 py-3 text-center">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payrolls.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{p.employee?.fullName}</p>
                      <p className="text-xs text-slate-400">{p.employee?.employeeNo}</p>
                    </td>
                    <td className="px-4 py-3 text-right">{fmt(p.basicSalary)}</td>
                    <td className="px-4 py-3 text-right">{fmt(p.grossSalary)}</td>
                    <td className="px-4 py-3 text-right text-red-600">{fmt(p.totalDeduction)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-green-700">{fmt(p.netSalary)}</td>
                    <td className="px-4 py-3 text-center">
                      <Button variant="ghost" size="sm" onClick={() => setSelectedPayroll(p)}>
                        <Eye className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-sm">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => { setPage(p => p - 1); loadData(selectedCycleId, page - 1); }}>Previous</Button>
                <span className="text-slate-500">Page {page} of {totalPages}</span>
                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => { setPage(p => p + 1); loadData(selectedCycleId, page + 1); }}>Next</Button>
              </div>
            )}
          </div>

          {isPendingReview && (
            <div className="flex gap-3 pt-2">
              <Button className="bg-violet-600 hover:bg-violet-700" onClick={handleApprove} disabled={advancing}>
                {advancing ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                Approve & Forward to CEO
              </Button>
              <Button variant="outline" className="border-red-300 text-red-600 hover:bg-red-50" onClick={() => setShowReject(true)} disabled={advancing}>
                <XCircle className="mr-2 h-4 w-4" /> Reject
              </Button>
            </div>
          )}
        </div>
      )}

      <Dialog open={showReject} onOpenChange={setShowReject}>
        <DialogContent>
          <DialogHeader><DialogTitle>Reject Payroll</DialogTitle></DialogHeader>
          <div className="py-2">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Reason</label>
            <Textarea placeholder="Explain the reason for rejection…" value={rejectComment} onChange={(e) => setRejectComment(e.target.value)} rows={3} />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowReject(false)}>Cancel</Button>
            <Button className="bg-red-600 hover:bg-red-700" onClick={handleReject} disabled={rejecting}>
              {rejecting ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : null} Confirm Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {selectedPayroll && (
        <PayrollDetailModal payroll={selectedPayroll} onClose={() => setSelectedPayroll(null)} />
      )}
    </div>
  );
}
