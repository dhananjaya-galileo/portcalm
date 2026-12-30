"use client";

import { useCallback, useEffect, useState } from "react";
import { Calculator, RefreshCw, Eye, FileSpreadsheet, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  calculatePayroll,
  getPayrollsByCycle,
  downloadPayrollSheet,
  downloadPayrollSheetExcel,
  Payroll,
  PaginatedResponse,
} from "@/api/payroll";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import toast from "react-hot-toast";
import PayrollDetailModal from "./PayrollDetailModal";
import { CyclePicker } from "./CyclePicker";

export default function PayrollCalculationPage() {
  const auth = useAuthStore((s) => s.auth);
  const userRole = auth?.user?.role as Role;
  const canCalculate = [Role.SUPER_ADMIN, Role.PAYROLL_HEAD, Role.PAYROLL_ADMINISTRATOR].includes(userRole);

  const [selectedCycleId, setSelectedCycleId] = useState("");
  const [payrolls, setPayrolls] = useState<Payroll[]>([]);
  const [pagination, setPagination] = useState<Omit<PaginatedResponse<Payroll>, "items"> | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [selectedPayroll, setSelectedPayroll] = useState<Payroll | null>(null);
  const [downloading, setDownloading] = useState<"pdf" | "excel" | null>(null);

  const loadPayrolls = useCallback(async (cycleId: string, pg = 1) => {
    if (!cycleId) return;
    setLoading(true);
    try {
      const res = await getPayrollsByCycle(cycleId, { page: pg, limit: 10 });
      if (res?.data) {
        setPayrolls(res.data.items || []);
        const { items, ...rest } = res.data;
        setPagination(rest);
      }
    } catch {
      toast.error("Failed to load payroll data");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleCycleChange = (id: string) => {
    setSelectedCycleId(id);
    setPage(1);
    loadPayrolls(id, 1);
  };

  const handleCalculate = async () => {
    if (!selectedCycleId) return toast.error("Select a payroll cycle first");
    setCalculating(true);
    try {
      await calculatePayroll(selectedCycleId);
      toast.success("Payroll calculated successfully");
      loadPayrolls(selectedCycleId, page);
    } catch (e: any) {
      toast.error(e?.message || "Calculation failed");
    } finally {
      setCalculating(false);
    }
  };

  const handleDownload = async (type: "pdf" | "excel") => {
    if (!selectedCycleId) return toast.error("Select a payroll cycle first");
    setDownloading(type);
    try {
      const blob = type === "pdf"
        ? await downloadPayrollSheet(selectedCycleId)
        : await downloadPayrollSheetExcel(selectedCycleId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `payroll_sheet_${selectedCycleId}.${type === "pdf" ? "pdf" : "xlsx"}`;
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

  const fmtNum = (v: string) =>
    parseFloat(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Payroll Calculation</h1>
          <p className="text-sm text-slate-500 mt-1">Calculate and preview payroll before approval</p>
        </div>
        <div className="flex gap-2">
          {selectedCycleId && (
            <Button variant="outline" size="sm" onClick={() => loadPayrolls(selectedCycleId, page)}>
              <RefreshCw className="h-4 w-4 mr-1" /> Refresh
            </Button>
          )}
          {selectedCycleId && payrolls.length > 0 && (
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
          {canCalculate && (
            <Button size="sm" onClick={handleCalculate} disabled={calculating || !selectedCycleId}>
              <Calculator className="h-4 w-4 mr-1" />
              {calculating ? "Calculating…" : "Run Calculation"}
            </Button>
          )}
        </div>
      </div>

      {/* Cycle Selector */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 mb-6">
        <div className="flex flex-wrap gap-4 items-end">
          <CyclePicker value={selectedCycleId} onChange={(id) => handleCycleChange(id)} />
        </div>
      </div>

      {/* Payroll Table */}
      {selectedCycleId && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-auto">
          <table className="w-full text-sm min-w-[1100px]">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                {["Employee","Basic Salary","Gross Salary","EPF (Emp)","EPF (Empr)","ETF","Stamp Duty","Total Ded.","Net Salary",""].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 10 }).map((__, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-slate-200 rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : payrolls.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                    <Calculator className="h-8 w-8 mx-auto mb-2 opacity-40" />
                    No payroll records. Click "Run Calculation" to generate.
                  </td>
                </tr>
              ) : (
                payrolls.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{(p.employee as any)?.fullName || "—"}</div>
                      <div className="text-xs text-slate-400">{(p.employee as any)?.employeeId}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{fmtNum(p.basicSalary)}</td>
                    <td className="px-4 py-3 font-medium text-slate-800">{fmtNum(p.grossSalary)}</td>
                    <td className="px-4 py-3 text-slate-600">{fmtNum(p.epfEmployee)}</td>
                    <td className="px-4 py-3 text-slate-600">{fmtNum(p.epfEmployer)}</td>
                    <td className="px-4 py-3 text-slate-600">{fmtNum(p.etfEmployer)}</td>
                    <td className="px-4 py-3 text-slate-600">{fmtNum(p.stampDuty)}</td>
                    <td className="px-4 py-3 text-red-600">{fmtNum(p.totalDeduction)}</td>
                    <td className="px-4 py-3 font-semibold text-green-700">{fmtNum(p.netSalary)}</td>
                    <td className="px-4 py-3">
                      <Button size="sm" variant="ghost" onClick={() => setSelectedPayroll(p)}>
                        <Eye className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between">
              <span className="text-sm text-slate-500">
                {pagination.totalCount} records · Page {pagination.page} of {pagination.totalPages}
              </span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1}
                  onClick={() => { const p = page - 1; setPage(p); loadPayrolls(selectedCycleId, p); }}>
                  Previous
                </Button>
                <Button size="sm" variant="outline" disabled={page >= pagination.totalPages}
                  onClick={() => { const p = page + 1; setPage(p); loadPayrolls(selectedCycleId, p); }}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {!selectedCycleId && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-12 text-center text-slate-400">
          Select a payroll cycle to view or calculate payroll
        </div>
      )}

      <PayrollDetailModal payroll={selectedPayroll} onClose={() => setSelectedPayroll(null)} />
    </div>
  );
}
