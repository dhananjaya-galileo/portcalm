"use client";

import { useCallback, useEffect, useState } from "react";
import { CreditCard, Eye, Download, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useAuthStore } from "@/store/auth/auth.store";
import { getPayslipByEmployee, downloadPayslipPdf, confirmPayroll, Payroll } from "@/api/payroll";
import toast from "react-hot-toast";
import PayrollDetailModal from "./PayrollDetailModal";

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 5 }, (_, i) => CURRENT_YEAR - 4 + i).reverse();

const fmt = (v: string) =>
  parseFloat(v || "0").toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function PayslipsPage() {
  const auth = useAuthStore((s) => s.auth);
  const employeeId = auth?.user?.id;

  const [payslips, setPayslips] = useState<Payroll[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterYear, setFilterYear] = useState("");
  const [filterMonth, setFilterMonth] = useState("");
  const [selectedPayroll, setSelectedPayroll] = useState<Payroll | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [confirmedIds, setConfirmedIds] = useState<Set<string>>(new Set());

  const handleConfirm = async (p: Payroll) => {
    setConfirmingId(p.id);
    try {
      await confirmPayroll(p.id);
      setConfirmedIds((prev) => new Set([...prev, p.id]));
      toast.success("Payslip confirmed");
    } catch (e: any) {
      toast.error(e?.message || "Failed to confirm payslip");
    } finally {
      setConfirmingId(null);
    }
  };

  const isConfirmed = (p: Payroll) => !!p.confirmation?.confirmedAt || confirmedIds.has(p.id);

  const handleDownloadPdf = async (p: Payroll) => {
    setDownloadingId(p.id);
    try {
      const blob = await downloadPayslipPdf(p.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const month = p.cycle ? `${p.cycle.month}_${p.cycle.year}` : p.id;
      a.href = url;
      a.download = `payslip_${month}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Failed to download payslip PDF");
    } finally {
      setDownloadingId(null);
    }
  };

  const fetchPayslips = useCallback(async () => {
    if (!employeeId) return;
    setLoading(true);
    try {
      const res = await getPayslipByEmployee(employeeId, { limit: 60 });
      setPayslips(res?.data || []);
    } catch {
      toast.error("Failed to load payslips");
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useEffect(() => { fetchPayslips(); }, [fetchPayslips]);

  const filtered = payslips.filter((p) => {
    const cycle = p.cycle;
    if (!cycle) return true;
    if (filterYear && String(cycle.year) !== filterYear) return false;
    if (filterMonth && String(cycle.month) !== filterMonth) return false;
    return true;
  });

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800">My Payslips</h1>
        <p className="text-sm text-slate-500 mt-1">View your monthly payslip history</p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 mb-6 flex flex-wrap gap-4">
        <div className="min-w-[160px]">
          <label className="text-sm font-medium text-slate-700 mb-1 block">Year</label>
          <SearchableSelect
            options={[{ value: "all", label: "All years" }, ...YEARS.map((y) => ({ value: String(y), label: String(y) }))]}
            value={filterYear || "all"}
            onValueChange={(v) => setFilterYear(v === "all" ? "" : v)}
            placeholder="All years"
            width="160px"
          />
        </div>
        <div className="min-w-[160px]">
          <label className="text-sm font-medium text-slate-700 mb-1 block">Month</label>
          <SearchableSelect
            options={[{ value: "all", label: "All months" }, ...MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))]}
            value={filterMonth || "all"}
            onValueChange={(v) => setFilterMonth(v === "all" ? "" : v)}
            placeholder="All months"
            width="160px"
          />
        </div>
        {(filterYear || filterMonth) && (
          <Button variant="ghost" size="sm" className="mt-5"
            onClick={() => { setFilterYear(""); setFilterMonth(""); }}>
            Clear
          </Button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              {["Month","Year","Gross Salary","Total Deductions","Net Salary","Status","Actions","",""].map((h) => (
                <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <tr key={i}>
                  {Array.from({ length: 8 }).map((__, j) => (
                    <td key={j} className="px-4 py-3">
                      <div className="h-4 bg-slate-200 rounded animate-pulse" />
                    </td>
                  ))}
                </tr>
              ))
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                  <CreditCard className="h-8 w-8 mx-auto mb-2 opacity-40" />
                  No payslips found
                </td>
              </tr>
            ) : (
              filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3 font-medium text-slate-800">
                    {p.cycle ? MONTHS[p.cycle.month - 1] : "—"}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{p.cycle?.year ?? "—"}</td>
                  <td className="px-4 py-3 text-blue-700 font-medium">{fmt(p.grossSalary)}</td>
                  <td className="px-4 py-3 text-red-600">{fmt(p.totalDeduction)}</td>
                  <td className="px-4 py-3 font-semibold text-green-700">{fmt(p.netSalary)}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                      p.cycle?.status === "PAID" ? "bg-green-100 text-green-800"
                        : p.cycle?.status === "APPROVED" ? "bg-blue-100 text-blue-800"
                        : "bg-yellow-100 text-yellow-800"
                    }`}>
                      {p.cycle?.status ?? "—"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <Button size="sm" variant="ghost" onClick={() => setSelectedPayroll(p)}>
                      <Eye className="h-4 w-4 mr-1" /> View
                    </Button>
                  </td>
                  <td className="px-4 py-3">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={downloadingId === p.id}
                      onClick={() => handleDownloadPdf(p)}
                    >
                      <Download className="h-4 w-4 mr-1" />
                      {downloadingId === p.id ? "…" : "PDF"}
                    </Button>
                  </td>
                  <td className="px-4 py-3">
                    {p.cycle?.status === "PAID" && (
                      isConfirmed(p) ? (
                        <span className="inline-flex items-center gap-1 text-xs text-green-600 font-medium">
                          <CheckCircle className="h-3.5 w-3.5" /> Confirmed
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-green-400 text-green-700 hover:bg-green-50"
                          disabled={confirmingId === p.id}
                          onClick={() => handleConfirm(p)}
                        >
                          <CheckCircle className="h-3.5 w-3.5 mr-1" />
                          {confirmingId === p.id ? "…" : "Confirm"}
                        </Button>
                      )
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <PayrollDetailModal payroll={selectedPayroll} onClose={() => setSelectedPayroll(null)} />
    </div>
  );
}
