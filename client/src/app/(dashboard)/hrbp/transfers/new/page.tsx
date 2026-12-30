"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowLeftRight, Send, ChevronsUpDown, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getTransferFormData,
  initiateTransfer,
  TransferFormEmployee,
  TransferFormSubdivision,
} from "@/api/transfer";
import { getPayrollCycleSchedule, PayrollCycleSchedule } from "@/api/payroll";
import {
  getCurrentCycleWindow,
  getUpcomingCycleWindow,
  formatCycleDate,
  toDateInputValue,
  addDays,
} from "@/utils/payroll-cycle";
import { getDepartments } from "@/api/onboarding-division";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils";

const GRADE_OPTIONS = [
  "Associate",
  "Executive",
  "Officer",
  "Lead Administration",
  "Administrative Specialist",
];

interface Department {
  id: string;
  name: string;
  designations: { id: string; title: string; level?: string }[];
}

export default function InitiateTransferPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [formDataLoading, setFormDataLoading] = useState(true);

  const [employees, setEmployees] = useState<TransferFormEmployee[]>([]);
  const [subdivisions, setSubdivisions] = useState<TransferFormSubdivision[]>([]);

  // Employee combobox state
  const [empSearch, setEmpSearch] = useState("");
  const [empOpen, setEmpOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<TransferFormEmployee | null>(null);
  const empRef = useRef<HTMLDivElement>(null);

  const [toDivisionCode, setToDivisionCode] = useState("");
  const [toSubdivisionCode, setToSubdivisionCode] = useState("");
  const [effectiveTransferDate, setEffectiveTransferDate] = useState("");
  const [reason, setReason] = useState("");
  const [remarks, setRemarks] = useState("");

  // New division's payroll cycle schedule — used to guide the effective transfer date
  const [newDivisionCycle, setNewDivisionCycle] = useState<PayrollCycleSchedule | null>(null);
  const [cycleLoading, setCycleLoading] = useState(false);

  // Current sub-division's payroll cycle schedule — shown for reference
  const [currentDivisionCycle, setCurrentDivisionCycle] = useState<PayrollCycleSchedule | null>(null);
  const [currentCycleLoading, setCurrentCycleLoading] = useState(false);

  // Optional salary/designation change fields (captured at initiation per spec)
  const [newBasicSalary, setNewBasicSalary] = useState("");
  const [newGrade, setNewGrade] = useState("");
  const [departments, setDepartments] = useState<Department[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState("");
  const [newDesignationId, setNewDesignationId] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const res = await getTransferFormData();
        if (res?.success) {
          setEmployees(res.data.employees);
          setSubdivisions(res.data.subdivisions);
        } else {
          toast.error("Failed to load form data");
        }
      } catch {
        toast.error("Failed to load form data");
      } finally {
        setFormDataLoading(false);
      }
    };
    load();

    getDepartments()
      .then((res: any) => {
        if (res?.success) setDepartments(res.data ?? []);
      })
      .catch(() => {});
  }, []);

  const currentSubdivision = selectedEmployee
    ? subdivisions.find((s) => s.lobCode === selectedEmployee.subdivisionCode) ?? null
    : null;

  const divisionOptions = Array.from(
    new Map(subdivisions.map((s) => [s.division.productCode, s.division])).values(),
  );

  const subdivisionsForToDivision = subdivisions.filter(
    (s) => s.division.productCode === toDivisionCode && s.lobCode !== selectedEmployee?.subdivisionCode,
  );

  const handleSelectEmployee = (emp: TransferFormEmployee) => {
    setSelectedEmployee(emp);
    setEmpSearch("");
    setEmpOpen(false);
    if (toSubdivisionCode === emp.subdivisionCode) {
      setToDivisionCode("");
      setToSubdivisionCode("");
    }
  };

  const handleToDivisionChange = (productCode: string) => {
    setToDivisionCode(productCode);
    setToSubdivisionCode("");
  };

  // Load the payroll cycle schedule of the destination sub-division so the HRBP
  // can align the effective transfer date with its upcoming cycle start.
  useEffect(() => {
    if (!toSubdivisionCode) {
      setNewDivisionCycle(null);
      return;
    }
    setCycleLoading(true);
    getPayrollCycleSchedule(toSubdivisionCode)
      .then((res) => setNewDivisionCycle(res?.data ?? null))
      .catch(() => setNewDivisionCycle(null))
      .finally(() => setCycleLoading(false));
  }, [toSubdivisionCode]);

  // Load the payroll cycle schedule of the employee's current sub-division, for reference.
  useEffect(() => {
    const code = currentSubdivision?.lobCode;
    if (!code) {
      setCurrentDivisionCycle(null);
      return;
    }
    setCurrentCycleLoading(true);
    getPayrollCycleSchedule(code)
      .then((res) => setCurrentDivisionCycle(res?.data ?? null))
      .catch(() => setCurrentDivisionCycle(null))
      .finally(() => setCurrentCycleLoading(false));
  }, [currentSubdivision?.lobCode]);

  const upcomingCycle =
    newDivisionCycle?.cycleStartDay != null && newDivisionCycle?.cycleEndDay != null
      ? getUpcomingCycleWindow(newDivisionCycle.cycleStartDay, newDivisionCycle.cycleEndDay)
      : null;

  const currentCycle =
    currentDivisionCycle?.cycleStartDay != null && currentDivisionCycle?.cycleEndDay != null
      ? getCurrentCycleWindow(currentDivisionCycle.cycleStartDay, currentDivisionCycle.cycleEndDay)
      : null;

  // Suggested effective date: the day after the current division's cycle ends.
  const suggestedEffectiveDate = currentCycle ? addDays(currentCycle.end, 1) : null;

  // Close employee dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (empRef.current && !empRef.current.contains(e.target as Node)) {
        setEmpOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const filteredEmployees = employees.filter((emp) =>
    `${emp.fullName} ${emp.employeeNo ?? ""}`.toLowerCase().includes(empSearch.toLowerCase()),
  );

  const designationsForDept = departments.find((d) => d.id === selectedDeptId)?.designations ?? [];

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedEmployee) { toast.error("Please select an employee"); return; }
    if (!toSubdivisionCode) { toast.error("Please select destination subdivision"); return; }
    if (!effectiveTransferDate) { toast.error("Please select the effective transfer date"); return; }
    if (!reason.trim()) { toast.error("Please provide a reason for the transfer"); return; }

    try {
      setLoading(true);
      const res = await initiateTransfer({
        employeeId: selectedEmployee.id,
        fromSubdivisionCode: selectedEmployee.subdivisionCode,
        toSubdivisionCode,
        effectiveTransferDate,
        reason: reason.trim(),
        remarks: remarks.trim() || undefined,
        newBasicSalary: newBasicSalary.trim() || undefined,
        newGrade: newGrade || undefined,
        newDesignationId: newDesignationId || undefined,
      });
      if (res?.success) {
        toast.success("Transfer request initiated successfully");
        router.push("/hrbp/transfers");
      } else {
        toast.error((res as any)?.message || "Failed to initiate transfer");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to initiate transfer");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
    <div className="max-w-xl mx-auto space-y-6 pb-8">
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
        <div className="h-11 w-11 rounded-full bg-linear-to-br from-indigo-100 to-indigo-50 flex items-center justify-center shrink-0">
          <ArrowLeftRight className="h-5 w-5 text-indigo-600" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Initiate Transfer</h1>
          <p className="text-sm text-gray-500 mt-0.5">Request an employee subdivision transfer</p>
        </div>
      </div>

      {formDataLoading ? (
        <div className="p-12 flex items-center justify-center bg-white border border-gray-200 rounded-3xl shadow-sm">
          <Loader2 className="h-6 w-6 text-gray-400 animate-spin" />
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-5">

          {/* Employee combobox */}
          <div className="space-y-2">
            <Label>Employee <span className="text-red-500">*</span></Label>
            <div className="relative" ref={empRef}>
              <button
                type="button"
                onClick={() => setEmpOpen((v) => !v)}
                className={cn(
                  "w-full flex items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background cursor-pointer",
                  "hover:bg-accent hover:text-accent-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
                  !selectedEmployee && "text-muted-foreground",
                )}
              >
                <span>
                  {selectedEmployee ? (
                    <>
                      {selectedEmployee.fullName}
                      {selectedEmployee.employeeNo && (
                        <span className="text-gray-400 ml-1.5 text-xs">#{selectedEmployee.employeeNo}</span>
                      )}
                    </>
                  ) : (
                    "Select employee..."
                  )}
                </span>
                <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
              </button>

              {empOpen && (
                <div className="absolute z-50 mt-1 w-full rounded-md border bg-white shadow-lg">
                  <div className="p-2 border-b">
                    <Input
                      placeholder="Search employee..."
                      value={empSearch}
                      onChange={(e) => setEmpSearch(e.target.value)}
                      autoFocus
                      className="h-8 text-sm"
                    />
                  </div>
                  <div className="max-h-52 overflow-y-auto">
                    {filteredEmployees.length === 0 ? (
                      <p className="py-4 text-center text-sm text-gray-400">No employees found</p>
                    ) : (
                      filteredEmployees.map((emp) => (
                        <button
                          key={emp.id}
                          type="button"
                          onClick={() => handleSelectEmployee(emp)}
                          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-gray-50 cursor-pointer"
                        >
                          <Check
                            className={cn(
                              "h-4 w-4 shrink-0",
                              selectedEmployee?.id === emp.id ? "opacity-100 text-blue-600" : "opacity-0",
                            )}
                          />
                          <div>
                            <p className="font-medium text-gray-900">{emp.fullName}</p>
                            {emp.employeeNo && (
                              <p className="text-xs text-gray-400">#{emp.employeeNo}</p>
                            )}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Current / New Division — pick the division first */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Current Division</Label>
              <Input
                value={
                  currentSubdivision
                    ? `${currentSubdivision.division.productCode} — ${currentSubdivision.division.companyName}`
                    : ""
                }
                placeholder="Select an employee first"
                readOnly
                disabled
                className="bg-gray-50 text-gray-500 cursor-not-allowed"
              />
            </div>
            <div className="space-y-2">
              <Label>New Division <span className="text-red-500">*</span></Label>
              <Select
                value={toDivisionCode}
                onValueChange={handleToDivisionChange}
                disabled={!selectedEmployee}
              >
                <SelectTrigger className="cursor-pointer">
                  <SelectValue placeholder="Select division..." />
                </SelectTrigger>
                <SelectContent>
                  {divisionOptions.map((d) => (
                    <SelectItem key={d.productCode} value={d.productCode} className="cursor-pointer">
                      {d.productCode} — {d.companyName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Current / New Sub-Division — sub-division list depends on the division picked above */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Current Sub-Division</Label>
              <Input
                value={
                  currentSubdivision
                    ? `${currentSubdivision.lobCode} — ${currentSubdivision.lobName}`
                    : ""
                }
                placeholder="Select an employee first"
                readOnly
                disabled
                className="bg-gray-50 text-gray-500 cursor-not-allowed"
              />
            </div>
            <div className="space-y-2">
              <Label>New Sub-Division <span className="text-red-500">*</span></Label>
              <Select
                value={toSubdivisionCode}
                onValueChange={setToSubdivisionCode}
                disabled={!toDivisionCode}
              >
                <SelectTrigger className="cursor-pointer">
                  <SelectValue placeholder={toDivisionCode ? "Select subdivision..." : "Select division first"} />
                </SelectTrigger>
                <SelectContent>
                  {subdivisionsForToDivision.map((s) => (
                    <SelectItem key={s.lobCode} value={s.lobCode} className="cursor-pointer">
                      {s.lobCode} — {s.lobName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Effective Transfer Date */}
          <div className="space-y-2">
            <Label htmlFor="effectiveTransferDate">Effective Transfer Date <span className="text-red-500">*</span></Label>
            <Input
              id="effectiveTransferDate"
              type="date"
              value={effectiveTransferDate}
              onChange={(e) => setEffectiveTransferDate(e.target.value)}
              required
            />
            {(currentSubdivision || toSubdivisionCode) && (
              <div className="text-xs rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2 text-indigo-800 space-y-1">
                {currentSubdivision && (
                  <p>
                    Current division&apos;s payroll cycle:{" "}
                    <span className="font-medium">
                      {currentCycleLoading
                        ? "Loading…"
                        : currentCycle
                          ? `${formatCycleDate(currentCycle.start)} → ${formatCycleDate(currentCycle.end)}`
                          : "Not configured"}
                    </span>
                  </p>
                )}
                {toSubdivisionCode && (
                  cycleLoading ? (
                    <p>Loading new division&apos;s payroll cycle…</p>
                  ) : upcomingCycle ? (
                    <>
                      <p>
                        New division&apos;s upcoming payroll cycle:{" "}
                        <span className="font-medium">
                          {formatCycleDate(upcomingCycle.start)} → {formatCycleDate(upcomingCycle.end)}
                        </span>
                      </p>
                      {suggestedEffectiveDate && (
                        <p>
                          Note: The effective transfer date should be the day after the current division&apos;s
                          payroll cycle ends. Please select{" "}
                          <button
                            type="button"
                            className="underline font-medium cursor-pointer"
                            onClick={() => setEffectiveTransferDate(toDateInputValue(suggestedEffectiveDate))}
                          >
                            {formatCycleDate(suggestedEffectiveDate)}
                          </button>
                          .
                        </p>
                      )}
                    </>
                  ) : (
                    <p>No payroll cycle is configured yet for the new division.</p>
                  )
                )}
              </div>
            )}
          </div>

          {/* Reason for Transfer */}
          <div className="space-y-2">
            <Label htmlFor="reason">Reason for Transfer <span className="text-red-500">*</span></Label>
            <Textarea
              id="reason"
              placeholder="Why is this employee being transferred?"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              className="resize-none min-h-[80px]"
            />
          </div>

          {/* Salary / Designation changes (if applicable) */}
          <div className="space-y-3 border border-gray-100 rounded-2xl p-4 bg-gray-50">
            <p className="text-sm font-semibold text-gray-700">Salary / Designation Changes <span className="text-gray-400 font-normal">(if applicable)</span></p>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Old Basic Salary</Label>
                <Input
                  value={selectedEmployee?.basicSalary ?? ""}
                  placeholder="Select an employee first"
                  readOnly
                  disabled
                  className="bg-gray-100 text-gray-500 cursor-not-allowed"
                />
              </div>
              <div className="space-y-2">
                <Label>New Basic Salary</Label>
                <Input
                  placeholder="e.g. 1500"
                  value={newBasicSalary}
                  onChange={(e) => setNewBasicSalary(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Old Grade</Label>
                <Input
                  value={selectedEmployee?.grade ?? ""}
                  placeholder="Select an employee first"
                  readOnly
                  disabled
                  className="bg-gray-100 text-gray-500 cursor-not-allowed"
                />
              </div>
              <div className="space-y-2">
                <Label>New Grade</Label>
                <Select value={newGrade} onValueChange={setNewGrade}>
                  <SelectTrigger className="cursor-pointer bg-white">
                    <SelectValue placeholder="Select grade..." />
                  </SelectTrigger>
                  <SelectContent>
                    {GRADE_OPTIONS.map((g) => (
                      <SelectItem key={g} value={g} className="cursor-pointer">{g}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Old Department</Label>
                <Input
                  value={selectedEmployee?.department?.name.replace(/_/g, " ") ?? ""}
                  placeholder="Select an employee first"
                  readOnly
                  disabled
                  className="bg-gray-100 text-gray-500 cursor-not-allowed"
                />
              </div>
              <div className="space-y-2">
                <Label>New Department <span className="text-gray-400">(to filter designations)</span></Label>
                <Select
                  value={selectedDeptId}
                  onValueChange={(v) => { setSelectedDeptId(v); setNewDesignationId(""); }}
                >
                  <SelectTrigger className="cursor-pointer bg-white">
                    <SelectValue placeholder="Select department..." />
                  </SelectTrigger>
                  <SelectContent>
                    {departments.map((d) => (
                      <SelectItem key={d.id} value={d.id} className="cursor-pointer">
                        {d.name.replace(/_/g, " ")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Old Designation</Label>
                <Input
                  value={
                    selectedEmployee?.designation
                      ? `${selectedEmployee.designation.title}${selectedEmployee.designation.level ? ` (${selectedEmployee.designation.level})` : ""}`
                      : ""
                  }
                  placeholder="Select an employee first"
                  readOnly
                  disabled
                  className="bg-gray-100 text-gray-500 cursor-not-allowed"
                />
              </div>
              <div className="space-y-2">
                <Label>New Designation</Label>
                <Select value={newDesignationId} onValueChange={setNewDesignationId} disabled={!selectedDeptId}>
                  <SelectTrigger className="cursor-pointer bg-white">
                    <SelectValue placeholder={selectedDeptId ? "Select designation..." : "Select department first"} />
                  </SelectTrigger>
                  <SelectContent>
                    {designationsForDept.map((des) => (
                      <SelectItem key={des.id} value={des.id} className="cursor-pointer">
                        {des.title}{des.level ? ` (${des.level})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* Remarks */}
          <div className="space-y-2">
            <Label htmlFor="remarks">Remarks <span className="text-gray-400">(Optional)</span></Label>
            <Textarea
              id="remarks"
              placeholder="Any additional notes..."
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="resize-none min-h-[100px]"
            />
          </div>

          {/* Info box */}
          <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-4 text-sm text-indigo-900">
            <p className="font-semibold mb-1">What happens next?</p>
            <ol className="list-decimal pl-4 space-y-1 text-xs text-indigo-700">
              <li>HRBP Head reviews and approves the request</li>
              <li>HR Ops prepares the Internal Transfer Letter; GM approves and signs it</li>
              <li>Current division completes the Move-Out checklist</li>
              <li>New division completes Move-In and the employee is activated in the new subdivision</li>
            </ol>
          </div>

          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => router.back()}
              className="flex-1 rounded-xl cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                loading ||
                !selectedEmployee ||
                !toSubdivisionCode ||
                !effectiveTransferDate ||
                !reason.trim()
              }
              className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white gap-2 rounded-xl cursor-pointer"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Send className="h-4 w-4" /> Submit Request</>}
            </Button>
          </div>
        </form>
      )}
    </div>
    </div>
  );
}
