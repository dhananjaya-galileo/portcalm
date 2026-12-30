"use client";

import { useCallback, useState } from "react";
import { Eye, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getPayrollsByCycle,
  PayrollCycle,
  Payroll,
  PaginatedResponse,
} from "@/api/payroll";
import toast from "react-hot-toast";
import PayrollDetailModal from "./PayrollDetailModal";
import { CyclePicker } from "./CyclePicker";

const STATUS_BADGE: Record<string, string> = {
  DRAFT: "bg-yellow-100 text-yellow-800",
  APPROVED: "bg-blue-100 text-blue-800",
  PAID: "bg-green-100 text-green-800",
};

export default function PayrollReviewPage() {
  const [selectedCycleId, setSelectedCycleId] = useState("");
  const [selectedCycle, setSelectedCycle] = useState<PayrollCycle | null>(null);
  const [payrolls, setPayrolls] = useState<Payroll[]>([]);
  const [pagination, setPagination] = useState<Omit<PaginatedResponse<Payroll>, "items"> | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [selectedPayroll, setSelectedPayroll] = useState<Payroll | null>(null);

  const loadPayrolls = useCallback(async (cycleId: string, pg = 1) => {
    if (!cycleId) return;
    setLoading(true);
    try {
      const res = await getPayrollsByCycle(cycleId, { page: pg, limit: 15 });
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

  const handleCycleChange = (id: string, cycle: PayrollCycle | undefined) => {
    setSelectedCycleId(id);
    setSelectedCycle(cycle ?? null);
    setPage(1);
    if (id) loadPayrolls(id, 1);
  };

  const totalGross = payrolls.reduce((s, p) => s + parseFloat(p.grossSalary || "0"), 0);
  const totalNet = payrolls.reduce((s, p) => s + parseFloat(p.netSalary || "0"), 0);
  const totalDed = payrolls.reduce((s, p) => s + parseFloat(p.totalDeduction || "0"), 0);

  const fmt = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Payroll Review</h1>
          <p className="text-sm text-slate-500 mt-1">Review payroll details before approval</p>
        </div>
        {selectedCycleId && (
          <Button variant="outline" size="sm" onClick={() => loadPayrolls(selectedCycleId, page)}>
            <RefreshCw className="h-4 w-4 mr-1" /> Refresh
          </Button>
        )}
      </div>

      {/* Cycle Selector */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 mb-6 flex flex-wrap items-end gap-4">
        <CyclePicker value={selectedCycleId} onChange={handleCycleChange} />
        {selectedCycle && (
          <span className={`mt-5 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_BADGE[selectedCycle.status]}`}>
            {selectedCycle.status}
          </span>
        )}
      </div>

      {/* Summary Cards */}
      {selectedCycleId && !loading && payrolls.length > 0 && (
        <div className="grid grid-cols-4 gap-4 mb-6">
          {[
            { label: "Employees", value: String(pagination?.totalCount ?? payrolls.length), color: "text-slate-700" },
            { label: "Total Gross", value: fmt(totalGross), color: "text-blue-700" },
            { label: "Total Deductions", value: fmt(totalDed), color: "text-red-600" },
            { label: "Total Net Payroll", value: fmt(totalNet), color: "text-green-700" },
          ].map((card) => (
            <div key={card.label} className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
              <p className="text-xs text-slate-500 uppercase tracking-wide">{card.label}</p>
              <p className={`text-xl font-bold mt-1 ${card.color}`}>{card.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Table */}
      {selectedCycleId && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-auto">
          <table className="w-full text-sm min-w-[900px]">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                {["Employee","Department","AL Encashment","Gross Salary","Total Deductions","Net Salary","Actions"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 7 }).map((__, j) => (
                      <td key={j} className="px-4 py-3"><div className="h-4 bg-slate-200 rounded animate-pulse" /></td>
                    ))}
                  </tr>
                ))
              ) : payrolls.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-400">No payroll data. Run calculation first.</td>
                </tr>
              ) : (
                payrolls.map((p) => {
                  const alEnc = parseFloat(
                    ((p as any).earnings ?? []).find((e: any) => e.type === "ANNUAL_LEAVE_ENCASHMENT")?.amount ?? "0"
                  );
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">{(p.employee as any)?.fullName || "—"}</div>
                        <div className="text-xs text-slate-400">{(p.employee as any)?.employeeId}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-500">{(p.employee as any)?.department?.name || "—"}</td>
                      <td className="px-4 py-3 font-medium text-amber-700">
                        {alEnc > 0 ? alEnc.toLocaleString("en-US", { minimumFractionDigits: 2 }) : "—"}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">
                        {parseFloat(p.grossSalary).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 text-red-600">
                        {parseFloat(p.totalDeduction).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 font-semibold text-green-700">
                        {parseFloat(p.netSalary).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3">
                        <Button size="sm" variant="ghost" onClick={() => setSelectedPayroll(p)}>
                          <Eye className="h-4 w-4 mr-1" /> View
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          {pagination && pagination.totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between">
              <span className="text-sm text-slate-500">
                Page {pagination.page} of {pagination.totalPages} · {pagination.totalCount} total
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
          Select a payroll cycle to review
        </div>
      )}

      <PayrollDetailModal payroll={selectedPayroll} onClose={() => setSelectedPayroll(null)} />
    </div>
  );
}
