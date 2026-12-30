"use client";

import { useCallback, useState } from "react";
import { AlertTriangle, RefreshCw, CheckCircle, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  getExceptionsByCycle,
  raiseException,
  resolveException,
  getAttendanceByCycle,
  PayrollException,
  ExceptionType,
  PayrollAttendance,
} from "@/api/payroll";
import { CyclePicker } from "./CyclePicker";
import toast from "react-hot-toast";

const EXCEPTION_TYPE_LABELS: Record<ExceptionType, string> = {
  DISCREPANCY: "Discrepancy",
  MISSING_PAYROLL: "Missing Payroll",
};

export default function PayrollExceptionsPage() {
  const [selectedCycleId, setSelectedCycleId] = useState("");
  const [exceptions, setExceptions] = useState<PayrollException[]>([]);
  const [loading, setLoading] = useState(false);

  // Raise exception dialog
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [employees, setEmployees] = useState<PayrollAttendance[]>([]);
  const [raiseEmployeeId, setRaiseEmployeeId] = useState("");
  const [raiseType, setRaiseType] = useState<ExceptionType>("DISCREPANCY");
  const [raiseDesc, setRaiseDesc] = useState("");
  const [raising, setRaising] = useState(false);

  // Resolve dialog
  const [resolveTarget, setResolveTarget] = useState<PayrollException | null>(null);
  const [resolveNote, setResolveNote] = useState("");
  const [resolving, setResolving] = useState(false);

  const loadExceptions = useCallback(async (cycleId: string) => {
    if (!cycleId) return;
    setLoading(true);
    try {
      const res = await getExceptionsByCycle(cycleId);
      setExceptions(res?.data || []);
    } catch {
      toast.error("Failed to load exceptions");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleCycleChange = async (id: string) => {
    setSelectedCycleId(id);
    loadExceptions(id);
    getAttendanceByCycle(id)
      .then((res) => setEmployees(res?.data || []))
      .catch(() => {});
  };

  const handleRaise = async () => {
    if (!raiseEmployeeId || !raiseDesc.trim()) {
      toast.error("Employee and description are required");
      return;
    }
    setRaising(true);
    try {
      await raiseException({ cycleId: selectedCycleId, employeeId: raiseEmployeeId, type: raiseType, description: raiseDesc });
      toast.success("Exception raised");
      setRaiseOpen(false);
      setRaiseEmployeeId("");
      setRaiseDesc("");
      setRaiseType("DISCREPANCY");
      loadExceptions(selectedCycleId);
    } catch (e: any) {
      toast.error(e?.message || "Failed to raise exception");
    } finally {
      setRaising(false);
    }
  };

  const handleResolve = async () => {
    if (!resolveTarget) return;
    setResolving(true);
    try {
      await resolveException(resolveTarget.id, resolveNote);
      toast.success("Exception resolved");
      setResolveTarget(null);
      setResolveNote("");
      loadExceptions(selectedCycleId);
    } catch (e: any) {
      toast.error(e?.message || "Failed to resolve exception");
    } finally {
      setResolving(false);
    }
  };

  const open = exceptions.filter((e) => e.status === "OPEN");
  const resolved = exceptions.filter((e) => e.status === "RESOLVED");

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <AlertTriangle className="h-6 w-6 text-amber-500" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Payroll Exceptions</h1>
            <p className="text-sm text-slate-500">Flag and resolve payroll discrepancies</p>
          </div>
        </div>
        {selectedCycleId && (
          <Button onClick={() => setRaiseOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> Raise Exception
          </Button>
        )}
      </div>

      <div className="mb-6 flex flex-wrap items-end gap-4">
        <CyclePicker value={selectedCycleId} onChange={(id) => handleCycleChange(id)} />
        {selectedCycleId && (
          <Button variant="outline" size="sm" onClick={() => loadExceptions(selectedCycleId)}>
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
        )}
        {selectedCycleId && !loading && (
          <span className="text-sm text-slate-500">
            {open.length} open · {resolved.length} resolved
          </span>
        )}
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <RefreshCw className="h-4 w-4 animate-spin" /> Loading…
        </div>
      )}

      {!selectedCycleId && !loading && (
        <div className="text-center py-16 text-slate-400">
          <AlertTriangle className="h-12 w-12 mx-auto mb-3 opacity-40" />
          <p>Select a payroll cycle to view exceptions</p>
        </div>
      )}

      {selectedCycleId && !loading && exceptions.length === 0 && (
        <div className="text-center py-16 text-slate-400">
          <CheckCircle className="h-12 w-12 mx-auto mb-3 opacity-40" />
          <p>No exceptions found for this cycle</p>
        </div>
      )}

      {exceptions.length > 0 && (
        <div className="space-y-3 max-w-3xl">
          {exceptions.map((ex) => (
            <div
              key={ex.id}
              className={`rounded-xl border p-4 shadow-sm ${
                ex.status === "OPEN"
                  ? "border-amber-200 bg-amber-50"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        ex.status === "OPEN"
                          ? "bg-amber-100 text-amber-700"
                          : "bg-green-100 text-green-700"
                      }`}
                    >
                      {ex.status}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                      {EXCEPTION_TYPE_LABELS[ex.type]}
                    </span>
                  </div>
                  <p className="font-medium text-slate-800">
                    {ex.employee?.fullName || ex.employeeId}
                    {ex.employee?.employeeNo && (
                      <span className="ml-2 text-sm font-normal text-slate-500">
                        #{ex.employee.employeeNo}
                      </span>
                    )}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">{ex.description}</p>
                  {ex.resolutionNote && (
                    <p className="mt-1 text-sm text-slate-400 italic">
                      Resolution: {ex.resolutionNote}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-slate-400">
                    Raised {new Date(ex.createdAt).toLocaleDateString()}
                    {ex.resolvedAt && ` · Resolved ${new Date(ex.resolvedAt).toLocaleDateString()}`}
                  </p>
                </div>
                {ex.status === "OPEN" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-green-400 text-green-700 hover:bg-green-50"
                    onClick={() => { setResolveTarget(ex); setResolveNote(""); }}
                  >
                    <CheckCircle className="mr-1.5 h-4 w-4" /> Resolve
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Raise Exception Dialog */}
      <Dialog open={raiseOpen} onOpenChange={setRaiseOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Raise Payroll Exception</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Employee</label>
              <SearchableSelect
                options={employees.map((e) => ({ value: e.employeeId, label: `${e.employee?.fullName || e.employeeId} — ${e.employee?.employeeNo}` }))}
                value={raiseEmployeeId}
                onValueChange={setRaiseEmployeeId}
                placeholder="Select employee"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Exception Type</label>
              <SearchableSelect
                options={[
                  { value: "DISCREPANCY", label: "Discrepancy" },
                  { value: "MISSING_PAYROLL", label: "Missing Payroll" },
                ]}
                value={raiseType}
                onValueChange={(v) => setRaiseType(v as ExceptionType)}
                placeholder="Select type"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Description</label>
              <Textarea
                placeholder="Describe the issue…"
                value={raiseDesc}
                onChange={(e) => setRaiseDesc(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRaiseOpen(false)}>Cancel</Button>
            <Button onClick={handleRaise} disabled={raising}>
              {raising ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : null}
              Raise Exception
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Resolve Dialog */}
      <Dialog open={!!resolveTarget} onOpenChange={() => setResolveTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Resolve Exception</DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Resolution Note</label>
            <Textarea
              placeholder="Describe how this was resolved…"
              value={resolveNote}
              onChange={(e) => setResolveNote(e.target.value)}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setResolveTarget(null)}>Cancel</Button>
            <Button
              className="bg-green-600 hover:bg-green-700"
              onClick={handleResolve}
              disabled={resolving}
            >
              {resolving ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : null}
              Mark Resolved
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
