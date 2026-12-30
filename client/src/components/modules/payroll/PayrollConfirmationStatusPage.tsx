"use client";

import { useCallback, useState } from "react";
import { ClipboardCheck, RefreshCw, CheckCircle, Clock, AlertTriangle, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getConfirmationStatus, PayrollConfirmation } from "@/api/payroll";
import toast from "react-hot-toast";
import { CyclePicker } from "./CyclePicker";

type UnconfirmedEntry = {
  payrollId: string;
  employeeId: string;
  employeeName: string;
  employeeNo: string;
  email: string;
  subdivisionCode: string | null;
  subdivisionName: string | null;
  reminderCount: number;
  reminderSentAt: string | null;
  escalatedAt: string | null;
};

type ConfirmationStatus = {
  cycleId: string;
  subdivisionCode: string | null;
  subdivisionName: string | null;
  totalPayrolls: number;
  confirmedCount: number;
  pendingCount: number;
  confirmations: (PayrollConfirmation & { employee?: { fullName: string; employeeNo: string } })[];
  unconfirmed: UnconfirmedEntry[];
};

export default function PayrollConfirmationStatusPage() {
  const [selectedCycleId, setSelectedCycleId] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<ConfirmationStatus | null>(null);
  const [activeTab, setActiveTab] = useState<"pending" | "confirmed">("pending");

  const loadStatus = useCallback(async (cycleId: string) => {
    if (!cycleId) return;
    setLoading(true);
    try {
      const res = await getConfirmationStatus(cycleId);
      setStatus((res?.data as any) ?? null);
    } catch {
      toast.error("Failed to load confirmation status");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleCycleChange = (cycleId: string) => {
    setSelectedCycleId(cycleId);
    setStatus(null);
    setActiveTab("pending");
    loadStatus(cycleId);
  };

  const confirmedPercent =
    status && status.totalPayrolls > 0
      ? Math.round((status.confirmedCount / status.totalPayrolls) * 100)
      : 0;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800">Payslip Confirmation Status</h1>
        <p className="text-sm text-slate-500 mt-1">
          Track which employees have acknowledged their payslips. Unacknowledged cases are
          automatically reminded daily and escalated after 3 days.
        </p>
      </div>

      {/* Cycle selector */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 mb-6 flex flex-wrap gap-4 items-end">
        <CyclePicker value={selectedCycleId} onChange={(id) => handleCycleChange(id)} />
        {selectedCycleId && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadStatus(selectedCycleId)}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 mr-1 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        )}
        {status?.subdivisionName && (
          <div className="flex items-center gap-1.5 text-sm text-slate-600 bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-lg">
            <Building2 className="h-4 w-4 text-blue-500" />
            <span className="font-medium">{status.subdivisionName}</span>
            {status.subdivisionCode && (
              <span className="text-slate-400">({status.subdivisionCode})</span>
            )}
          </div>
        )}
      </div>

      {/* Summary cards */}
      {status && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
              <p className="text-xs font-semibold text-slate-500 uppercase mb-1">Total Payrolls</p>
              <p className="text-3xl font-bold text-slate-800">{status.totalPayrolls}</p>
            </div>
            <div className="bg-white rounded-xl border border-green-200 shadow-sm p-5">
              <p className="text-xs font-semibold text-green-600 uppercase mb-1">Confirmed</p>
              <p className="text-3xl font-bold text-green-700">{status.confirmedCount}</p>
              <p className="text-xs text-slate-400 mt-1">{confirmedPercent}% acknowledged</p>
            </div>
            <div className="bg-white rounded-xl border border-amber-200 shadow-sm p-5">
              <p className="text-xs font-semibold text-amber-600 uppercase mb-1">Pending</p>
              <p className="text-3xl font-bold text-amber-700">{status.pendingCount}</p>
              <p className="text-xs text-slate-400 mt-1">
                {status.pendingCount > 0
                  ? "Daily reminders sent at 09:00"
                  : "All acknowledged"}
              </p>
            </div>
          </div>

          {/* Progress bar */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 mb-6">
            <div className="flex justify-between text-sm text-slate-600 mb-2">
              <span>Acknowledgement progress</span>
              <span>{confirmedPercent}%</span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden">
              <div
                className="h-3 rounded-full transition-all duration-500"
                style={{
                  width: `${confirmedPercent}%`,
                  backgroundColor:
                    confirmedPercent === 100
                      ? "#16a34a"
                      : confirmedPercent >= 50
                      ? "#ca8a04"
                      : "#dc2626",
                }}
              />
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-2 mb-4">
            <button
              onClick={() => setActiveTab("pending")}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === "pending"
                  ? "bg-amber-100 text-amber-800 border border-amber-300"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              Pending ({status.pendingCount})
            </button>
            <button
              onClick={() => setActiveTab("confirmed")}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === "confirmed"
                  ? "bg-green-100 text-green-800 border border-green-300"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              Confirmed ({status.confirmedCount})
            </button>
          </div>

          {/* Pending / Unconfirmed table */}
          {activeTab === "pending" && (
            <>
              {status.unconfirmed.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-10 text-center text-slate-400">
                  <CheckCircle className="h-8 w-8 mx-auto mb-2 text-green-400 opacity-70" />
                  All employees have acknowledged their payslips for this cycle.
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-amber-200 shadow-sm overflow-hidden">
                  <div className="px-5 py-3 border-b border-amber-100 flex items-center gap-2">
                    <Clock className="h-4 w-4 text-amber-600" />
                    <span className="text-sm font-semibold text-amber-700">
                      Pending Acknowledgement ({status.unconfirmed.length})
                    </span>
                  </div>
                  <table className="w-full text-sm">
                    <thead className="bg-amber-50 border-b border-amber-100">
                      <tr>
                        {[
                          "Employee",
                          "Emp No",
                          "Subdivision",
                          "Reminders Sent",
                          "Last Reminder",
                          "Escalated",
                        ].map((h) => (
                          <th
                            key={h}
                            className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {status.unconfirmed.map((u) => (
                        <tr key={u.payrollId} className="hover:bg-amber-50/40 transition-colors">
                          <td className="px-4 py-3 font-medium text-slate-800">{u.employeeName ?? "—"}</td>
                          <td className="px-4 py-3 text-slate-500">{u.employeeNo ?? "—"}</td>
                          <td className="px-4 py-3">
                            {u.subdivisionName ? (
                              <span className="inline-flex items-center gap-1 text-xs bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full">
                                <Building2 className="h-3 w-3" />
                                {u.subdivisionName}
                              </span>
                            ) : (
                              <span className="text-slate-400 text-xs">{u.subdivisionCode ?? "—"}</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{u.reminderCount}</td>
                          <td className="px-4 py-3 text-slate-500 text-xs">
                            {u.reminderSentAt
                              ? new Date(u.reminderSentAt).toLocaleString()
                              : <span className="text-slate-400">Not yet sent</span>}
                          </td>
                          <td className="px-4 py-3">
                            {u.escalatedAt ? (
                              <span className="inline-flex items-center gap-1 text-xs text-red-600 font-medium">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                {new Date(u.escalatedAt).toLocaleDateString()}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {/* Confirmed employees table */}
          {activeTab === "confirmed" && (
            <>
              {status.confirmations.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-10 text-center text-slate-400">
                  <ClipboardCheck className="h-8 w-8 mx-auto mb-2 opacity-40" />
                  No employees have confirmed yet for this cycle.
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-green-200 shadow-sm overflow-hidden">
                  <div className="px-5 py-3 border-b border-green-100 flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-green-600" />
                    <span className="text-sm font-semibold text-green-700">
                      Confirmed ({status.confirmations.length})
                    </span>
                  </div>
                  <table className="w-full text-sm">
                    <thead className="bg-green-50 border-b border-green-100">
                      <tr>
                        {["Employee", "Emp No", "Confirmed At"].map((h) => (
                          <th
                            key={h}
                            className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {status.confirmations.map((c) => (
                        <tr key={c.id} className="hover:bg-green-50/40 transition-colors">
                          <td className="px-4 py-3 font-medium text-slate-800">
                            {(c as any).employee?.fullName ?? "—"}
                          </td>
                          <td className="px-4 py-3 text-slate-500">
                            {(c as any).employee?.employeeNo ?? "—"}
                          </td>
                          <td className="px-4 py-3 text-slate-600 text-xs">
                            {c.confirmedAt ? new Date(c.confirmedAt).toLocaleString() : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </>
      )}

      {!selectedCycleId && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-10 text-center text-slate-400">
          <ClipboardCheck className="h-8 w-8 mx-auto mb-2 opacity-40" />
          Select a payroll cycle above to view confirmation status.
        </div>
      )}
    </div>
  );
}
