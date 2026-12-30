"use client";

import { useCallback, useEffect, useState } from "react";
import { Save, Users, RefreshCw, Upload, CheckCircle, AlertTriangle, XCircle, Calculator, Trash2, Search, ChevronLeft, ChevronRight, Download, UserPlus } from "lucide-react";
import * as XLSX from "xlsx";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getAttendanceByCycle,
  getEmployeesForCycle,
  submitAttendance,
  validateAttendance,
  uploadAttendanceCsv,
  getRoster,
  getActiveRule,
  PayrollCycle,
  PayrollAttendance,
  AttendanceValidationResult,
  DivisionRule,
  Roster,
} from "@/api/payroll";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import toast from "react-hot-toast";
import { CyclePicker } from "./CyclePicker";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

type AttendanceRow = {
  employeeId: string;
  fullName: string;
  employeeNo: string;
  noPayDays: number | string;
  otHours: number | string;
  doubleOtHours: number | string;
  phDays: number | string;
  edpDays: number | string;
  daysPresent: number | string;
  daysAbsent: number | string;
  leavePaid: number | string;
  leaveUnpaid: number | string;
  lateMinutes: number | string;
  lateDeductionAmount: number | string;
  earlyMinutes: number | string;
  shiftTime?: string;
  nicOrPassport?: string;
  bankAccountNumber?: string | null;
  bankCode?: string | null;
  branchCode?: string | null;
  accountHolderName?: string | null;
  bankName?: string | null;
  loanDeduction?: number | string;
  mercantileDays?: number | string;
  poyaDays?: number | string;
  offDaysWorked?: number | string;
  incentiveAmount?: number | string;
  variableAllowanceAmount?: number | string;
  conveyanceAllowanceAmount?: number | string;
  balanceAnnualLeaveDays?: number | string;
  earnedLeaveDays?: number | string;
  attendanceStatus?: 'saved' | 'pending' | 'empty';
  proRateFactor?: number;
  commencementDate?: string;
  dateOfInactive?: string | null;
};

const numFields: { key: keyof AttendanceRow; label: string; hint: string; step?: string; optional?: boolean }[] = [
  { key: "noPayDays", label: "No Pay Days", hint: "e.g. 0, 1, 2" },
  { key: "otHours", label: "OT Hours", hint: "e.g. 1.5 hrs", step: "0.5" },
  { key: "doubleOtHours", label: "Double OT Hours", hint: "e.g. 0, 1.5", step: "0.5" },
  { key: "lateDeductionAmount", label: "Late Deduction", hint: "e.g. 500.00", step: "0.01", optional: true },
  { key: "earlyMinutes", label: "Early Out (mins)", hint: "e.g. 15", optional: true },
  { key: "mercantileDays", label: "Mercantile Days", hint: "Statutory holiday days worked", optional: true },
  { key: "poyaDays", label: "Poya Days", hint: "Poya holiday days worked", optional: true },
  { key: "offDaysWorked", label: "Off Days Worked", hint: "Roster off days worked", optional: true },
  { key: "incentiveAmount", label: "Incentive (Variable)", hint: "e.g. 5000.00", step: "0.01", optional: true },
  { key: "conveyanceAllowanceAmount", label: "Conveyance Allowance", hint: "e.g. 3000.00", step: "0.01", optional: true },
];

export default function AttendanceEntryPage() {
  const auth = useAuthStore((s) => s.auth);
  const userRole = auth?.user?.role as Role;

  const subdivisionCode: string | undefined =
    userRole === Role.DIVISION_HEAD || userRole === Role.DIVISION_ER
      ? auth?.user?.getDivisionDetails?.[0]?.subdivisions?.[0]?.lobCode
      : undefined;

  const canEdit = true;

  const [selectedCycleId, setSelectedCycleId] = useState("");
  const [selectedCycle, setSelectedCycle] = useState<PayrollCycle | null>(null);
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState<AttendanceValidationResult | null>(null);
  const [roster, setRoster] = useState<Roster | null>(null);
  const [activeRule, setActiveRule] = useState<DivisionRule | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AttendanceRow | null>(null);
  const [allEmployees, setAllEmployees] = useState<Pick<AttendanceRow, "employeeId" | "fullName" | "employeeNo" | "nicOrPassport">[]>([]);
  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [subdivisionEmployees, setSubdivisionEmployees] = useState<Pick<AttendanceRow, "employeeId" | "fullName" | "employeeNo" | "nicOrPassport" | "bankAccountNumber" | "bankCode" | "branchCode" | "accountHolderName" | "bankName">[]>([]);
  const [addEmployeeOpen, setAddEmployeeOpen] = useState(false);
  const [addEmployeeSearch, setAddEmployeeSearch] = useState("");
  const PAGE_SIZE = 15;

  const hasCompleteBankDetails = (emp: Pick<AttendanceRow, "bankAccountNumber" | "bankCode" | "branchCode">) =>
    !!(emp.bankAccountNumber?.trim()) && !!(emp.bankCode?.trim()) && !!(emp.branchCode?.trim());

  const handleValidate = async () => {
    if (!selectedCycleId) return toast.error("Select a payroll cycle first");
    setValidating(true);
    setValidation(null);
    try {
      const res = await validateAttendance(selectedCycleId);
      setValidation(res.data);
      if (res.data.totalEmployees === 0) {
        toast.error("No active employees found in this subdivision. Please check that employees are correctly assigned to this subdivision.");
      } else if (res.data.attendanceSubmitted === 0) {
        toast("No attendance has been uploaded yet for this cycle. Please save before validating.", { icon: "⚠️" });
      } else if (res.data.valid) {
        toast.success("Attendance validated — no issues found.");
      } else {
        toast(`Validation found ${res.data.issues.length} issue(s) and ${res.data.missingEmployees.length} employee(s) with missing attendance.`, { icon: "⚠️" });
      }
    } catch (e: any) {
      toast.error(e?.message || "Validation failed");
    } finally {
      setValidating(false);
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!selectedCycleId) return toast.error("Select a payroll cycle first");
    setUploading(true);
    try {
      const res = await uploadAttendanceCsv(selectedCycleId, file);
      const { parsed, skippedNicOrPassports } = res.data;

      // Replace the table with exactly the employees in the uploaded file.
      // Preserve attendanceStatus for any employee already saved in the DB.
      setRows((prev) => {
        return parsed.map((p) => {
          const existing = prev.find((r) => r.employeeId === p.employeeId);
          return {
            employeeId: p.employeeId,
            fullName: p.fullName,
            employeeNo: p.employeeNo,
            nicOrPassport: p.nicOrPassport,
            shiftTime: p.shiftTime ?? undefined,
            bankAccountNumber: p.bankAccountNumber ?? null,
            bankCode: (p as any).bankCode ?? null,
            branchCode: (p as any).branchCode ?? null,
            accountHolderName: (p as any).accountHolderName ?? null,
            bankName: (p as any).bankName ?? null,
            noPayDays: p.noPayDays,
            otHours: p.otHours,
            doubleOtHours: p.doubleOtHours,
            phDays: p.phDays,
            edpDays: p.edpDays,
            daysPresent: p.daysPresent ?? "",
            daysAbsent: p.daysAbsent ?? "",
            leavePaid: p.leavePaid ?? "",
            leaveUnpaid: p.leaveUnpaid ?? "",
            lateMinutes: p.lateMinutes ?? "",
            lateDeductionAmount: (p as any).lateDeductionAmount ?? "",
            earlyMinutes: p.earlyMinutes ?? "",
            loanDeduction: (p as any).loanDeduction ?? existing?.loanDeduction ?? "",
            mercantileDays: (p as any).mercantileDays ?? existing?.mercantileDays ?? "",
            poyaDays: (p as any).poyaDays ?? existing?.poyaDays ?? "",
            offDaysWorked: (p as any).offDaysWorked ?? existing?.offDaysWorked ?? "",
            incentiveAmount: (p as any).incentiveAmount ?? existing?.incentiveAmount ?? "",
            variableAllowanceAmount: (p as any).variableAllowanceAmount ?? existing?.variableAllowanceAmount ?? "",
            conveyanceAllowanceAmount: (p as any).conveyanceAllowanceAmount ?? existing?.conveyanceAllowanceAmount ?? "",
            balanceAnnualLeaveDays: (p as any).balanceAnnualLeaveDays ?? existing?.balanceAnnualLeaveDays ?? "",
            earnedLeaveDays: (p as any).earnedLeaveDays ?? existing?.earnedLeaveDays ?? "",
            // Preserve saved status for employees already committed to the DB
            attendanceStatus: existing?.attendanceStatus === 'saved' ? 'saved' : 'pending',
          };
        });
      });

      if (skippedNicOrPassports?.length > 0) {
        const preview = skippedNicOrPassports.slice(0, 3).join(", ");
        const more = skippedNicOrPassports.length > 3 ? ` and ${skippedNicOrPassports.length - 3} more` : "";
        toast.success(
          `${parsed.length} record(s) parsed. ${skippedNicOrPassports.length} skipped — NIC/Passport not found in this subdivision: ${preview}${more}. Click Save Attendance to commit.`,
          { duration: 8000 }
        );
      } else {
        toast.success(`${parsed.length} record(s) parsed from file. Click Save Attendance to commit.`);
      }
    } catch (e: any) {
      toast.error(e?.message || "Upload failed", { duration: 8000 });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const loadAttendance = useCallback(async (cycleId: string, cycleSubdivisionCode?: string) => {
    if (!cycleId) return;
    setLoading(true);
    try {
      const res = await getAttendanceByCycle(cycleId);
      const data: PayrollAttendance[] = res?.data || [];

      const subCode = cycleSubdivisionCode || subdivisionCode;

      // Fetch cycle-eligible employees once — reused for both the "Add Employee" dialog
      // and the initial row population (when no attendance is saved yet).
      const empRes = await getEmployeesForCycle(cycleId);
      const cycleEmployees = empRes?.data || [];
      setSubdivisionEmployees(cycleEmployees.map((e) => ({
        employeeId: e.id,
        fullName: e.fullName,
        employeeNo: e.employeeNo || "",
        nicOrPassport: e.nicOrPassport || "",
        bankAccountNumber: e.bankAccountNumber ?? null,
        bankCode: e.bankCode ?? null,
        branchCode: e.branchCode ?? null,
        accountHolderName: e.accountHolderName ?? null,
        bankName: e.bankName ?? null,
      })));

      if (data.length > 0) {
        const mapped = data.map((a) => ({
          employeeId: a.employeeId,
          fullName: a.employee?.fullName || a.employeeId,
          employeeNo: a.employee?.employeeNo || "",
          noPayDays: a.noPayDays,
          otHours: a.otHours,
          doubleOtHours: a.doubleOtHours,
          phDays: a.phDays,
          edpDays: a.edpDays,
          daysPresent: a.daysPresent ?? "",
          daysAbsent: a.daysAbsent ?? "",
          leavePaid: a.leavePaid ?? "",
          leaveUnpaid: a.leaveUnpaid ?? "",
          lateMinutes: a.lateMinutes ?? "",
          lateDeductionAmount: (a as any).lateDeductionAmount ?? "",
          earlyMinutes: a.earlyMinutes ?? "",
          loanDeduction: a.loanDeduction ?? "",
          mercantileDays: a.mercantileDays ?? "",
          poyaDays: a.poyaDays ?? "",
          offDaysWorked: a.offDaysWorked ?? "",
          incentiveAmount: a.incentiveAmount ?? "",
          variableAllowanceAmount: a.variableAllowanceAmount ?? "",
          conveyanceAllowanceAmount: a.conveyanceAllowanceAmount ?? "",
          balanceAnnualLeaveDays: (a as any).balanceAnnualLeaveDays ?? "",
          earnedLeaveDays: (a as any).earnedLeaveDays ?? "",
          shiftTime: a.employee?.shiftTime,
          nicOrPassport: a.employee?.nicOrPassport,
          bankAccountNumber: a.employee?.bankAccountNumber,
          bankCode: a.employee?.bankCode ?? null,
          branchCode: a.employee?.branchCode ?? null,
          accountHolderName: a.employee?.accountHolderName ?? null,
          bankName: a.employee?.bankName ?? null,
          attendanceStatus: 'saved' as const,
        }));
        setRows(mapped);
        setAllEmployees(mapped.map((r) => ({ employeeId: r.employeeId, fullName: r.fullName, employeeNo: r.employeeNo, nicOrPassport: r.nicOrPassport })));
      } else {
        // No attendance saved yet — pre-populate the table with cycle-eligible employees only.
        // This respects commencementDate / dateOfInactive so future joiners and pre-cycle leavers are excluded.
        const empMapped = cycleEmployees.map((e) => ({
          employeeId: e.id,
          fullName: e.fullName,
          employeeNo: e.employeeNo || "",
          nicOrPassport: e.nicOrPassport || "",
          bankAccountNumber: e.bankAccountNumber ?? null,
          bankCode: e.bankCode ?? null,
          branchCode: e.branchCode ?? null,
          accountHolderName: e.accountHolderName ?? null,
          bankName: e.bankName ?? null,
          proRateFactor: e.proRateFactor,
          commencementDate: e.commencementDate,
          dateOfInactive: e.dateOfInactive,
          noPayDays: 0,
          otHours: 0,
          doubleOtHours: 0,
          phDays: 0,
          edpDays: 0,
          daysPresent: "",
          daysAbsent: "",
          leavePaid: "",
          leaveUnpaid: "",
          lateMinutes: "",
          lateDeductionAmount: "",
          earlyMinutes: "",
          attendanceStatus: 'empty' as const,
        }));
        setRows(empMapped);
        setAllEmployees(empMapped.map((r) => ({ employeeId: r.employeeId, fullName: r.fullName, employeeNo: r.employeeNo, nicOrPassport: r.nicOrPassport })));
      }
    } catch {
      toast.error("Failed to load attendance");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleCycleChange = (id: string, cycle?: PayrollCycle) => {
    setSelectedCycleId(id);
    setSelectedCycle(cycle ?? null);
    if (id) loadAttendance(id, cycle?.subdivisionCode);
    const subCode = cycle?.subdivisionCode ?? subdivisionCode;
    if (subCode) {
      getRoster(subCode)
        .then((res) => setRoster(res?.data ?? null))
        .catch(() => setRoster(null));
      getActiveRule()
        .then((res) => setActiveRule(res?.data ?? null))
        .catch(() => setActiveRule(null));
    }
  };

  useEffect(() => { setPage(1); }, [search, selectedCycleId]);

  const filteredRows = rows.filter((r) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      r.fullName.toLowerCase().includes(q) ||
      r.employeeNo.toLowerCase().includes(q) ||
      (r.nicOrPassport ?? "").toLowerCase().includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const updateRow = (idx: number, field: keyof AttendanceRow, value: string) => {
    setRows((prev) => {
      const next = [...prev];
      const updated = { ...next[idx], [field]: value };
      if (updated.attendanceStatus !== 'saved') {
        updated.attendanceStatus = 'pending';
      }
      next[idx] = updated;
      return next;
    });
  };

  const handleSave = () => {
    if (!selectedCycleId) return toast.error("Select a payroll cycle first");
    if (!rows.length) return toast.error("No attendance data to save");

    if (!activeRule) {
      return toast.error(
        "No active payroll rule found for this subdivision. Please create and approve a payroll rule before saving attendance.",
        { duration: 8000 },
      );
    }

    if (!roster) {
      return toast.error(
        "No roster found for this subdivision. Please set up the roster before saving attendance.",
        { duration: 8000 },
      );
    }

    const missingBank = rows.filter((r) => !hasCompleteBankDetails(r));
    if (missingBank.length > 0) {
      const names = missingBank.slice(0, 3).map((r) => r.fullName).join(", ");
      const more = missingBank.length > 3 ? ` and ${missingBank.length - 3} more` : "";
      toast.error(
        `${missingBank.length} employee(s) have incomplete bank details (missing account number, bank code, or branch code): ${names}${more}. Please update their bank details before processing payroll.`,
        { duration: 8000 },
      );
      return;
    }

    setSaveConfirmOpen(true);
  };

  const confirmSave = async () => {
    setSaveConfirmOpen(false);
    setSaving(true);
    try {
      await submitAttendance(
        selectedCycleId,
        rows.map((r) => ({
          employeeId: r.employeeId,
          noPayDays: Number(r.noPayDays) || 0,
          otHours: Number(r.otHours) || 0,
          doubleOtHours: Number(r.doubleOtHours) || 0,
          phDays: Number(r.phDays) || 0,
          edpDays: Number(r.edpDays) || 0,
          ...(r.daysPresent !== "" && { daysPresent: Number(r.daysPresent) }),
          ...(r.daysAbsent !== "" && { daysAbsent: Number(r.daysAbsent) }),
          ...(r.leavePaid !== "" && { leavePaid: Number(r.leavePaid) }),
          ...(r.leaveUnpaid !== "" && { leaveUnpaid: Number(r.leaveUnpaid) }),
          ...(r.lateDeductionAmount !== "" && r.lateDeductionAmount !== undefined && { lateDeductionAmount: Number(r.lateDeductionAmount) }),
          ...(r.earlyMinutes !== "" && { earlyMinutes: Number(r.earlyMinutes) }),
          ...(r.loanDeduction !== "" && r.loanDeduction !== undefined && { loanDeduction: Number(r.loanDeduction) }),
          ...(r.mercantileDays !== "" && r.mercantileDays !== undefined && { mercantileDays: Number(r.mercantileDays) }),
          ...(r.poyaDays !== "" && r.poyaDays !== undefined && { poyaDays: Number(r.poyaDays) }),
          ...(r.offDaysWorked !== "" && r.offDaysWorked !== undefined && { offDaysWorked: Number(r.offDaysWorked) }),
          ...(r.incentiveAmount !== "" && r.incentiveAmount !== undefined && { incentiveAmount: Number(r.incentiveAmount) }),
          ...(r.variableAllowanceAmount !== "" && r.variableAllowanceAmount !== undefined && { variableAllowanceAmount: Number(r.variableAllowanceAmount) }),
          ...(r.conveyanceAllowanceAmount !== "" && r.conveyanceAllowanceAmount !== undefined && { conveyanceAllowanceAmount: Number(r.conveyanceAllowanceAmount) }),
          ...(r.balanceAnnualLeaveDays !== "" && r.balanceAnnualLeaveDays !== undefined && { balanceAnnualLeaveDays: Number(r.balanceAnnualLeaveDays) }),
          ...(r.earnedLeaveDays !== "" && r.earnedLeaveDays !== undefined && { earnedLeaveDays: Number(r.earnedLeaveDays) }),
        })),
      );
      toast.success("Attendance saved successfully");
      // Reload from DB so the table reflects exactly what was persisted
      // (deleted employees are permanently gone; all rows get attendanceStatus: 'saved')
      await loadAttendance(selectedCycleId, selectedCycle?.subdivisionCode);
    } catch (e: any) {
      toast.error(e?.message || "Failed to save attendance");
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadExcel = () => {
    const cycleLabel = selectedCycle ? `${MONTHS[selectedCycle.month - 1]}_${selectedCycle.year}` : "attendance";

    const headers = [
      "Emp No", "NIC / Passport", "Name",
      "No Pay Days", "OT Hours", "Double OT Hours",
      "Late Deduction", "Early Out (mins)",
      "Mercantile Days", "Poya Days", "Off Days Worked",
      "Incentive (Variable)", "Conveyance Allowance",
    ];

    // Hint row — NIC/Passport is intentionally empty so backend skips it on re-upload
    const hints = [
      "", "", "",
      "e.g. 0, 1, 2", "e.g. 1.5 hrs", "e.g. 0, 1.5",
      "e.g. 500.00", "e.g. 15",
      "statutory holiday days", "poya holiday days", "roster off days",
      "e.g. 5000.00", "e.g. 3000.00",
    ];

    const dataRows = rows.map((r) => [
      r.employeeNo,
      r.nicOrPassport || "",
      r.fullName,
      r.noPayDays,
      r.otHours,
      r.doubleOtHours,
      r.lateDeductionAmount ?? "",
      r.earlyMinutes,
      r.mercantileDays ?? "",
      r.poyaDays ?? "",
      r.offDaysWorked ?? "",
      r.incentiveAmount ?? "",
      r.conveyanceAllowanceAmount ?? "",
    ]);

    const ws = XLSX.utils.aoa_to_sheet([headers, hints, ...dataRows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Attendance");
    XLSX.writeFile(wb, `attendance_${cycleLabel}.xlsx`);
  };

  const isUnassigned =
    (userRole === Role.DIVISION_HEAD || userRole === Role.DIVISION_ER) && !subdivisionCode;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Attendance Entry</h1>
          <p className="text-sm text-slate-500 mt-1">Submit attendance data for payroll processing</p>
        </div>
        {!isUnassigned && (
          <div className="flex gap-2 flex-wrap">
            {selectedCycleId && (
              <>
                {canEdit && (
                  <label className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-sm font-medium cursor-pointer hover:bg-slate-50 transition-colors ${uploading ? "opacity-50 pointer-events-none" : ""}`}>
                    <Upload className="h-4 w-4" />
                    {uploading ? "Uploading…" : "Upload CSV/XLSX"}
                    <input type="file" accept=".csv,.xlsx" className="sr-only" onChange={handleCsvUpload} disabled={uploading} />
                  </label>
                )}
                <Button variant="outline" onClick={handleDownloadExcel} disabled={!rows.length}>
                  <Download className="h-4 w-4 mr-1" />
                  Download Excel
                </Button>
                {canEdit && (
                  <>
                    <Button variant="outline" onClick={handleValidate} disabled={validating}>
                      {validating ? "Validating…" : "Validate"}
                    </Button>
                  </>
                )}
              </>
            )}
            {canEdit && selectedCycleId && subdivisionEmployees.some((e) => !rows.find((r) => r.employeeId === e.employeeId)) && (
              <Button variant="outline" onClick={() => setAddEmployeeOpen(true)}>
                <UserPlus className="h-4 w-4 mr-1" />
                Add Employee
              </Button>
            )}
            {canEdit && (
              <Button onClick={handleSave} disabled={saving || !rows.length}>
                <Save className="h-4 w-4 mr-1" />
                {saving ? "Saving…" : "Save Attendance"}
              </Button>
            )}
          </div>
        )}
      </div>

      {isUnassigned && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-12 text-center text-slate-400">
          <Users className="h-8 w-8 mx-auto mb-2 opacity-40" />
          <p className="font-medium text-slate-500">You are not assigned to any subdivision.</p>
          <p className="text-sm mt-1">Contact your administrator to get assigned before entering attendance.</p>
        </div>
      )}

      {/* Cycle Selector & Table — only when assigned to a subdivision */}
      {!isUnassigned && (
        <>
          {/* Cycle Selector */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 mb-6">
            <div className="flex flex-wrap items-end gap-4">
              <CyclePicker
                value={selectedCycleId}
                onChange={handleCycleChange}
                statuses={["DRAFT"]}
                subdivisionCodeOverride={subdivisionCode}
                cycleLabel="Payroll Cycle (DRAFT)"
              />
              {selectedCycle && (
                <div className="text-sm text-slate-500 mt-5 space-y-0.5">
                  <div>Period: <span className="font-medium text-slate-700">{MONTHS[selectedCycle.month - 1]} {selectedCycle.year}</span></div>
                  {selectedCycle.startDate && selectedCycle.endDate && (
                    <div className="text-xs text-slate-400">
                      Pay period:{" "}
                      <span className="font-medium text-slate-600">
                        {new Date(selectedCycle.startDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
                        {" → "}
                        {new Date(selectedCycle.endDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                      </span>
                    </div>
                  )}
                </div>
              )}
              {selectedCycleId && (
                <Button variant="outline" size="sm" className="mt-5" onClick={() => loadAttendance(selectedCycleId, selectedCycle?.subdivisionCode)}>
                  <RefreshCw className="h-3 w-3 mr-1" /> Reload
                </Button>
              )}
            </div>
          </div>

          {/* Validation Panel */}
          {validation && (
            <div className={`rounded-xl border shadow-sm p-4 mb-6 ${validation.valid ? "bg-green-50 border-green-200" : "bg-amber-50 border-amber-200"}`}>
              <div className="flex items-center gap-2 mb-2">
                {validation.valid
                  ? <CheckCircle className="h-4 w-4 text-green-600" />
                  : <AlertTriangle className="h-4 w-4 text-amber-600" />}
                <span className={`text-sm font-semibold ${validation.valid ? "text-green-700" : "text-amber-700"}`}>
                  {validation.valid ? "Attendance is valid" : `${validation.issues.length} issue(s) found`}
                </span>
                <span className="text-xs text-slate-500 ml-auto">Expected working days: {validation.expectedWorkingDays} | Total employees: {validation.totalEmployees}</span>
              </div>
              {validation.missingEmployees.length > 0 && (
                <p className="text-xs text-amber-700 mb-2">Missing attendance for: {validation.missingEmployees.join(", ")}</p>
              )}
              {validation.issues.length > 0 && (
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {validation.issues.map((issue, i) => (
                    <div key={i} className="flex items-start gap-1.5 text-xs text-amber-800">
                      <XCircle className="h-3 w-3 mt-0.5 shrink-0 text-amber-500" />
                      <span><span className="font-medium">{issue.fullName}</span> ({issue.employeeNo}): {issue.issues.join("; ")}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Excel upload identity fields warning */}
          {rows.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-start gap-3">
              <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
              <div className="text-sm text-amber-800">
                <span className="font-semibold">Do not modify Employee No, NIC/Passport, or Name columns</span>{" "}
                when editing the Excel file. Changing these fields will cause data inconsistency and may break payroll processing.
              </div>
            </div>
          )}

          {/* Missing bank details warning */}
          {rows.some((r) => !hasCompleteBankDetails(r)) && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-start gap-3">
              <XCircle className="h-4 w-4 text-red-500 mt-0.5 shrink-0" />
              <div className="text-sm text-red-700">
                <span className="font-semibold">
                  {rows.filter((r) => !hasCompleteBankDetails(r)).length} employee(s) have incomplete bank details
                </span>{" "}
                — highlighted in red below. Please{" "}
                <span className="font-semibold">remove them from the sheet</span> using the delete button before submitting, otherwise they will not be paid.
              </div>
            </div>
          )}

          {/* Table */}
          {selectedCycleId ? (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              {/* Search bar */}
              {!loading && rows.length > 0 && (
                <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2">
                  <Search className="h-4 w-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by name, emp no or NIC / passport…"
                    className="flex-1 text-sm outline-none text-slate-700 placeholder:text-slate-400 bg-transparent"
                  />
                  {search && (
                    <button onClick={() => setSearch("")} className="text-xs text-slate-400 hover:text-slate-600">
                      Clear
                    </button>
                  )}
                  <span className="text-xs text-slate-400 shrink-0">{filteredRows.length} of {rows.length}</span>
                  <div className="flex items-center gap-3 ml-4 pl-4 border-l border-slate-200">
                    <span className="flex items-center gap-1 text-xs text-slate-500"><span className="inline-block w-2.5 h-2.5 rounded-full bg-green-400" /> Saved</span>
                    <span className="flex items-center gap-1 text-xs text-slate-500"><span className="inline-block w-2.5 h-2.5 rounded-full bg-orange-400" /> Pending save</span>
                    <span className="flex items-center gap-1 text-xs text-slate-500"><span className="inline-block w-2.5 h-2.5 rounded-full bg-slate-300" /> No data</span>
                  </div>
                </div>
              )}

              {loading ? (
                <div className="p-12 text-center text-slate-400">Loading attendance data…</div>
              ) : rows.length === 0 ? (
                <div className="p-12 text-center text-slate-400">
                  <Users className="h-8 w-8 mx-auto mb-2 opacity-40" />
                  <p>No employees found.</p>
                </div>
              ) : filteredRows.length === 0 ? (
                <div className="p-12 text-center text-slate-400">No results match your search.</div>
              ) : (
                <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-380px)]">
                  <table className="text-sm border-collapse w-full">
                    <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-20">
                      <tr>
                        <th className="px-3 py-2 bg-slate-50 whitespace-nowrap w-8" title="Attendance status" />
                        <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase bg-slate-50 whitespace-nowrap">Emp No</th>
                        <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase bg-slate-50 whitespace-nowrap">NIC / Passport</th>
                        <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase bg-slate-50 whitespace-nowrap">Name</th>
                        {numFields.map((f) => (
                          <th key={f.key} className={`px-3 py-2 text-left text-xs font-semibold uppercase whitespace-nowrap bg-slate-50 ${f.optional ? "text-slate-400" : "text-slate-500"}`}>
                            {f.label}
                            {f.optional && <span className="ml-1 text-slate-300 font-normal">(opt)</span>}
                            <div className="text-[10px] font-normal normal-case text-slate-300 mt-0.5">{f.hint}</div>
                          </th>
                        ))}
                        <th className="px-3 py-2 bg-slate-50 sticky right-0" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pagedRows.map((row) => {
                        const realIdx = rows.findIndex((r) => r.employeeId === row.employeeId);
                        return (
                          <tr key={row.employeeId} className={`h-10 ${!hasCompleteBankDetails(row) ? "bg-red-50 hover:bg-red-100" : "hover:bg-slate-50"}`}>
                            <td className="px-3 py-1 text-center">
                              {row.attendanceStatus === 'saved' ? (
                                <span title="Saved to database" className="inline-block w-2.5 h-2.5 rounded-full bg-green-400" />
                              ) : row.attendanceStatus === 'pending' ? (
                                <span title="Uploaded — not yet saved" className="inline-block w-2.5 h-2.5 rounded-full bg-orange-400" />
                              ) : (
                                <span title="No attendance recorded" className="inline-block w-2.5 h-2.5 rounded-full bg-slate-300" />
                              )}
                            </td>
                            <td className="px-3 py-1 text-slate-500 text-xs whitespace-nowrap">{row.employeeNo}</td>
                            <td className="px-3 py-1 text-slate-500 text-xs whitespace-nowrap font-mono">{row.nicOrPassport || <span className="text-slate-300">—</span>}</td>
                            <td className="px-3 py-1 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span className={`font-medium text-xs ${!hasCompleteBankDetails(row) ? "text-red-700" : "text-slate-800"}`}>{row.fullName}</span>
                                {!hasCompleteBankDetails(row) && (
                                  <span className="text-xs bg-red-100 text-red-600 border border-red-200 rounded px-1.5 py-0.5 font-medium whitespace-nowrap">No Bank Details</span>
                                )}
                                {row.proRateFactor !== undefined && row.proRateFactor < 1 && (() => {
                                  const isNewJoiner = row.commencementDate && selectedCycle?.startDate &&
                                    new Date(row.commencementDate) > new Date(selectedCycle.startDate);
                                  const label = isNewJoiner ? "New Joiner" : "Resigned";
                                  const dateStr = isNewJoiner
                                    ? new Date(row.commencementDate!).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
                                    : row.dateOfInactive
                                      ? new Date(row.dateOfInactive).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
                                      : "";
                                  const tooltip = `${label} · ${dateStr} · ${Math.round(row.proRateFactor * 100)}% of cycle pay`;
                                  return (
                                    <span title={tooltip} className="text-xs bg-amber-50 text-amber-700 border border-amber-200 rounded px-1.5 py-0.5 font-medium whitespace-nowrap cursor-help">
                                      {label}
                                    </span>
                                  );
                                })()}
                              </div>
                            </td>
                            {numFields.map((f) => (
                              <td key={f.key} className="px-3 py-1">
                                <Input
                                  type="number"
                                  min="0"
                                  step={f.step || "1"}
                                  value={row[f.key] as string | number}
                                  placeholder={f.optional ? "—" : "0"}
                                  onChange={(e) => updateRow(realIdx, f.key, e.target.value)}
                                  className="w-20 h-7 text-xs"
                                />
                              </td>
                            ))}
                            <td className={`px-3 py-1 sticky right-0 ${!hasCompleteBankDetails(row) ? "bg-red-50" : "bg-white"}`}>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(row)}
                                className="p-1.5 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Pagination */}
              {!loading && filteredRows.length > PAGE_SIZE && (
                <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 bg-slate-50">
                  <span className="text-xs text-slate-500">
                    Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredRows.length)} of {filteredRows.length}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={safePage === 1}
                      className="p-1.5 rounded-md text-slate-500 hover:bg-slate-200 disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1)
                      .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
                      .reduce<(number | "…")[]>((acc, p, i, arr) => {
                        if (i > 0 && p - (arr[i - 1] as number) > 1) acc.push("…");
                        acc.push(p);
                        return acc;
                      }, [])
                      .map((p, i) =>
                        p === "…" ? (
                          <span key={`ellipsis-${i}`} className="px-1 text-xs text-slate-400">…</span>
                        ) : (
                          <button
                            key={p}
                            onClick={() => setPage(p as number)}
                            className={`min-w-[28px] h-7 rounded-md text-xs font-medium ${safePage === p ? "bg-slate-800 text-white" : "text-slate-600 hover:bg-slate-200"}`}
                          >
                            {p}
                          </button>
                        )
                      )}
                    <button
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      disabled={safePage === totalPages}
                      className="p-1.5 rounded-md text-slate-500 hover:bg-slate-200 disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-12 text-center text-slate-400">
              Select a payroll cycle above to enter attendance data
            </div>
          )}
        </>
      )}
      {/* Add Employee dialog */}
      <Dialog open={addEmployeeOpen} onOpenChange={(open) => { setAddEmployeeOpen(open); if (!open) setAddEmployeeSearch(""); }}>
        <DialogContent className="max-w-md p-0 overflow-hidden gap-0">
          {/* Header */}
          <div className="px-5 py-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-slate-800">Add Employee</h2>
              <span className="text-xs bg-slate-100 text-slate-500 rounded-full px-2 py-0.5 font-medium">
                {subdivisionEmployees.filter((e) => !rows.find((r) => r.employeeId === e.employeeId)).length} available
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">Select an employee to include in this payroll cycle</p>
          </div>

          {/* Search */}
          <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2">
            <Search className="h-4 w-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={addEmployeeSearch}
              onChange={(e) => setAddEmployeeSearch(e.target.value)}
              placeholder="Search by name, emp no or NIC…"
              className="flex-1 text-sm outline-none text-slate-700 placeholder:text-slate-400 bg-transparent"
              autoFocus
            />
            {addEmployeeSearch && (
              <button onClick={() => setAddEmployeeSearch("")} className="text-xs text-slate-400 hover:text-slate-600">Clear</button>
            )}
          </div>

          {/* List */}
          <div className="overflow-y-auto max-h-80">
            {(() => {
              const available = subdivisionEmployees.filter((e) => !rows.find((r) => r.employeeId === e.employeeId));
              const filtered = available.filter((e) => {
                const q = addEmployeeSearch.toLowerCase().trim();
                if (!q) return true;
                return (
                  e.fullName.toLowerCase().includes(q) ||
                  e.employeeNo.toLowerCase().includes(q) ||
                  (e.nicOrPassport || "").toLowerCase().includes(q)
                );
              });

              if (available.length === 0) {
                return (
                  <div className="py-12 text-center">
                    <Users className="h-7 w-7 mx-auto mb-2 text-slate-300" />
                    <p className="text-sm text-slate-400">All employees are already included.</p>
                  </div>
                );
              }
              if (filtered.length === 0) {
                return <div className="py-10 text-center text-sm text-slate-400">No employees match your search.</div>;
              }

              return (
                <ul className="divide-y divide-slate-100">
                  {filtered.map((e) => (
                    <li key={e.employeeId}>
                      <button
                        type="button"
                        className="w-full text-left px-5 py-3 hover:bg-slate-50 active:bg-slate-100 transition-colors flex items-center gap-3 group"
                        onClick={() => {
                          setRows((prev) => [
                            ...prev,
                            {
                              employeeId: e.employeeId,
                              fullName: e.fullName,
                              employeeNo: e.employeeNo,
                              nicOrPassport: e.nicOrPassport,
                              bankAccountNumber: e.bankAccountNumber,
                              bankCode: e.bankCode ?? null,
                              branchCode: e.branchCode ?? null,
                              accountHolderName: e.accountHolderName ?? null,
                              bankName: e.bankName ?? null,
                              noPayDays: 0,
                              otHours: 0,
                              doubleOtHours: 0,
                              phDays: 0,
                              edpDays: 0,
                              daysPresent: "",
                              daysAbsent: "",
                              leavePaid: "",
                              leaveUnpaid: "",
                              lateMinutes: "",
                              lateDeductionAmount: "",
                              earlyMinutes: "",
                              attendanceStatus: 'pending' as const,
                            },
                          ]);
                          toast.success(`${e.fullName} added — remember to save.`);
                        }}
                      >
                        {/* Avatar */}
                        <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center shrink-0 text-slate-500 text-xs font-semibold group-hover:bg-slate-200 transition-colors">
                          {e.fullName.charAt(0).toUpperCase()}
                        </div>
                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-slate-800 truncate">{e.fullName}</div>
                          <div className="text-xs text-slate-400 mt-0.5 font-mono">{e.employeeNo}{e.nicOrPassport ? ` · ${e.nicOrPassport}` : ""}</div>
                        </div>
                        {/* Badge */}
                        {!hasCompleteBankDetails(e) ? (
                          <span className="text-[11px] bg-red-50 text-red-500 border border-red-200 rounded-full px-2 py-0.5 font-medium whitespace-nowrap shrink-0">No Bank</span>
                        ) : (
                          <span className="text-[11px] text-slate-300 group-hover:text-slate-400 font-medium shrink-0 transition-colors">Add →</span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              );
            })()}
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end">
            <Button variant="outline" size="sm" onClick={() => { setAddEmployeeOpen(false); setAddEmployeeSearch(""); }}>Done</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-red-600">Remove Employee from Payroll</DialogTitle>
          </DialogHeader>
          {deleteTarget && (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">
                You are about to remove{" "}
                <span className="font-semibold text-slate-800">{deleteTarget.fullName}</span>{" "}
                ({deleteTarget.employeeNo}) from this attendance sheet.
              </p>
              <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-800">
                ⚠️ This employee will <span className="font-semibold">not receive any payment</span> for this payroll month.
              </div>
            </div>
          )}
          <DialogFooter className="mt-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={() => {
                setRows((prev) => prev.filter((r) => r.employeeId !== deleteTarget?.employeeId));
                setDeleteTarget(null);
                toast.success(`${deleteTarget?.fullName} removed from this payroll cycle`);
              }}
            >
              <Trash2 className="h-4 w-4 mr-1.5" /> Remove from Payroll
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Save confirmation dialog */}
      {(() => {
        const removedEmployees = allEmployees.filter(
          (e) => !rows.some((r) => r.employeeId === e.employeeId),
        );
        return (
          <Dialog open={saveConfirmOpen} onOpenChange={setSaveConfirmOpen}>
            <DialogContent className="max-w-xl p-0 overflow-hidden">
              {/* Header */}
              <div className="px-6 py-5 border-b border-slate-100">
                <h2 className="text-base font-semibold text-slate-800">Confirm Save Attendance</h2>
                <p className="text-sm text-slate-500 mt-0.5">Review before submitting this payroll month's attendance.</p>
              </div>

              {/* Summary row */}
              <div className="px-6 py-4 flex gap-4">
                <div className="flex-1 rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 text-center">
                  <p className="text-2xl font-bold text-slate-800">{rows.length}</p>
                  <p className="text-xs text-slate-500 mt-0.5">Will be paid</p>
                </div>
                <div className={`flex-1 rounded-lg border px-4 py-3 text-center ${removedEmployees.length > 0 ? "bg-red-50 border-red-200" : "bg-green-50 border-green-200"}`}>
                  <p className={`text-2xl font-bold ${removedEmployees.length > 0 ? "text-red-600" : "text-green-600"}`}>{removedEmployees.length}</p>
                  <p className={`text-xs mt-0.5 ${removedEmployees.length > 0 ? "text-red-500" : "text-green-500"}`}>Will NOT be paid</p>
                </div>
              </div>

              {/* Unpaid employee list */}
              {removedEmployees.length > 0 && (
                <div className="px-6 pb-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-red-600 uppercase tracking-wide">
                    <XCircle className="h-3.5 w-3.5" />
                    Employees excluded from this payroll
                  </div>
                  <div className="rounded-lg border border-slate-200 overflow-hidden">
                    <div className="grid grid-cols-[80px_140px_1fr] bg-slate-50 border-b border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wide">
                      <span>Emp No</span>
                      <span>NIC / Passport</span>
                      <span>Name</span>
                    </div>
                    <ul className="max-h-52 overflow-y-auto divide-y divide-slate-100">
                      {removedEmployees.map((e) => (
                        <li key={e.employeeId} className="grid grid-cols-[80px_140px_1fr] px-3 py-2 text-xs hover:bg-slate-50">
                          <span className="text-slate-500 font-mono">{e.employeeNo}</span>
                          <span className="text-slate-400 font-mono">{e.nicOrPassport || "—"}</span>
                          <span className="text-slate-700 font-medium truncate">{e.fullName}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {removedEmployees.length === 0 && (
                <div className="px-6 pb-4">
                  <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 flex items-center gap-2 text-sm text-green-700">
                    <CheckCircle className="h-4 w-4 shrink-0" />
                    All employees are included — everyone will be paid this month.
                  </div>
                </div>
              )}

              {/* Footer */}
              <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                <Button variant="outline" onClick={() => setSaveConfirmOpen(false)}>Cancel</Button>
                <Button onClick={confirmSave} disabled={saving}>
                  <Save className="h-4 w-4 mr-1.5" />
                  {saving ? "Saving…" : "Confirm & Save"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        );
      })()}
    </div>
  );
}
