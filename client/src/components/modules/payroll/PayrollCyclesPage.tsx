"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
// import { extractLobNumber } from "@/utils/lob-code";
import {
  Plus, Calendar, CheckCircle, CreditCard, RefreshCw,
  ChevronRight, XCircle, History, Eye, FileText, ClipboardList, AlertTriangle, FileDown, X, Pencil,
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
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import {
  listPayrollCycles,
  createPayrollCycle,
  advancePayrollCycle,
  markCycleAsPaid,
  updatePayPeriod,
  getCycleApprovals,
  getPayrollsByCycle,
  getPayrollReport,
  getPayrollSubdivisions,
  getAttendanceByCycle,
  submitAttendance,
  getHrisChanges,
  setPayrollCycleSchedule,
  getPayrollCycleSchedule,
  removePayrollCycleSchedule,
  PayrollCycle,
  PayrollCycleSchedule,
  PayrollApproval,
  Payroll,
  SummaryReport,
  SubdivisionOption,
  PayrollAttendance,
} from "@/api/payroll";
import PayrollDetailModal from "./PayrollDetailModal";
import { getEmployeeDocumentsById } from "@/api/employee";
import { viewDocumentByKey } from "@/api/executives";
import toast from "react-hot-toast";

/* -------------------------------------------------------------------------- */
/*                              CONSTANTS                                     */
/* -------------------------------------------------------------------------- */

const formatTime = (val?: string | null): string => {
  if (!val) return "—";
  // Already HH:MM format
  if (/^\d{1,2}:\d{2}/.test(val)) return val.substring(0, 5);
  const d = new Date(val);
  if (isNaN(d.getTime())) return val;
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const CURRENT_YEAR = new Date().getFullYear();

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

const MARK_PAID_ROLES = [Role.FINANCE_CONTROLLER, Role.FINANCE_HEAD, Role.FINANCE_TEAM, Role.SUPER_ADMIN];

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

const fmtDateShort = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });

function payPeriodLabel(cycle: PayrollCycle): string {
  if (cycle.startDate && cycle.endDate) {
    return `${fmtDateShort(cycle.startDate)} → ${fmtDate(cycle.endDate)}`;
  }
  return `${MONTHS[cycle.month - 1]} ${cycle.year}`;
}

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

/* -------------------------------------------------------------------------- */
/*                         REVIEW & APPROVE MODAL                             */
/* -------------------------------------------------------------------------- */

interface ReviewModalProps {
  cycle: PayrollCycle | null;
  userRole: Role;
  onClose: () => void;
  onAdvance: (cycle: PayrollCycle) => Promise<void>;
  onReject: (cycle: PayrollCycle) => void;
}

function ReviewApproveModal({ cycle, userRole, onClose, onAdvance, onReject }: ReviewModalProps) {
  const [payrolls, setPayrolls] = useState<Payroll[]>([]);
  const [summary, setSummary] = useState<SummaryReport | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [selectedPayroll, setSelectedPayroll] = useState<Payroll | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [advancing, setAdvancing] = useState(false);
  const [hrisChanges, setHrisChanges] = useState<{ employeeId: string; fullName: string; employeeNo: string; changedAt: string }[]>([]);

  const fmt = (v: string | number) =>
    parseFloat(String(v || "0")).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const load = useCallback(async (cycleId: string, pg = 1) => {
    setLoadingData(true);
    try {
      const [payrollRes, summaryRes, hrisRes] = await Promise.all([
        getPayrollsByCycle(cycleId, { page: pg, limit: 10 }),
        getPayrollReport(cycleId, "Summary").catch(() => null),
        getHrisChanges(cycleId).catch(() => null),
      ]);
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
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (cycle) { setPage(1); load(cycle.id, 1); }
  }, [cycle, load]);

  const handleAdvance = async () => {
    if (!cycle) return;
    setAdvancing(true);
    try {
      await onAdvance(cycle);
      onClose();
    } finally {
      setAdvancing(false);
    }
  };

  if (!cycle) return null;

  const canAct = (STAGE_ADVANCE_ROLES[cycle.status] ?? []).includes(userRole);
  const isPaid = cycle.status === "PAID";

  return (
    <>
      <Dialog open={!!cycle} onOpenChange={onClose}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <DialogTitle className="text-lg font-bold">
                {MONTHS[cycle.month - 1]} {cycle.year} — Payroll Review
                {cycle.startDate && cycle.endDate && (
                  <span className="block text-sm font-normal text-slate-500 mt-0.5">
                    Pay period: {fmtDateShort(cycle.startDate)} → {fmtDate(cycle.endDate)}
                  </span>
                )}
              </DialogTitle>
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_BADGE[cycle.status] || ""}`}>
                {STATUS_LABELS[cycle.status] || cycle.status}
              </span>
            </div>
          </DialogHeader>

          {/* HRIS Change Warning */}
          {hrisChanges.length > 0 && (
            <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 my-3">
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
          {loadingData ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="bg-slate-50 rounded-lg p-3">
                  <div className="h-3 bg-slate-200 rounded animate-pulse mb-2 w-16" />
                  <div className="h-5 bg-slate-200 rounded animate-pulse w-24" />
                </div>
              ))}
            </div>
          ) : summary ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-4">
              {[
                { label: "Total Employees", value: String(summary.totals.headCount), color: "text-slate-700" },
                { label: "Total Gross", value: fmt(summary.totals.grossSalary), color: "text-blue-700" },
                { label: "Total Deductions", value: fmt(summary.totals.totalDeduction), color: "text-red-600" },
                { label: "Total Net Payroll", value: fmt(summary.totals.netSalary), color: "text-green-700" },
              ].map((card) => (
                <div key={card.label} className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                  <p className="text-xs text-slate-500 uppercase tracking-wide font-medium">{card.label}</p>
                  <p className={`text-lg font-bold mt-0.5 ${card.color}`}>{card.value}</p>
                </div>
              ))}
            </div>
          ) : null}

          {/* Statutory Contributions */}
          {summary && (
            <div className="bg-blue-50 border border-blue-100 rounded-lg px-4 py-3 mb-4 grid grid-cols-3 gap-4">
              <div>
                <p className="text-xs text-slate-500">EPF (Employee 8%)</p>
                <p className="text-sm font-semibold text-slate-800">{fmt(summary.totals.epfEmployee)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">EPF (Employer 12%)</p>
                <p className="text-sm font-semibold text-slate-800">{fmt(summary.totals.epfEmployer)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">ETF (Employer 3%)</p>
                <p className="text-sm font-semibold text-slate-800">{fmt(summary.totals.etfEmployer)}</p>
              </div>
            </div>
          )}

          {/* Employee Payroll Table */}
          <div className="border border-slate-200 rounded-lg overflow-hidden mb-4">
            <div className="bg-slate-50 px-4 py-2 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Employee Payrolls {totalCount > 0 && `(${totalCount})`}
              </span>
              {!loadingData && (
                <Button size="sm" variant="ghost" onClick={() => load(cycle.id, page)} className="h-6 text-xs">
                  <RefreshCw className="h-3 w-3 mr-1" /> Refresh
                </Button>
              )}
            </div>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  {["Employee", "Basic Salary", "Gross Salary", "Deductions", "Net Salary"].map((h) => (
                    <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingData ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>
                      {Array.from({ length: 5 }).map((__, j) => (
                        <td key={j} className="px-3 py-2"><div className="h-4 bg-slate-200 rounded animate-pulse" /></td>
                      ))}
                    </tr>
                  ))
                ) : payrolls.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-slate-400 text-sm">
                      <FileText className="h-6 w-6 mx-auto mb-1 opacity-40" />
                      No payroll records found for this cycle
                    </td>
                  </tr>
                ) : (
                  payrolls.map((p) => {
                    const emp = p.employee as any;
                    return (
                      <tr key={p.id} className="hover:bg-slate-100 cursor-pointer transition-colors" onClick={() => setSelectedPayroll(p)}>
                        <td className="px-3 py-2">
                          <div className="font-medium text-slate-800 text-sm">{emp?.fullName || "—"}</div>
                          <div className="text-xs text-slate-400">{emp?.employeeNo || emp?.employeeId || ""}</div>
                        </td>
                        <td className="px-3 py-2 text-slate-600 text-sm">
                          {parseFloat(p.basicSalary || "0").toLocaleString("en-US", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-800 text-sm">
                          {parseFloat(p.grossSalary || "0").toLocaleString("en-US", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-3 py-2 text-red-600 text-sm">
                          {parseFloat(p.totalDeduction || "0").toLocaleString("en-US", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-3 py-2 font-semibold text-green-700 text-sm">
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
              <div className="px-4 py-2 border-t border-slate-200 flex items-center justify-between bg-slate-50">
                <span className="text-xs text-slate-500">Page {page} of {totalPages}</span>
                <div className="flex gap-1">
                  <Button size="sm" variant="outline" disabled={page <= 1} className="h-6 text-xs px-2"
                    onClick={() => { const p = page - 1; setPage(p); load(cycle.id, p); }}>
                    Prev
                  </Button>
                  <Button size="sm" variant="outline" disabled={page >= totalPages} className="h-6 text-xs px-2"
                    onClick={() => { const p = page + 1; setPage(p); load(cycle.id, p); }}>
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Action Footer */}
          <DialogFooter className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <Button variant="outline" onClick={onClose}>Close</Button>

            {isPaid && (
              <span className="flex items-center gap-1.5 text-teal-700 font-medium text-sm">
                <CheckCircle className="h-4 w-4" /> Payroll finalized and paid
              </span>
            )}

            {canAct && !isPaid && (
              <div className="flex gap-2">
                {cycle.status !== "DRAFT" && (
                  <Button
                    variant="outline"
                    onClick={() => { onClose(); onReject(cycle); }}
                    className="text-red-600 border-red-200 hover:bg-red-50"
                  >
                    <XCircle className="h-4 w-4 mr-1.5" /> Reject
                  </Button>
                )}
                <Button
                  onClick={handleAdvance}
                  disabled={advancing || loadingData || payrolls.length === 0}
                  className="bg-green-600 hover:bg-green-700 text-white"
                >
                  <ChevronRight className="h-4 w-4 mr-1.5" />
                  {advancing ? "Processing…" : STAGE_NEXT_LABEL[cycle.status] || "Advance"}
                </Button>
              </div>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PayrollDetailModal payroll={selectedPayroll} onClose={() => setSelectedPayroll(null)} />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*                              COMPONENT                                     */
/* -------------------------------------------------------------------------- */

export default function PayrollCyclesPage() {
  const auth = useAuthStore((s) => s.auth);
  const userRole = auth?.user?.role as Role;
  const router = useRouter();
  const pathname = usePathname();

  const canCreate = [
    Role.SUPER_ADMIN, Role.PAYROLL_ADMINISTRATOR, Role.PAYROLL_ANALYST,
  ].includes(userRole);

  const isDivisionRole = userRole === Role.DIVISION_HEAD;
  const isDivisionErRole = userRole === Role.DIVISION_ER;

  const [activeTab, setActiveTab] = useState<"cycles" | "attendance">("cycles");

  const [cycles, setCycles] = useState<PayrollCycle[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [subdivisions, setSubdivisions] = useState<SubdivisionOption[]>([]);

  // Division / subdivision filter (non-division roles)
  const [selectedDivisionId, setSelectedDivisionId] = useState("");
  const [selectedSubdivisionCode, setSelectedSubdivisionCode] = useState("");

  // Attendance view state
  const [attCycleId, setAttCycleId] = useState("");
  const [attRows, setAttRows] = useState<PayrollAttendance[]>([]);
  const [attLoading, setAttLoading] = useState(false);

  // Bank document viewer state
  type BankDoc = { id: string; documentType: string; fileKey: string; uploadedAt: string };
  const [bankDocEmployee, setBankDocEmployee] = useState<{ name: string; employeeNo: string } | null>(null);
  const [bankDocs, setBankDocs] = useState<BankDoc[]>([]);
  const [bankDocOpen, setBankDocOpen] = useState(false);
  const [bankDocLoading, setBankDocLoading] = useState(false);
  const [docViewLoading, setDocViewLoading] = useState<Record<string, boolean>>({});

  const handleViewBankDoc = async (fileKey: string) => {
    setDocViewLoading((prev) => ({ ...prev, [fileKey]: true }));
    let objectUrl: string | null = null;
    try {
      objectUrl = await viewDocumentByKey(fileKey);
      window.open(objectUrl, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Failed to open document");
    } finally {
      setDocViewLoading((prev) => ({ ...prev, [fileKey]: false }));
      if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl!), 60_000);
    }
  };

  const openBankDocs = async (row: PayrollAttendance) => {
    setBankDocLoading(true);
    setBankDocEmployee({ name: row.employee?.fullName || row.employeeId, employeeNo: row.employee?.employeeNo || "" });
    setBankDocs([]);
    setBankDocOpen(true);
    try {
      // Use documents already embedded in the row if available (new backend),
      // otherwise fall back to fetching them from the API.
      let docs: BankDoc[] = (row.employee?.documents ?? []);

      if (docs.length === 0) {
        const res = await getEmployeeDocumentsById(row.employeeId);
        docs = (res?.data || []).filter(
          (d) => d.documentType === "BS" || d.documentType === "BP" || d.documentType === "BD",
        );
      }

      setBankDocs(docs);
    } catch {
      toast.error("Failed to load bank documents");
      setBankDocOpen(false);
    } finally {
      setBankDocLoading(false);
    }
  };

  // Attendance edit state (Analyst) — only allowed while cycle is still in PAYROLL_PROCESSING
  const attCycleStatus = cycles.find((c) => c.id === attCycleId)?.status;
  const canEditAtt = (userRole === Role.PAYROLL_ANALYST || userRole === Role.SUPER_ADMIN) && attCycleStatus === "PAYROLL_PROCESSING";
  type AttEdit = { noPayDays: string; otHours: string; doubleOtHours: string; phDays: string; edpDays: string; daysPresent: string; daysAbsent: string; lateDeductionAmount: string; earlyMinutes: string; mercantileDays: string; poyaDays: string; offDaysWorked: string; leavePaid: string; leaveUnpaid: string; loanDeduction: string; incentiveAmount: string; variableAllowanceAmount: string; conveyanceAllowanceAmount: string; balanceAnnualLeaveDays: string; earnedLeaveDays: string; stampDutyOverride: string; salaryAdjustmentArrears: string; noPayArrears: string };
  const [attEdits, setAttEdits] = useState<Record<string, AttEdit>>({});
  const [savingRow, setSavingRow] = useState<string | null>(null);

  const getAttEdit = (row: PayrollAttendance): AttEdit =>
    attEdits[row.employeeId] ?? {
      noPayDays: String(row.noPayDays),
      otHours: String(row.otHours),
      doubleOtHours: String(row.doubleOtHours),
      phDays: String(row.phDays),
      edpDays: String(row.edpDays),
      daysPresent: String(row.daysPresent ?? ""),
      daysAbsent: String(row.daysAbsent ?? ""),
      lateDeductionAmount: String((row as any).lateDeductionAmount ?? ""),
      earlyMinutes: String(row.earlyMinutes ?? ""),
      mercantileDays: String(row.mercantileDays ?? ""),
      poyaDays: String(row.poyaDays ?? ""),
      offDaysWorked: String(row.offDaysWorked ?? ""),
      leavePaid: String(row.leavePaid ?? ""),
      leaveUnpaid: String(row.leaveUnpaid ?? ""),
      loanDeduction: String(row.loanDeduction ?? ""),
      incentiveAmount: String(row.incentiveAmount ?? ""),
      variableAllowanceAmount: String(row.variableAllowanceAmount ?? ""),
      conveyanceAllowanceAmount: String(row.conveyanceAllowanceAmount ?? ""),
      balanceAnnualLeaveDays: String((row as any).balanceAnnualLeaveDays ?? ""),
      earnedLeaveDays: String((row as any).earnedLeaveDays ?? ""),
      stampDutyOverride: (() => {
        if (row.stampDutyOverride != null) return String(row.stampDutyOverride);
        const basic = parseFloat(row.employee?.basicSalary || "0");
        const allowances = (row.employee?.allowances || []).reduce((s: number, a: { amount: string }) => s + parseFloat(a.amount || "0"), 0);
        const gross = basic + allowances + (row.incentiveAmount || 0) + (row.variableAllowanceAmount || 0) - (basic / 30) * row.noPayDays;
        return gross > 80 ? "0.8" : "0";
      })(),
      salaryAdjustmentArrears: String(row.salaryAdjustmentArrears ?? ""),
      noPayArrears: String(row.noPayArrears ?? ""),
    };

  const updateAttEdit = (row: PayrollAttendance, field: keyof AttEdit, value: string) =>
    setAttEdits((prev) => {
      const current = prev[row.employeeId] ?? getAttEdit(row);
      return { ...prev, [row.employeeId]: { ...current, [field]: value } };
    });

  const saveAttRow = async (row: PayrollAttendance) => {
    if (!attCycleId) return;
    const e = getAttEdit(row);
    setSavingRow(row.employeeId);
    try {
      await submitAttendance(attCycleId, [{
        employeeId: row.employeeId,
        noPayDays: Number(e.noPayDays) || 0,
        otHours: Number(e.otHours) || 0,
        doubleOtHours: Number(e.doubleOtHours) || 0,
        phDays: Number(e.phDays) || 0,
        edpDays: Number(e.edpDays) || 0,
        daysPresent: e.daysPresent !== "" ? Number(e.daysPresent) : undefined,
        daysAbsent: e.daysAbsent !== "" ? Number(e.daysAbsent) : undefined,
        lateDeductionAmount: e.lateDeductionAmount !== "" ? Number(e.lateDeductionAmount) : undefined,
        earlyMinutes: e.earlyMinutes !== "" ? Number(e.earlyMinutes) : undefined,
        mercantileDays: e.mercantileDays !== "" ? Number(e.mercantileDays) : undefined,
        poyaDays: e.poyaDays !== "" ? Number(e.poyaDays) : undefined,
        offDaysWorked: e.offDaysWorked !== "" ? Number(e.offDaysWorked) : undefined,
        leavePaid: e.leavePaid !== "" ? Number(e.leavePaid) : undefined,
        leaveUnpaid: e.leaveUnpaid !== "" ? Number(e.leaveUnpaid) : undefined,
        loanDeduction: e.loanDeduction !== "" ? Number(e.loanDeduction) : undefined,
        incentiveAmount: e.incentiveAmount !== "" ? Number(e.incentiveAmount) : undefined,
        variableAllowanceAmount: e.variableAllowanceAmount !== "" ? Number(e.variableAllowanceAmount) : undefined,
        conveyanceAllowanceAmount: e.conveyanceAllowanceAmount !== "" ? Number(e.conveyanceAllowanceAmount) : undefined,
        balanceAnnualLeaveDays: e.balanceAnnualLeaveDays !== "" ? Number(e.balanceAnnualLeaveDays) : undefined,
        earnedLeaveDays: e.earnedLeaveDays !== "" ? Number(e.earnedLeaveDays) : undefined,
        stampDutyOverride: e.stampDutyOverride !== "" ? Number(e.stampDutyOverride) : undefined,
        salaryAdjustmentArrears: e.salaryAdjustmentArrears !== "" ? Number(e.salaryAdjustmentArrears) : undefined,
        noPayArrears: e.noPayArrears !== "" ? Number(e.noPayArrears) : undefined,
      }]);
      toast.success("Attendance updated");
      // Clear edit state for this row and reload
      setAttEdits((prev) => { const next = { ...prev }; delete next[row.employeeId]; return next; });
      const res = await getAttendanceByCycle(attCycleId);
      setAttRows(res?.data || []);
    } catch {
      toast.error("Failed to save attendance");
    } finally {
      setSavingRow(null);
    }
  };

  const loadAttendanceView = useCallback(async (cycleId: string) => {
    if (!cycleId) return;
    setAttLoading(true);
    try {
      const res = await getAttendanceByCycle(cycleId);
      setAttRows(res?.data || []);
    } catch {
      toast.error("Failed to load attendance");
    } finally {
      setAttLoading(false);
    }
  }, []);

  const handleAttCycleChange = (id: string) => {
    setAttCycleId(id);
    loadAttendanceView(id);
  };

  // Schedule modal
  const [showCreate, setShowCreate] = useState(false);
  const [createSubdivision, setCreateSubdivision] = useState("");
  const [cycleStartDay, setCycleStartDay] = useState("");
  const [cycleEndDay, setCycleEndDay] = useState("");
  const [creating, setCreating] = useState(false);
  const [existingSchedule, setExistingSchedule] = useState<PayrollCycleSchedule | null>(null);
  const [scheduleModalHint, setScheduleModalHint] = useState<string | null>(null);

  // Manual cycle create modal
  const [showManualCreate, setShowManualCreate] = useState(false);
  const [manualMonth, setManualMonth] = useState("");
  const [manualYear, setManualYear] = useState(String(CURRENT_YEAR));
  const [manualSubdivision, setManualSubdivision] = useState("");
  const [manualStartDay, setManualStartDay] = useState("");
  const [manualEndDay, setManualEndDay] = useState("");
  const [manualCreating, setManualCreating] = useState(false);
  const [scheduleHint, setScheduleHint] = useState<string | null>(null);

  const handleManualSubdivisionChange = async (code: string) => {
    setManualSubdivision(code);
    setManualStartDay("");
    setManualEndDay("");
    setScheduleHint(null);
    if (!code) return;
    try {
      const res = await getPayrollCycleSchedule(code);
      if (res?.data?.cycleStartDay && res?.data?.cycleEndDay) {
        setManualStartDay(String(res.data.cycleStartDay));
        setManualEndDay(String(res.data.cycleEndDay));
        setScheduleHint(`Auto-filled from saved schedule (day ${res.data.cycleStartDay} → ${res.data.cycleEndDay})`);
      }
    } catch {
      // silently ignore — user can set manually
    }
  };

  const handleManualCreateCycle = async () => {
    const month = parseInt(manualMonth);
    const year = parseInt(manualYear);
    if (!manualMonth || isNaN(month)) return toast.error("Select a month");
    if (!manualYear || isNaN(year)) return toast.error("Select a year");
    if (!isDivisionRole && !manualSubdivision) return toast.error("Select a subdivision");
    if (!manualStartDay) return toast.error("Select a start day");
    if (!manualEndDay) return toast.error("Select an end day");
    const startDay = parseInt(manualStartDay);
    const endDay = parseInt(manualEndDay);
    setManualCreating(true);
    try {
      await createPayrollCycle(month, year, isDivisionRole ? undefined : manualSubdivision, startDay, endDay);
      toast.success(`Payroll cycle created for ${MONTHS[month - 1]} ${year}`);
      setShowManualCreate(false);
      setManualMonth("");
      setManualYear(String(CURRENT_YEAR));
      setManualSubdivision("");
      setManualStartDay("");
      setManualEndDay("");
      fetchCycles();
    } catch (e: any) {
      toast.error(e?.message || "Failed to create payroll cycle");
    } finally {
      setManualCreating(false);
    }
  };

  // Reject modal
  const [rejectTarget, setRejectTarget] = useState<PayrollCycle | null>(null);
  const [rejectComment, setRejectComment] = useState("");
  const [rejecting, setRejecting] = useState(false);

  // Edit pay period modal (Analyst only, Draft cycles)
  const [editPeriodTarget, setEditPeriodTarget] = useState<PayrollCycle | null>(null);
  const [editStartDate, setEditStartDate] = useState("");
  const [editEndDate, setEditEndDate] = useState("");
  const [savingPeriod, setSavingPeriod] = useState(false);

  const openEditPeriod = (cycle: PayrollCycle) => {
    setEditPeriodTarget(cycle);
    setEditStartDate(cycle.startDate ? cycle.startDate.slice(0, 10) : "");
    setEditEndDate(cycle.endDate ? cycle.endDate.slice(0, 10) : "");
  };

  const handleSavePayPeriod = async () => {
    if (!editPeriodTarget) return;
    if (!editStartDate || !editEndDate) return toast.error("Both dates are required");
    setSavingPeriod(true);
    try {
      await updatePayPeriod(
        editPeriodTarget.id,
        new Date(editStartDate).toISOString(),
        new Date(editEndDate).toISOString(),
      );
      toast.success("Pay period updated");
      setEditPeriodTarget(null);
      fetchCycles();
    } catch (e: any) {
      toast.error(e?.message || "Failed to update pay period");
    } finally {
      setSavingPeriod(false);
    }
  };

  // Approval trail modal
  const [trailCycle, setTrailCycle] = useState<PayrollCycle | null>(null);
  const [approvals, setApprovals] = useState<PayrollApproval[]>([]);
  const [trailLoading, setTrailLoading] = useState(false);

  const divisionSubdivisionCode =
    isDivisionRole
      ? (auth?.user?.getDivisionDetails?.[0]?.subdivisions?.[0]?.lobCode as string | undefined)
      : undefined;

  const activeSubdivisionCode = isDivisionRole ? divisionSubdivisionCode : selectedSubdivisionCode;

  const fetchCycles = useCallback(async () => {
    if (!activeSubdivisionCode) {
      setCycles([]);
      return;
    }
    setLoading(true);
    try {
      const res = await listPayrollCycles({
        limit: 50,
        subdivisionCode: activeSubdivisionCode,
      });
      if (res?.data) setCycles(res.data.items || []);
    } catch {
      toast.error("Failed to load payroll cycles");
    } finally {
      setLoading(false);
    }
  }, [activeSubdivisionCode]);

  useEffect(() => { fetchCycles(); }, [fetchCycles]);

  useEffect(() => {
    getPayrollSubdivisions()
      .then((res) => { if (res?.data) setSubdivisions(res.data); })
      .catch(() => { });
  }, []);

  // Auto-fill division & subdivision for DIVISION_ER from their auth profile
  useEffect(() => {
    if (!isDivisionErRole || subdivisions.length === 0) return;
    const lobCode = auth?.user?.getDivisionDetails?.[0]?.subdivisions?.[0]?.lobCode as string | undefined;
    if (!lobCode) return;
    const matched = subdivisions.find((s) => s.lobCode === lobCode);
    if (matched?.divisionId) {
      setSelectedDivisionId(matched.divisionId);
      setSelectedSubdivisionCode(lobCode);
    }
  }, [isDivisionErRole, subdivisions, auth?.user?.getDivisionDetails]);

  const fetchAndApplySchedule = async (code?: string): Promise<boolean> => {
    try {
      const res = await getPayrollCycleSchedule(code);
      if (res?.data && res.data.cycleStartDay && res.data.cycleEndDay) {
        setExistingSchedule(res.data);
        setCycleStartDay(String(res.data.cycleStartDay));
        setCycleEndDay(String(res.data.cycleEndDay));
        setScheduleModalHint(null);
        return true;
      } else {
        setExistingSchedule(null);
        setCycleStartDay("");
        setCycleEndDay("");
        return false;
      }
    } catch {
      setExistingSchedule(null);
      return false;
    }
  };

  /** Pre-fill schedule modal days from the most recently created cycle for this subdivision */
  const applyScheduleHintFromCycles = async (code?: string) => {
    // Fast path: check already-loaded cycles in state first
    const subdivCycles = cycles
      .filter((c) => {
        const match = code
          ? c.subdivisionCode === code || (c.subdivision as any)?.lobCode === code
          : true; // division role — all cycles belong to their subdivision
        return match && c.cycleStartDay != null && c.cycleEndDay != null;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    if (subdivCycles.length > 0) {
      const latest = subdivCycles[0];
      setCycleStartDay(String(latest.cycleStartDay!));
      setCycleEndDay(String(latest.cycleEndDay!));
      setScheduleModalHint(
        `Pre-filled from latest cycle (${MONTHS[latest.month - 1]} ${latest.year}). No saved schedule yet.`
      );
      return;
    }

    // Fallback: fetch from API for this specific subdivision (covers cases where cycles state is for a different subdivision)
    try {
      const res = await listPayrollCycles({ limit: 1, subdivisionCode: code });
      const items = res?.data?.items || [];
      const latest = items.find((c) => c.cycleStartDay != null && c.cycleEndDay != null);
      if (latest) {
        setCycleStartDay(String(latest.cycleStartDay!));
        setCycleEndDay(String(latest.cycleEndDay!));
        setScheduleModalHint(
          `Pre-filled from latest cycle (${MONTHS[latest.month - 1]} ${latest.year}). No saved schedule yet.`
        );
      }
    } catch {
      // silently ignore — user can set manually
    }
  };

  const handleOpenScheduleModal = async () => {
    setShowCreate(true);
    setScheduleModalHint(null);
    if (isDivisionRole) {
      const found = await fetchAndApplySchedule(undefined);
      if (!found) await applyScheduleHintFromCycles(undefined);
    }
    // For non-division roles, schedule is fetched when user selects a subdivision
  };

  const handleScheduleSubdivisionChange = async (code: string) => {
    setCreateSubdivision(code);
    setCycleStartDay("");
    setCycleEndDay("");
    setExistingSchedule(null);
    setScheduleModalHint(null);
    if (!code) return;
    const found = await fetchAndApplySchedule(code);
    if (!found) await applyScheduleHintFromCycles(code);
  };

  const handleSaveSchedule = async () => {
    if (!isDivisionRole && !createSubdivision) return toast.error("Select a subdivision");
    const startDay = parseInt(cycleStartDay);
    const endDay = parseInt(cycleEndDay);
    if (!cycleStartDay || isNaN(startDay) || startDay < 1 || startDay > 31) return toast.error("Enter a valid start day (1–31)");
    if (!cycleEndDay || isNaN(endDay) || endDay < 1 || endDay > 31) return toast.error("Enter a valid end day (1–31)");
    setCreating(true);
    try {
      await setPayrollCycleSchedule({
        cycleStartDay: startDay,
        cycleEndDay: endDay,
        subdivisionCode: isDivisionRole ? undefined : createSubdivision,
      });
      toast.success("Schedule saved — a cycle will be created automatically on the 1st of each month");
      setShowCreate(false);
      fetchCycles();
    } catch (e: any) {
      toast.error(e?.message || "Failed to save schedule");
    } finally {
      setCreating(false);
    }
  };

  const handleRemoveSchedule = async () => {
    setCreating(true);
    try {
      await removePayrollCycleSchedule(isDivisionRole ? undefined : createSubdivision || undefined);
      toast.success("Schedule removed");
      setShowCreate(false);
      setExistingSchedule(null);
      setCycleStartDay("");
      setCycleEndDay("");
    } catch (e: any) {
      toast.error(e?.message || "Failed to remove schedule");
    } finally {
      setCreating(false);
    }
  };

  const handleAdvance = async (cycle: PayrollCycle) => {
    setActionLoading(cycle.id + "_advance");
    try {
      await advancePayrollCycle(cycle.id, "APPROVED");
      toast.success("Cycle advanced to next stage");
      fetchCycles();
    } catch (e: any) {
      toast.error(e?.message || "Failed to advance cycle");
    } finally {
      setActionLoading(null);
    }
  };

  const handleMarkAsPaid = async (cycle: PayrollCycle) => {
    setActionLoading(cycle.id + "_paid");
    try {
      await markCycleAsPaid(cycle.id);
      toast.success("Cycle marked as Paid — employees will be notified");
      fetchCycles();
    } catch (e: any) {
      toast.error(e?.message || "Failed to mark as paid");
    } finally {
      setActionLoading(null);
    }
  };

  const handleRejectSubmit = async () => {
    if (!rejectTarget) return;
    if (!rejectComment.trim()) return toast.error("Comment is required for rejection");
    setRejecting(true);
    try {
      await advancePayrollCycle(rejectTarget.id, "REJECTED", rejectComment.trim());
      toast.success("Cycle sent back to Draft");
      setRejectTarget(null);
      setRejectComment("");
      fetchCycles();
    } catch (e: any) {
      toast.error(e?.message || "Failed to reject cycle");
    } finally {
      setRejecting(false);
    }
  };

  const handleViewTrail = async (cycle: PayrollCycle) => {
    setTrailCycle(cycle);
    setTrailLoading(true);
    setApprovals([]);
    try {
      const res = await getCycleApprovals(cycle.id);
      setApprovals(res?.data || []);
    } catch {
      toast.error("Failed to load approval trail");
    } finally {
      setTrailLoading(false);
    }
  };

  const canAdvance = (cycle: PayrollCycle) =>
    cycle.status !== "PAID" &&
    (STAGE_ADVANCE_ROLES[cycle.status] ?? []).includes(userRole);

  const canReject = (cycle: PayrollCycle) =>
    cycle.status !== "DRAFT" && cycle.status !== "PAID" &&
    (STAGE_ADVANCE_ROLES[cycle.status] ?? []).includes(userRole);

  const attCycle = cycles.find((c) => c.id === attCycleId);

  // Derived division list from subdivisions data
  const divisions = Array.from(
    new Map(
      subdivisions
        .filter((s) => s.division)
        .map((s) => [s.divisionId, { id: s.divisionId, name: s.division!.companyName, code: s.division!.productCode }])
    ).values()
  ).sort((a, b) => a.name.localeCompare(b.name));

  const filteredSubdivisions = selectedDivisionId
    ? subdivisions.filter((s) => s.divisionId === selectedDivisionId)
    : subdivisions;

  const handleDivisionChange = (divId: string) => {
    setSelectedDivisionId(divId);
    setSelectedSubdivisionCode("");
    setCycles([]);
    setAttCycleId("");
    setAttRows([]);
  };

  const handleSubdivisionChange = (code: string) => {
    setSelectedSubdivisionCode(code);
    setAttCycleId("");
    setAttRows([]);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Payroll Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">Review and approve monthly payroll cycles</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchCycles}>
            <RefreshCw className="h-4 w-4 mr-1" /> Refresh
          </Button>
          {canCreate && (
            <>
              <Button size="sm" variant="outline" onClick={() => { setManualMonth(""); setManualYear(String(CURRENT_YEAR)); setShowManualCreate(true); }}>
                <Plus className="h-4 w-4 mr-1" /> Create Cycle
              </Button>
              <Button size="sm" onClick={handleOpenScheduleModal}>
                <Plus className="h-4 w-4 mr-1" /> Set Payroll Schedule
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-5 bg-slate-100 rounded-lg p-1 w-fit">
        <button
          onClick={() => setActiveTab("cycles")}
          className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${activeTab === "cycles"
              ? "bg-white text-slate-800 shadow-sm"
              : "text-slate-500 hover:text-slate-700"
            }`}
        >
          <Calendar className="h-4 w-4" /> Payroll Cycles
        </button>
        <button
          onClick={() => setActiveTab("attendance")}
          className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${activeTab === "attendance"
              ? "bg-white text-slate-800 shadow-sm"
              : "text-slate-500 hover:text-slate-700"
            }`}
        >
          <ClipboardList className="h-4 w-4" /> Attendance Records
        </button>
      </div>

      {/* ── ATTENDANCE TAB ── */}
      {activeTab === "attendance" && (
        <div>
          {/* Division / Subdivision selector (non-division roles only) */}
          {!isDivisionRole && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 mb-4">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1">
                  <label className="text-sm font-medium text-slate-700 mb-1.5 block">Division</label>
                  <SearchableSelect
                    options={divisions.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` }))}
                    value={selectedDivisionId}
                    onValueChange={handleDivisionChange}
                    placeholder="Select a division"
                    disabled={isDivisionErRole}
                  />
                </div>
                <div className="flex-1">
                  <label className="text-sm font-medium text-slate-700 mb-1.5 block">Subdivision</label>
                  <SearchableSelect
                    options={filteredSubdivisions.map((s) => ({ value: s.lobCode, label: `${s.lobName} (${s.lobCode})` }))}
                    value={selectedSubdivisionCode}
                    onValueChange={handleSubdivisionChange}
                    placeholder={selectedDivisionId ? "Select a subdivision" : "Select a division first"}
                    disabled={!selectedDivisionId || isDivisionErRole}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Cycle selector */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 mb-6">
            <div className="flex flex-col gap-3">
              <div className="w-full max-w-md">
                <label className="text-sm font-medium text-slate-700 mb-1 block">Payroll Cycle</label>
                <SearchableSelect
                  options={cycles.map((c) => ({ value: c.id, label: `${MONTHS[c.month - 1]} ${c.year} · ${payPeriodLabel(c)} — ${STATUS_LABELS[c.status] || c.status} | ${c.subdivision?.lobCode ?? c.subdivisionCode}${c.subdivision?.lobName ? ` · ${c.subdivision.lobName}` : ""}` }))}
                  value={attCycleId}
                  onValueChange={handleAttCycleChange}
                  placeholder="Select a payroll cycle"
                  width="420px"
                />
              </div>
              {attCycle && (
                <div className="flex items-center gap-3 text-sm text-slate-500 flex-wrap">
                  <span>Subdivision: <span className="font-semibold text-slate-700">{attCycle.subdivision?.lobName || attCycle.subdivisionCode}</span></span>
                  {attCycle.startDate && attCycle.endDate && (
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      Pay period: <span className="font-semibold text-slate-700">{fmtDateShort(attCycle.startDate)} → {fmtDate(attCycle.endDate)}</span>
                    </span>
                  )}
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_BADGE[attCycle.status]}`}>
                    {STATUS_LABELS[attCycle.status]}
                  </span>
                  {attCycleId && (
                    <Button variant="outline" size="sm" onClick={() => loadAttendanceView(attCycleId)}>
                      <RefreshCw className="h-3 w-3 mr-1" /> Reload
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Attendance table (read-only) */}
          {attCycleId ? (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              {attLoading ? (
                <div className="p-12 text-center text-slate-400">Loading attendance records…</div>
              ) : attRows.length === 0 ? (
                <div className="p-12 text-center text-slate-400">
                  <ClipboardList className="h-8 w-8 mx-auto mb-2 opacity-40" />
                  No attendance records found for this cycle
                </div>
              ) : (
                <>
                  {/* Summary strip */}
                  <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center gap-6 text-xs text-slate-500">
                    <span><span className="font-semibold text-slate-700">{attRows.length}</span> employees</span>
                    <span>Total OT hrs: <span className="font-semibold text-slate-700">{attRows.reduce((s, r) => s + r.otHours, 0)}</span></span>
                    <span>Total no-pay days: <span className="font-semibold text-slate-700">{attRows.reduce((s, r) => s + r.noPayDays, 0)}</span></span>
                    {attRows.some((r) => r.loanDeduction) && (
                      <span>Total loan deductions: <span className="font-semibold text-slate-700">{attRows.reduce((s, r) => s + (r.loanDeduction ?? 0), 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}</span></span>
                    )}
                  </div>

                  <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-420px)]">
                    <table className="text-sm border-collapse w-full">
                      <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10">
                        {/* Column group headers */}
                        <tr className="border-b border-slate-200">
                          <th colSpan={3} className="px-3 py-1.5 text-left text-[10px] font-semibold text-slate-400 uppercase tracking-wide bg-slate-50 border-r border-slate-200">Employee</th>
                          <th colSpan={3} className="px-3 py-1.5 text-left text-[10px] font-semibold text-slate-400 uppercase tracking-wide bg-slate-50 border-r border-slate-200">Master Data</th>
                          <th colSpan={5} className="px-3 py-1.5 text-left text-[10px] font-semibold text-slate-400 uppercase tracking-wide bg-slate-50 border-r border-slate-200">Bank Details</th>
                          <th colSpan={8} className="px-3 py-1.5 text-left text-[10px] font-semibold text-slate-400 uppercase tracking-wide bg-slate-50 border-r border-slate-200">Attendance (submitted by division)</th>
                          <th colSpan={7} className="px-3 py-1.5 text-left text-[10px] font-semibold text-slate-400 uppercase tracking-wide bg-slate-50">Deductions / Extras</th>
                          {canEditAtt && <th className="px-3 py-1.5 bg-slate-50" />}
                        </tr>
                        <tr>
                          {/* Employee */}
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">EPF</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">NIC / Passport</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50 border-r border-slate-200">Name</th>
                          {/* Master data */}
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">Basic Salary</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">Local/Expat</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">Designation</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50 border-r border-slate-200">DOJ</th>
                          {/* Bank details */}
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">Bank</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">Account No</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">Branch</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">Bank/Branch Code</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50 border-r border-slate-200">Bank Doc</th>
                          {/* Attendance */}
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">No Pay</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">OT Hrs</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">Dbl OT</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">Late Ded. Amount</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">Early (min)</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">Mercantile Days</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">Poya Days</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50 border-r border-slate-200">Off Days Worked</th>
                          {/* Deductions / extras */}
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">Loan Deduction</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">Incentive</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">Variable Allowance</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">Conveyance Allowance</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">
                            Bal. Annual Leave
                            <div className="text-[10px] font-normal normal-case text-slate-300 mt-0.5">days</div>
                          </th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">
                            Earned Leave Days
                            <div className="text-[10px] font-normal normal-case text-slate-300 mt-0.5">days</div>
                          </th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">
                            Stamp Duty
                          </th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">
                            Salary Adj. Arrears
                          </th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap bg-slate-50">
                            No Pay Arrears
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {attRows.map((row) => {
                          const e = getAttEdit(row);
                          const isSaving = savingRow === row.employeeId;
                          const isDirty = !!attEdits[row.employeeId];
                          return (
                          <tr key={row.id} className={`transition-colors ${isDirty ? "bg-amber-50" : "hover:bg-slate-50"}`}>
                            {/* Employee */}
                            <td className="px-3 py-2 text-slate-500 text-xs font-mono whitespace-nowrap">{row.employee?.employeeNo || "—"}</td>
                            <td className="px-3 py-2 text-slate-400 text-xs font-mono whitespace-nowrap">{row.employee?.nicOrPassport || "—"}</td>
                            <td className="px-3 py-2 font-medium text-slate-800 whitespace-nowrap border-r border-slate-100">{row.employee?.fullName || row.employeeId}</td>
                            {/* Master data */}
                            <td className="px-3 py-2 text-slate-700 text-xs whitespace-nowrap">
                              {row.employee?.basicSalary
                                ? parseFloat(row.employee.basicSalary).toLocaleString("en-US", { minimumFractionDigits: 2 })
                                : "—"}
                            </td>
                            <td className="px-3 py-2 text-xs whitespace-nowrap">
                              {row.employee?.isExpat
                                ? <span className="text-blue-600 font-medium">Expat</span>
                                : <span className="text-slate-600">Local</span>}
                            </td>
                            <td className="px-3 py-2 text-slate-600 text-xs whitespace-nowrap">{(row.employee as any)?.designation?.title || "—"}</td>
                            <td className="px-3 py-2 text-slate-500 text-xs whitespace-nowrap border-r border-slate-100">
                              {row.employee?.commencementDate
                                ? new Date(row.employee.commencementDate).toLocaleDateString("en-GB")
                                : "—"}
                            </td>
                            {/* Bank details */}
                            <td className="px-3 py-2 text-slate-700 text-xs whitespace-nowrap">{row.employee?.bankName || <span className="text-slate-300">—</span>}</td>
                            <td className="px-3 py-2 text-slate-700 text-xs font-mono whitespace-nowrap">{row.employee?.bankAccountNumber || <span className="text-slate-300">—</span>}</td>
                            <td className="px-3 py-2 text-slate-500 text-xs whitespace-nowrap">{row.employee?.bankBranch || <span className="text-slate-300">—</span>}</td>
                            <td className="px-3 py-2 text-slate-500 text-xs whitespace-nowrap font-mono">
                              {row.employee?.bankCode || row.employee?.branchCode
                                ? `${row.employee?.bankCode || ""}${row.employee?.branchCode ? ` / ${row.employee.branchCode}` : ""}`
                                : <span className="text-slate-300">—</span>}
                            </td>
                            <td className="px-3 py-2 border-r border-slate-100">
                              <button
                                type="button"
                                onClick={() => openBankDocs(row)}
                                className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium"
                              >
                                <FileDown className="h-3.5 w-3.5" /> View
                              </button>
                            </td>
                            {/* Attendance — editable for PAYROLL_ANALYST */}
                            {canEditAtt ? (
                              <>
                                {(["noPayDays","otHours","doubleOtHours","lateDeductionAmount","earlyMinutes","mercantileDays","poyaDays","offDaysWorked"] as (keyof AttEdit)[]).map((field, i) => (
                                  <td key={field} className={`px-1 py-1 ${i === 7 ? "border-r border-slate-100" : ""}`}>
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.5"
                                      value={e[field]}
                                      onChange={(ev) => updateAttEdit(row, field, ev.target.value)}
                                      className="w-16 h-7 text-xs text-center border border-slate-200 rounded px-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
                                    />
                                  </td>
                                ))}
                                <td className="px-1 py-1">
                                  <input type="number" min="0" step="0.01" value={e.loanDeduction} onChange={(ev) => updateAttEdit(row, "loanDeduction", ev.target.value)} className="w-20 h-7 text-xs text-center border border-slate-200 rounded px-1 focus:outline-none focus:ring-1 focus:ring-blue-400" />
                                </td>
                                <td className="px-1 py-1">
                                  {(() => {
                                    const fixedIncentive = ((row.employee as any)?.variablePays ?? []).filter((v: any) => v.variableType === "INCENTIVE").reduce((s: number, v: any) => s + parseFloat(v.amount ?? "0"), 0);
                                    const fromMasterDB = fixedIncentive > 0;
                                    return fromMasterDB ? (
                                      <input type="number" readOnly value={fixedIncentive} title="Set in employee master data — edit there to change" className="w-20 h-7 text-xs text-center border border-slate-200 rounded px-1 bg-slate-100 text-slate-400 cursor-not-allowed" />
                                    ) : (
                                      <input type="number" min="0" step="0.01" value={e.incentiveAmount} onChange={(ev) => updateAttEdit(row, "incentiveAmount", ev.target.value)} title="This is shared by the division" className="w-20 h-7 text-xs text-center border border-slate-200 rounded px-1 focus:outline-none focus:ring-1 focus:ring-blue-400" />
                                    );
                                  })()}
                                </td>
                                <td className="px-1 py-1">
                                  {(() => {
                                    const fixedVariablePays = ((row.employee as any)?.variablePays ?? []).filter((v: any) => v.variableType !== "INCENTIVE");
                                    const fixedVarAmount = fixedVariablePays.reduce((s: number, v: any) => s + parseFloat(v.amount ?? "0"), 0);
                                    const effectiveVarAmount = fixedVarAmount > 0 ? fixedVarAmount : Number(e.variableAllowanceAmount || 0);
                                    const varTypeLabel = fixedVariablePays.map((v: any) => v.variableType).join(", ");
                                    const otherAllowances = ((row.employee as any)?.allowances ?? []).filter((a: any) => !a.allowanceType.toLowerCase().includes("conveyance"));
                                    const otherAllowanceAmount = otherAllowances.reduce((s: number, a: any) => s + parseFloat(a.amount ?? "0"), 0);
                                    const otherAllowanceLabel = otherAllowances.map((a: any) => a.allowanceType).join(", ");
                                    return (
                                      <div className="flex flex-col gap-1 items-center">
                                        <div className="flex flex-col gap-0.5 items-center">
                                          <input type="number" readOnly value={effectiveVarAmount || ""} title="Variable pay from master data" className="w-20 h-7 text-xs text-center border border-slate-200 rounded px-1 bg-slate-100 text-slate-400 cursor-not-allowed" />
                                          {varTypeLabel && <span className="text-[10px] text-slate-400 text-center leading-tight">{varTypeLabel}</span>}
                                        </div>
                                        {otherAllowanceAmount > 0 && (
                                          <div className="flex flex-col gap-0.5 items-center border-t border-slate-100 pt-0.5 w-full">
                                            <input type="number" readOnly value={otherAllowanceAmount} title="allowances from master data" className="w-20 h-7 text-xs text-center border border-slate-200 rounded px-1 bg-slate-50 text-blue-400 cursor-not-allowed" />
                                            {otherAllowanceLabel && <span className="text-[10px] text-blue-400 text-center leading-tight">{otherAllowanceLabel}</span>}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })()}
                                </td>
                                <td className="px-1 py-1">
                                  {(() => {
                                    const fixedConveyance = ((row.employee as any)?.allowances ?? []).filter((a: any) => a.allowanceType.toLowerCase().includes("conveyance")).reduce((s: number, a: any) => s + parseFloat(a.amount ?? "0"), 0);
                                    const fromMasterDB = fixedConveyance > 0;
                                    return fromMasterDB ? (
                                      <input type="number" readOnly value={fixedConveyance} title="Set in employee master data — edit there to change" className="w-20 h-7 text-xs text-center border border-slate-200 rounded px-1 bg-slate-100 text-slate-400 cursor-not-allowed" />
                                    ) : (
                                      <input type="number" min="0" step="0.01" value={e.conveyanceAllowanceAmount} onChange={(ev) => updateAttEdit(row, "conveyanceAllowanceAmount", ev.target.value)} title="This is shared by the division" className="w-20 h-7 text-xs text-center border border-slate-200 rounded px-1 focus:outline-none focus:ring-1 focus:ring-blue-400" />
                                    );
                                  })()}
                                </td>
                                <td className="px-1 py-1">
                                  <input type="number" min="0" step="0.5" value={e.balanceAnnualLeaveDays} onChange={(ev) => updateAttEdit(row, "balanceAnnualLeaveDays", ev.target.value)} className="w-16 h-7 text-xs text-center border border-slate-200 rounded px-1 focus:outline-none focus:ring-1 focus:ring-blue-400" />
                                </td>
                                <td className="px-1 py-1">
                                  <input type="number" min="0" step="0.5" value={e.earnedLeaveDays} onChange={(ev) => updateAttEdit(row, "earnedLeaveDays", ev.target.value)} className="w-16 h-7 text-xs text-center border border-slate-200 rounded px-1 focus:outline-none focus:ring-1 focus:ring-blue-400" />
                                </td>
                                <td className="px-1 py-1">
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={e.stampDutyOverride}
                                    onChange={(ev) => updateAttEdit(row, "stampDutyOverride", ev.target.value)}
                                    className="w-16 h-7 text-xs text-center border border-slate-200 rounded px-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
                                  />
                                </td>
                                <td className="px-1 py-1">
                                  <input type="number" min="0" step="0.01" value={e.salaryAdjustmentArrears} onChange={(ev) => updateAttEdit(row, "salaryAdjustmentArrears", ev.target.value)} className="w-20 h-7 text-xs text-center border border-slate-200 rounded px-1 focus:outline-none focus:ring-1 focus:ring-blue-400" />
                                </td>
                                <td className="px-1 py-1">
                                  <input type="number" min="0" step="0.01" value={e.noPayArrears} onChange={(ev) => updateAttEdit(row, "noPayArrears", ev.target.value)} className="w-20 h-7 text-xs text-center border border-slate-200 rounded px-1 focus:outline-none focus:ring-1 focus:ring-blue-400" />
                                </td>
                                <td className="px-2 py-1">
                                  <button
                                    type="button"
                                    disabled={isSaving || !isDirty}
                                    onClick={() => saveAttRow(row)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                                  >
                                    {isSaving ? "Saving…" : "Save"}
                                  </button>
                                </td>
                              </>
                            ) : (
                              <>
                                <td className="px-3 py-2 text-slate-700 text-center">{row.noPayDays}</td>
                                <td className="px-3 py-2 text-slate-700 text-center">{row.otHours}</td>
                                <td className="px-3 py-2 text-slate-700 text-center">{row.doubleOtHours}</td>
                                <td className="px-3 py-2 text-slate-500 text-center">{(row as any).lateDeductionAmount ?? "—"}</td>
                                <td className="px-3 py-2 text-slate-500 text-center">{row.earlyMinutes ?? "—"}</td>
                                <td className="px-3 py-2 text-slate-500 text-center">{row.mercantileDays ?? "—"}</td>
                                <td className="px-3 py-2 text-slate-500 text-center">{row.poyaDays ?? "—"}</td>
                                <td className="px-3 py-2 text-slate-500 text-center border-r border-slate-100">{row.offDaysWorked ?? "—"}</td>
                                <td className="px-3 py-2 text-center">
                                  {row.loanDeduction
                                    ? <span className="text-red-600 text-xs font-medium">{Number(row.loanDeduction).toLocaleString("en-US", { minimumFractionDigits: 2 })}</span>
                                    : <span className="text-slate-300">—</span>}
                                </td>
                                <td className="px-3 py-2 text-center">
                                  {(() => {
                                    const fixedIncentive = ((row.employee as any)?.variablePays ?? []).filter((v: any) => v.variableType === "INCENTIVE").reduce((s: number, v: any) => s + parseFloat(v.amount ?? "0"), 0);
                                    const effective = fixedIncentive > 0 ? fixedIncentive : (row.incentiveAmount ?? 0);
                                    return effective > 0
                                      ? <span className="text-green-600 text-xs font-medium">{effective.toLocaleString("en-US", { minimumFractionDigits: 2 })}</span>
                                      : <span className="text-slate-300">—</span>;
                                  })()}
                                </td>
                                <td className="px-3 py-2 text-center">
                                  {(() => {
                                    const fixedVariablePays = ((row.employee as any)?.variablePays ?? []).filter((v: any) => v.variableType !== "INCENTIVE");
                                    const fixedVarAmount = fixedVariablePays.reduce((s: number, v: any) => s + parseFloat(v.amount ?? "0"), 0);
                                    const effectiveVarAmount = fixedVarAmount > 0 ? fixedVarAmount : (row.variableAllowanceAmount ?? 0);
                                    const varTypeLabel = fixedVariablePays.map((v: any) => v.variableType).join(", ");
                                    const otherAllowances = ((row.employee as any)?.allowances ?? []).filter((a: any) => !a.allowanceType.toLowerCase().includes("conveyance"));
                                    const otherAllowanceAmount = otherAllowances.reduce((s: number, a: any) => s + parseFloat(a.amount ?? "0"), 0);
                                    const otherAllowanceLabel = otherAllowances.map((a: any) => a.allowanceType).join(", ");
                                    const hasAny = effectiveVarAmount > 0 || otherAllowanceAmount > 0;
                                    return hasAny ? (
                                      <div className="flex flex-col gap-0.5 items-center">
                                        {effectiveVarAmount > 0 && (
                                          <>
                                            <span className="text-green-600 text-xs font-medium">{Number(effectiveVarAmount).toLocaleString("en-US", { minimumFractionDigits: 2 })}</span>
                                            {varTypeLabel && <span className="text-[10px] text-slate-400 leading-tight">{varTypeLabel}</span>}
                                          </>
                                        )}
                                        {otherAllowanceAmount > 0 && (
                                          <div className={`flex flex-col items-center ${effectiveVarAmount > 0 ? "border-t border-slate-100 pt-0.5 mt-0.5 w-full" : ""}`}>
                                            <span className="text-blue-600 text-xs font-medium">{Number(otherAllowanceAmount).toLocaleString("en-US", { minimumFractionDigits: 2 })}</span>
                                            {otherAllowanceLabel && <span className="text-[10px] text-blue-400 leading-tight">{otherAllowanceLabel}</span>}
                                          </div>
                                        )}
                                      </div>
                                    ) : (
                                      <span className="text-slate-300">—</span>
                                    );
                                  })()}
                                </td>
                                <td className="px-3 py-2 text-center">
                                  {(() => {
                                    const fixedConveyance = ((row.employee as any)?.allowances ?? []).filter((a: any) => a.allowanceType.toLowerCase().includes("conveyance")).reduce((s: number, a: any) => s + parseFloat(a.amount ?? "0"), 0);
                                    const effective = fixedConveyance > 0 ? fixedConveyance : (row.conveyanceAllowanceAmount ?? 0);
                                    return effective > 0
                                      ? <span className="text-green-600 text-xs font-medium">{effective.toLocaleString("en-US", { minimumFractionDigits: 2 })}</span>
                                      : <span className="text-slate-300">—</span>;
                                  })()}
                                </td>
                                <td className="px-3 py-2 text-slate-500 text-center">{(row as any).balanceAnnualLeaveDays ?? <span className="text-slate-300">—</span>}</td>
                                <td className="px-3 py-2 text-slate-500 text-center">{(row as any).earnedLeaveDays ?? <span className="text-slate-300">—</span>}</td>
                                <td className="px-3 py-2 text-center text-xs">
                                  {(() => {
                                    if (row.stampDutyOverride != null) {
                                      return row.stampDutyOverride > 0
                                        ? <span className="text-red-500 font-medium">{row.stampDutyOverride.toFixed(2)}</span>
                                        : <span className="text-slate-300">0.00</span>;
                                    }
                                    const basic = parseFloat(row.employee?.basicSalary || "0");
                                    const allowances = (row.employee?.allowances || []).reduce((s: number, a: { amount: string }) => s + parseFloat(a.amount || "0"), 0);
                                    const gross = basic + allowances + (row.incentiveAmount || 0) + (row.variableAllowanceAmount || 0) - (basic / 30) * row.noPayDays;
                                    return gross > 80
                                      ? <span className="text-red-500 font-medium">0.80</span>
                                      : <span className="text-slate-300">0.00</span>;
                                  })()}
                                </td>
                                <td className="px-3 py-2 text-center">
                                  {row.salaryAdjustmentArrears
                                    ? <span className="text-green-600 text-xs font-medium">{Number(row.salaryAdjustmentArrears).toLocaleString("en-US", { minimumFractionDigits: 2 })}</span>
                                    : <span className="text-slate-300">—</span>}
                                </td>
                                <td className="px-3 py-2 text-center">
                                  {row.noPayArrears
                                    ? <span className="text-amber-600 text-xs font-medium">{Number(row.noPayArrears).toLocaleString("en-US", { minimumFractionDigits: 2 })}</span>
                                    : <span className="text-slate-300">—</span>}
                                </td>
                              </>
                            )}
                          </tr>
                        );})}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-12 text-center text-slate-400">
              {!activeSubdivisionCode
                ? "Select a division and subdivision to get started"
                : "Select a payroll cycle above to view attendance records"}
            </div>
          )}
        </div>
      )}

      {/* ── CYCLES TAB ── */}
      {activeTab === "cycles" && <>

        {/* Division / Subdivision selector (non-division roles only) */}
        {!isDivisionRole && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 mb-5">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <label className="text-sm font-medium text-slate-700 mb-1.5 block">Division</label>
                <SearchableSelect
                  options={divisions.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` }))}
                  value={selectedDivisionId}
                  onValueChange={handleDivisionChange}
                  placeholder="Select a division"
                  disabled={isDivisionErRole}
                />
              </div>
              <div className="flex-1">
                <label className="text-sm font-medium text-slate-700 mb-1.5 block">Subdivision</label>
                <SearchableSelect
                  options={filteredSubdivisions.map((s) => ({ value: s.lobCode, label: `${s.lobName} (${s.lobCode})` }))}
                  value={selectedSubdivisionCode}
                  onValueChange={handleSubdivisionChange}
                  placeholder={selectedDivisionId ? "Select a subdivision" : "Select a division first"}
                  disabled={!selectedDivisionId || isDivisionErRole}
                />
              </div>
            </div>
          </div>
        )}

        {/* Stage legend */}
        <div className="flex flex-wrap gap-2 mb-5">
          {Object.entries(STATUS_LABELS).map(([key, label]) => (
            <span key={key} className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_BADGE[key]}`}>
              {label}
            </span>
          ))}
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                {["Month", "Year", "Pay Period", "Subdivision", "Status", "Created", "Actions"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 7 }).map((__, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-slate-200 rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : cycles.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                    <Calendar className="h-8 w-8 mx-auto mb-2 opacity-40" />
                    {isDivisionRole && !divisionSubdivisionCode
                      ? "You are not assigned to any subdivision."
                      : !activeSubdivisionCode
                      ? "Select a division and subdivision to view payroll cycles."
                      : "No payroll cycles found for this subdivision."}
                  </td>
                </tr>
              ) : (
                cycles.map((cycle) => (
                  <tr key={cycle.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 font-medium text-slate-800">{MONTHS[cycle.month - 1]}</td>
                    <td className="px-4 py-3 text-slate-600">{cycle.year}</td>
                    <td className="px-4 py-3 text-slate-600 text-xs whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {cycle.startDate && cycle.endDate
                          ? <>{fmtDateShort(cycle.startDate)} → {fmtDate(cycle.endDate)}</>
                          : <span className="text-slate-400">—</span>}
                        {userRole === Role.PAYROLL_ANALYST && cycle.status === "DRAFT" && (
                          <button
                            onClick={() => openEditPeriod(cycle)}
                            className="text-slate-400 hover:text-blue-600 transition-colors"
                            title="Edit pay period"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-700 text-sm">{cycle.subdivision?.lobName || cycle.subdivisionCode}</div>
                      <div className="text-xs text-slate-400">{cycle.subdivisionCode}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_BADGE[cycle.status] || ""}`}>
                        {STATUS_LABELS[cycle.status] || cycle.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(cycle.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2 items-center flex-wrap">
                        {/* View button */}
                        <button
                          onClick={() => router.push(`${pathname}/${cycle.id}`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-medium transition-colors"
                        >
                          <Eye className="h-3.5 w-3.5" /> View
                        </button>

                        {/* Review button — only for users who can act on this stage */}
                        {(canAdvance(cycle) || canReject(cycle)) && cycle.status !== "PAID" && (
                          <button
                            onClick={() => router.push(`${pathname}/${cycle.id}`)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-green-50 text-green-700 hover:bg-green-100 text-xs font-medium transition-colors"
                          >
                            <CheckCircle className="h-3.5 w-3.5" /> Review
                          </button>
                        )}

                        {/* Mark as Paid button — Finance team only, for APPROVED cycles */}
                        {cycle.status === "APPROVED" && MARK_PAID_ROLES.includes(userRole) && (
                          <button
                            onClick={() => handleMarkAsPaid(cycle)}
                            disabled={actionLoading === cycle.id + "_paid"}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-50 text-teal-700 hover:bg-teal-100 text-xs font-medium transition-colors disabled:opacity-50"
                          >
                            {actionLoading === cycle.id + "_paid"
                              ? <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                              : <CreditCard className="h-3.5 w-3.5" />}
                            Mark as Paid
                          </button>
                        )}

                        {/* Paid indicator */}
                        {cycle.status === "PAID" && (
                          <span className="text-xs text-teal-600 font-medium flex items-center gap-1">
                            <CheckCircle className="h-3 w-3" /> Paid
                          </span>
                        )}

                        {/* View approval trail */}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleViewTrail(cycle)}
                          className="text-slate-500 hover:text-slate-700"
                        >
                          <History className="h-3 w-3 mr-1" /> Trail
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </>}

      {/* Payroll Schedule Modal */}
      <Dialog open={showCreate} onOpenChange={(open) => { setShowCreate(open); if (!open) { setCreateSubdivision(""); setExistingSchedule(null); setCycleStartDay(""); setCycleEndDay(""); setScheduleModalHint(null); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Payroll Cycle Schedule</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {existingSchedule && (
              <div className="rounded-md bg-blue-50 border border-blue-200 px-3 py-2 text-xs text-blue-700">
                Active schedule: day <span className="font-semibold">{existingSchedule.cycleStartDay}</span> → day <span className="font-semibold">{existingSchedule.cycleEndDay}</span> (repeats every month)
              </div>
            )}

            <div>
              <label className="text-sm font-medium text-slate-700 mb-1.5 block">Subdivision</label>
              {isDivisionRole ? (
                <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                  {divisionSubdivisionCode
                    ? (subdivisions.find((s) => s.lobCode === divisionSubdivisionCode)?.lobName ?? divisionSubdivisionCode)
                    : "No subdivision assigned"}
                  <span className="ml-auto text-xs text-slate-400">{divisionSubdivisionCode}</span>
                </div>
              ) : (
                <SearchableSelect
                  options={subdivisions.map((s) => ({ value: s.lobCode, label: `${s.lobName} (${s.lobCode})` }))}
                  value={createSubdivision}
                  onValueChange={handleScheduleSubdivisionChange}
                  placeholder="Select subdivision"
                />
              )}
            </div>

            <div className="flex gap-4">
              <div className="flex-1">
                <label className="text-sm font-medium text-slate-700 mb-1.5 block">Start Day</label>
                <SearchableSelect
                  options={Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
                  value={cycleStartDay}
                  onValueChange={setCycleStartDay}
                  placeholder="Select day"
                  width="120px"
                />
              </div>
              <div className="flex-1">
                <label className="text-sm font-medium text-slate-700 mb-1.5 block">End Day</label>
                <SearchableSelect
                  options={Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
                  value={cycleEndDay}
                  onValueChange={setCycleEndDay}
                  placeholder="Select day"
                  width="120px"
                />
              </div>
            </div>

            {scheduleModalHint && (
              <p className="text-xs text-amber-600">{scheduleModalHint}</p>
            )}

            {cycleStartDay && cycleEndDay ? (() => {
              const now = new Date();
              const m = now.getMonth() + 1;
              const y = now.getFullYear();
              const sd = parseInt(cycleStartDay);
              const ed = parseInt(cycleEndDay);
              const isOffCycle = sd > 1;
              const prevM = m === 1 ? 12 : m - 1;
              const prevY = m === 1 ? y - 1 : y;
              const exStart = isOffCycle ? new Date(prevY, prevM - 1, sd) : new Date(y, m - 1, 1);
              const exEnd   = isOffCycle ? new Date(y, m - 1, ed) : new Date(y, m, 0);
              return (
                <div className="rounded-md bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600 space-y-0.5">
                  <p>Day <span className="font-semibold">{sd}</span> → day <span className="font-semibold">{ed}</span>, repeated every month automatically.</p>
                  <p className="text-slate-500">
                    e.g. this month: <span className="font-semibold">{fmtDateShort(exStart.toISOString())} → {fmtDate(exEnd.toISOString())}</span>
                    {" "}({MONTHS[m - 1]} {y} payroll)
                  </p>
                </div>
              );
            })() : (
              <p className="text-xs text-slate-400">Select start and end day of the pay period.</p>
            )}
          </div>
          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
            {existingSchedule && (
              <Button variant="destructive" size="sm" onClick={handleRemoveSchedule} disabled={creating}>
                Remove Schedule
              </Button>
            )}
            <div className="flex gap-2 ml-auto">
              <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button onClick={handleSaveSchedule} disabled={creating}>
                {creating ? "Saving…" : existingSchedule ? "Update" : "Set Schedule"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual Create Cycle Modal */}
      <Dialog open={showManualCreate} onOpenChange={(open) => { setShowManualCreate(open); if (!open) { setManualMonth(""); setManualYear(String(CURRENT_YEAR)); setManualSubdivision(""); setManualStartDay(""); setManualEndDay(""); setScheduleHint(null); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Create Payroll Cycle</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-md bg-blue-50 border border-blue-200 px-3 py-2 text-xs text-blue-700">
              Manually create a payroll cycle for any month. If a cycle already exists for the selected month, it will not be duplicated.
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700 mb-1.5 block">Subdivision</label>
              {isDivisionRole ? (
                <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                  {divisionSubdivisionCode
                    ? (subdivisions.find((s) => s.lobCode === divisionSubdivisionCode)?.lobName ?? divisionSubdivisionCode)
                    : "No subdivision assigned"}
                  <span className="ml-auto text-xs text-slate-400">{divisionSubdivisionCode}</span>
                </div>
              ) : (
                <SearchableSelect
                  options={subdivisions.map((s) => ({ value: s.lobCode, label: `${s.lobName} (${s.lobCode})` }))}
                  value={manualSubdivision}
                  onValueChange={handleManualSubdivisionChange}
                  placeholder="Select subdivision"
                />
              )}
            </div>

            <div className="flex gap-4">
              <div className="flex-1">
                <label className="text-sm font-medium text-slate-700 mb-1.5 block">Month</label>
                <SearchableSelect
                  options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))}
                  value={manualMonth}
                  onValueChange={setManualMonth}
                  placeholder="Select month"
                  width="150px"
                />
              </div>
              <div className="flex-1">
                <label className="text-sm font-medium text-slate-700 mb-1.5 block">Year</label>
                <SearchableSelect
                  options={[CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1].map((y) => ({ value: String(y), label: String(y) }))}
                  value={manualYear}
                  onValueChange={setManualYear}
                  placeholder="Select year"
                  width="120px"
                />
              </div>
            </div>

            <div className="flex gap-4">
              <div className="flex-1">
                <label className="text-sm font-medium text-slate-700 mb-1.5 block">
                  Start Day
                </label>
                <SearchableSelect
                  options={Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
                  value={manualStartDay}
                  onValueChange={setManualStartDay}
                  placeholder="Start day"
                  width="120px"
                />
              </div>
              <div className="flex-1">
                <label className="text-sm font-medium text-slate-700 mb-1.5 block">
                  End Day
                </label>
                <SearchableSelect
                  options={Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
                  value={manualEndDay}
                  onValueChange={setManualEndDay}
                  placeholder="End day"
                  width="120px"
                />
              </div>
            </div>
            {scheduleHint ? (
              <p className="text-xs text-green-600">{scheduleHint}</p>
            ) : !manualStartDay && !manualEndDay ? (
              <p className="text-xs text-slate-400">Leave blank to use the subdivision&apos;s saved schedule.</p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowManualCreate(false)}>Cancel</Button>
            <Button onClick={handleManualCreateCycle} disabled={manualCreating}>
              {manualCreating ? "Creating…" : "Create Cycle"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Pay Period Modal */}
      <Dialog open={!!editPeriodTarget} onOpenChange={(open) => { if (!open) setEditPeriodTarget(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Edit Pay Period</DialogTitle>
          </DialogHeader>
          {editPeriodTarget && (
            <div className="space-y-4 py-2">
              <p className="text-sm text-slate-500">
                {MONTHS[editPeriodTarget.month - 1]} {editPeriodTarget.year} — {editPeriodTarget.subdivision?.lobName || editPeriodTarget.subdivisionCode}
              </p>
              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="text-sm font-medium text-slate-700 mb-1.5 block">Start Date</label>
                  <input
                    type="date"
                    value={editStartDate}
                    onChange={(e) => setEditStartDate(e.target.value)}
                    className="w-full h-9 rounded-md border border-slate-200 px-3 text-sm focus:outline-none focus:ring-1 focus:ring-blue-400"
                  />
                </div>
                <div className="flex-1">
                  <label className="text-sm font-medium text-slate-700 mb-1.5 block">End Date</label>
                  <input
                    type="date"
                    value={editEndDate}
                    onChange={(e) => setEditEndDate(e.target.value)}
                    className="w-full h-9 rounded-md border border-slate-200 px-3 text-sm focus:outline-none focus:ring-1 focus:ring-blue-400"
                  />
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditPeriodTarget(null)}>Cancel</Button>
            <Button onClick={handleSavePayPeriod} disabled={savingPeriod}>
              {savingPeriod ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Modal */}
      <Dialog open={!!rejectTarget} onOpenChange={() => setRejectTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-red-600">Reject Payroll Cycle</DialogTitle>
          </DialogHeader>
          {rejectTarget && (
            <div className="space-y-4">
              <p className="text-sm text-slate-600">
                Rejecting <span className="font-medium">{MONTHS[rejectTarget.month - 1]} {rejectTarget.year}</span> will send it back to <span className="font-medium">Draft</span>.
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
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={handleRejectSubmit}
              disabled={rejecting || !rejectComment.trim()}
            >
              {rejecting ? "Rejecting…" : "Reject Cycle"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Approval Trail Modal */}
      <Dialog open={!!trailCycle} onOpenChange={() => setTrailCycle(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Approval Trail — {trailCycle ? `${MONTHS[trailCycle.month - 1]} ${trailCycle.year}` : ""}
            </DialogTitle>
          </DialogHeader>
          <div className="py-2 max-h-[60vh] overflow-y-auto space-y-2">
            {trailLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="h-14 bg-slate-100 rounded animate-pulse" />
                ))}
              </div>
            ) : (
              <>
                {/* All actual approval records in chronological order */}
                {approvals.map((a) => (
                  <div
                    key={a.id}
                    className={`flex items-start gap-3 p-3 rounded-lg border ${a.action === "APPROVED"
                        ? "bg-green-50 border-green-100"
                        : "bg-red-50 border-red-100"
                      }`}
                  >
                    <div className={`mt-0.5 rounded-full p-1 shrink-0 ${a.action === "APPROVED" ? "bg-green-100" : "bg-red-100"}`}>
                      {a.action === "APPROVED"
                        ? <CheckCircle className="h-3.5 w-3.5 text-green-600" />
                        : <XCircle className="h-3.5 w-3.5 text-red-600" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                          {STATUS_LABELS[a.stage] || a.stage}
                        </span>
                        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${a.action === "APPROVED" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                          }`}>
                          {a.action}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        <span className="font-medium">{(a as any).actorName || "Unknown"}</span>
                        {(a as any).actorRole && (
                          <span className="ml-1 text-slate-400">· {(a as any).actorRole.replace(/_/g, " ")}</span>
                        )}
                      </p>
                      {a.comment && (
                        <p className="text-xs text-slate-500 mt-0.5 italic">"{a.comment}"</p>
                      )}
                      <p className="text-xs text-slate-400 mt-0.5">
                        {new Date(a.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}

                {/* All remaining pending approval stages */}
                {(["DRAFT", "ATTENDANCE_REVIEW", "PAYROLL_PROCESSING", "DIVISION_HEAD_REVIEW", "PAYROLL_HEAD_REVIEW", "SENIOR_MANAGER_REVIEW", "FINANCE_CONTROLLER_REVIEW", "CEO_REVIEW"] as const)
                  .filter((stage) => {
                    const STAGE_ORDER = ["DRAFT", "ATTENDANCE_REVIEW", "PAYROLL_PROCESSING", "DIVISION_HEAD_REVIEW", "PAYROLL_HEAD_REVIEW", "SENIOR_MANAGER_REVIEW", "FINANCE_CONTROLLER_REVIEW", "CEO_REVIEW", "APPROVED", "PAID"] as const;
                    // After a rejection the cycle resets — old approvals are invalidated.
                    // A stage counts as "done" only if it was approved AFTER the latest rejection.
                    const lastRejectionTime = approvals
                      .filter((a) => a.action === "REJECTED")
                      .reduce((max, a) => Math.max(max, new Date(a.createdAt).getTime()), 0);
                    const approvedAfterLastRejection = approvals.some(
                      (a) => a.stage === stage && a.action === "APPROVED" &&
                        new Date(a.createdAt).getTime() > lastRejectionTime,
                    );
                    const approvedWithNoRejection = lastRejectionTime === 0 &&
                      approvals.some((a) => a.stage === stage && a.action === "APPROVED");
                    if (approvedAfterLastRejection || approvedWithNoRejection) return false;
                    // Hide if the cycle has already moved past this stage (was skipped)
                    const currentIdx = trailCycle ? STAGE_ORDER.indexOf(trailCycle.status as typeof STAGE_ORDER[number]) : -1;
                    const stageIdx = STAGE_ORDER.indexOf(stage as typeof STAGE_ORDER[number]);
                    if (stageIdx !== -1 && currentIdx !== -1 && stageIdx < currentIdx) return false;
                    return true;
                  })
                  .map((stage) => {
                    const roles = STAGE_ADVANCE_ROLES[stage]?.filter((r) => r !== Role.SUPER_ADMIN) ?? [];
                    const roleLabel = roles.map((r) => r.replace(/_/g, " ")).join(" / ");
                    return (
                      <div key={stage} className="flex items-start gap-3 p-3 rounded-lg border bg-white border-slate-200">
                        <div className="mt-0.5 rounded-full p-1 shrink-0 bg-slate-100">
                          <ClipboardList className="h-3.5 w-3.5 text-slate-400" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                              {STATUS_LABELS[stage] || stage}
                            </span>
                            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-400">
                              Pending
                            </span>
                          </div>
                          {roleLabel && (
                            <p className="text-xs text-slate-400 mt-0.5">
                              Awaiting approval by <span className="font-medium text-slate-500">{roleLabel}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}

                {/* Post-approval status indicators (not approval steps) */}
                {trailCycle && (trailCycle.status === "APPROVED" || trailCycle.status === "PAID") && (
                  <div className="flex items-start gap-3 p-3 rounded-lg border bg-green-50 border-green-100">
                    <div className="mt-0.5 rounded-full p-1 shrink-0 bg-green-100">
                      <CheckCircle className="h-3.5 w-3.5 text-green-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-green-700 uppercase tracking-wide">Approved</span>
                        <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-green-100 text-green-700">Complete</span>
                      </div>
                      <p className="text-xs text-green-600 mt-0.5">Bank file generated — awaiting salary disbursement</p>
                    </div>
                  </div>
                )}
                {trailCycle && trailCycle.status === "PAID" && (
                  <div className="flex items-start gap-3 p-3 rounded-lg border bg-teal-50 border-teal-100">
                    <div className="mt-0.5 rounded-full p-1 shrink-0 bg-teal-100">
                      <CreditCard className="h-3.5 w-3.5 text-teal-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="text-xs font-semibold text-teal-700 uppercase tracking-wide">Paid</span>
                      <p className="text-xs text-teal-600 mt-0.5">Salaries credited — employees notified</p>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTrailCycle(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bank Document Viewer */}
      <Dialog open={bankDocOpen} onOpenChange={(open) => { setBankDocOpen(open); if (!open) { setBankDocs([]); setBankDocEmployee(null); } }}>
        <DialogContent className="max-w-lg p-0 overflow-hidden gap-0">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-800">Bank Documents</h2>
            {bankDocEmployee && (
              <p className="text-xs text-slate-500 mt-0.5">{bankDocEmployee.name} · {bankDocEmployee.employeeNo}</p>
            )}
          </div>
          <div className="p-5">
            {bankDocLoading ? (
              <div className="py-10 text-center text-slate-400 text-sm">Loading documents…</div>
            ) : bankDocs.length === 0 ? (
              <div className="py-10 text-center">
                <FileText className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                <p className="text-sm text-slate-400">No bank documents uploaded by this employee.</p>
              </div>
            ) : (
              <ul className="space-y-3">
                {bankDocs.map((doc) => {
                  const label = doc.documentType === "BS" ? "Bank Statement"
                    : doc.documentType === "BP" ? "Bank Passbook"
                    : "Bank Details";
                  const isLoading = !!docViewLoading[doc.fileKey];
                  return (
                    <li key={doc.id} className="flex items-center gap-4 p-3 rounded-lg border border-slate-200 bg-slate-50">
                      <FileText className="h-8 w-8 text-slate-400 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-800">{label}</p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Uploaded {new Date(doc.uploadedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => handleViewBankDoc(doc.fileKey)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors shrink-0"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        {isLoading ? "Opening…" : "Open PDF"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
