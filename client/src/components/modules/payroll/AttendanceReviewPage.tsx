"use client";

import { useCallback, useState } from "react";
import { useAuthStore } from "@/store/auth/auth.store";
import { AlertTriangle, ClipboardCheck, RefreshCw, CheckCircle, XCircle, Eye } from "lucide-react";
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
  getAttendanceByCycle,
  validateAttendance,
  advancePayrollCycle,
  PayrollCycle,
  PayrollAttendance,
  AttendanceValidationResult,
} from "@/api/payroll";
import toast from "react-hot-toast";
import { CyclePicker } from "./CyclePicker";

export default function AttendanceReviewPage() {
  const auth = useAuthStore((s) => s.auth);
  const divisionSubdivisionCode = auth?.user?.getDivisionDetails?.[0]?.subdivisions?.[0]?.lobCode as string | undefined;

  const [selectedCycleId, setSelectedCycleId] = useState("");
  const [attendance, setAttendance] = useState<PayrollAttendance[]>([]);
  const [validation, setValidation] = useState<AttendanceValidationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [showReject, setShowReject] = useState(false);
  const [rejectComment, setRejectComment] = useState("");
  const [rejecting, setRejecting] = useState(false);

  const loadData = useCallback(async (cycleId: string) => {
    setLoading(true);
    try {
      const [attRes, valRes] = await Promise.all([
        getAttendanceByCycle(cycleId),
        validateAttendance(cycleId).catch(() => null),
      ]);
      setAttendance(attRes?.data || []);
      setValidation(valRes?.data ?? null);
    } catch {
      toast.error("Failed to load attendance data");
    } finally {
      setLoading(false);
    }
  }, []);

  if (!divisionSubdivisionCode) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6 flex items-center justify-center">
        <div className="text-center">
          <AlertTriangle className="h-12 w-12 mx-auto mb-4 text-amber-400" />
          <h2 className="text-lg font-semibold text-slate-700 mb-1">Not Assigned to a Sub Division</h2>
          <p className="text-sm text-slate-500">You are not assigned to any sub division. Please contact your administrator.</p>
        </div>
      </div>
    );
  }

  const handleCycleChange = (id: string) => {
    setSelectedCycleId(id);
    if (id) loadData(id);
  };

  const handleApprove = async () => {
    if (!selectedCycleId) return;
    setAdvancing(true);
    try {
      await advancePayrollCycle(selectedCycleId, "APPROVED");
      toast.success("Attendance approved — cycle moved to Payroll Processing");
      setSelectedCycleId("");
      setAttendance([]);
      setValidation(null);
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
      toast.success("Attendance rejected — cycle returned to Draft");
      setSelectedCycleId("");
      setAttendance([]);
      setValidation(null);
      setShowReject(false);
    } catch (e: any) {
      toast.error(e?.message || "Failed to reject");
    } finally {
      setRejecting(false);
    }
  };

  const fmt = (v?: string | number) =>
    parseFloat(String(v || 0)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      <div className="mb-6 flex items-center gap-3">
        <ClipboardCheck className="h-6 w-6 text-blue-600" />
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Attendance Review</h1>
          <p className="text-sm text-slate-500">Review and approve or reject submitted attendance</p>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap items-end gap-4">
        <CyclePicker
          value={selectedCycleId}
          onChange={(id) => handleCycleChange(id)}
          statuses={["ATTENDANCE_REVIEW"]}
          cyclePlaceholder="Select cycle pending review"
          lockSubdivisionCode={divisionSubdivisionCode}
        />
        {selectedCycleId && (
          <Button variant="outline" size="sm" onClick={() => loadData(selectedCycleId)}>
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
        )}
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <RefreshCw className="h-4 w-4 animate-spin" /> Loading…
        </div>
      )}

      {!selectedCycleId && !loading && (
        <div className="text-center py-16 text-slate-400">
          <ClipboardCheck className="h-12 w-12 mx-auto mb-3 opacity-40" />
          <p>No cycles pending attendance review</p>
        </div>
      )}

      {selectedCycleId && !loading && (
        <div className="space-y-4">
          {/* Validation summary */}
          {validation && (
            <div className={`rounded-xl border p-4 ${validation.valid ? "border-green-200 bg-green-50" : "border-amber-200 bg-amber-50"}`}>
              <div className="flex items-center gap-2 mb-2">
                {validation.valid
                  ? <CheckCircle className="h-5 w-5 text-green-600" />
                  : <XCircle className="h-5 w-5 text-amber-600" />}
                <span className="font-semibold text-slate-800">
                  Validation {validation.valid ? "Passed" : "Issues Found"}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-4 text-sm">
                <div>
                  <p className="text-slate-500">Expected Working Days</p>
                  <p className="font-medium">{validation.expectedWorkingDays ?? "—"}</p>
                </div>
                <div>
                  <p className="text-slate-500">Total Employees</p>
                  <p className="font-medium">{validation.totalEmployees}</p>
                </div>
                <div>
                  <p className="text-slate-500">Attendance Submitted</p>
                  <p className="font-medium">{validation.attendanceSubmitted}</p>
                </div>
              </div>
              {validation.missingEmployees.length > 0 && (
                <div className="mt-3">
                  <p className="text-sm font-medium text-amber-700 mb-1">Missing employees:</p>
                  <p className="text-sm text-amber-600">{validation.missingEmployees.join(", ")}</p>
                </div>
              )}
              {validation.issues.length > 0 && (
                <div className="mt-3 space-y-1">
                  {validation.issues.map((issue) => (
                    <div key={issue.employeeId} className="text-sm text-amber-700">
                      <span className="font-medium">{issue.fullName}</span>: {issue.issues.join("; ")}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Attendance table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
              <span className="font-medium text-slate-800">
                Attendance Records ({attendance.length} employees)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-left">Employee</th>
                    <th className="px-4 py-3 text-right">No Pay</th>
                    <th className="px-4 py-3 text-right">OT Hrs</th>
                    <th className="px-4 py-3 text-right">Double OT</th>
                    <th className="px-4 py-3 text-right">PH Days</th>
                    <th className="px-4 py-3 text-right">Late (min)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attendance.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        No attendance records found
                      </td>
                    </tr>
                  )}
                  {attendance.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">{a.employee?.fullName || a.employeeId}</p>
                        <p className="text-xs text-slate-400">{a.employee?.employeeNo}</p>
                      </td>
                      <td className="px-4 py-3 text-right">{a.noPayDays}</td>
                      <td className="px-4 py-3 text-right">{a.otHours}</td>
                      <td className="px-4 py-3 text-right">{a.doubleOtHours}</td>
                      <td className="px-4 py-3 text-right">{a.phDays}</td>
                      <td className="px-4 py-3 text-right">{a.lateMinutes ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <Button
              className="bg-green-600 hover:bg-green-700"
              onClick={handleApprove}
              disabled={advancing || rejecting}
            >
              {advancing ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
              Approve Attendance
            </Button>
            <Button
              variant="outline"
              className="border-red-300 text-red-600 hover:bg-red-50"
              onClick={() => setShowReject(true)}
              disabled={advancing || rejecting}
            >
              <XCircle className="mr-2 h-4 w-4" /> Reject
            </Button>
          </div>
        </div>
      )}

      <Dialog open={showReject} onOpenChange={setShowReject}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Attendance</DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Reason for rejection</label>
            <Textarea
              placeholder="Explain what needs to be corrected…"
              value={rejectComment}
              onChange={(e) => setRejectComment(e.target.value)}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowReject(false)}>Cancel</Button>
            <Button
              className="bg-red-600 hover:bg-red-700"
              onClick={handleReject}
              disabled={rejecting}
            >
              {rejecting ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : null}
              Confirm Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
