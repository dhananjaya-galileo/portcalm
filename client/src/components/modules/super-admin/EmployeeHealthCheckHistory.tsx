"use client";

import { useEffect, useState } from "react";
import { Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  addEmployeeHealthCheckHistory,
  getEmployeeHealthCheckHistories,
  updateEmployeeHealthCheckHistory,
  type HealthCheckHistoryRecord,
} from "@/api/employee";
import { FormField } from "./EmployeeMovementActions";

const RESULT_STATUS_OPTIONS = [
  { value: "PENDING", label: "Pending" },
  { value: "COMPLETED", label: "Completed" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
];

const EMPTY_FORM = {
  healthCheckPassedDate: "",
  healthCheckAppointment: "",
  healthCheckAppointmentTime: "",
  healthCheckResultStatus: "",
};

const ymd = (v?: string | null) => v?.slice(0, 10) ?? "";

// Dates are stored at UTC midnight, so display them in UTC to avoid shifting the day.
const formatDate = (v?: string | null) =>
  v ? new Date(v).toLocaleDateString(undefined, { timeZone: "UTC" }) : "—";

export default function EmployeeHealthCheckHistory({
  employeeId,
  hasSelfVisa,
  readOnly = false,
}: {
  employeeId: string;
  hasSelfVisa: boolean;
  readOnly?: boolean;
}) {
  const [records, setRecords] = useState<HealthCheckHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [dateError, setDateError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    try {
      const res = await getEmployeeHealthCheckHistories(employeeId);
      setRecords(res?.data ?? []);
    } catch {
      toast.error("Failed to load health check history");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeId]);

  const openDialog = (record?: HealthCheckHistoryRecord) => {
    setEditingId(record?.id ?? null);
    setForm(
      record
        ? {
            healthCheckPassedDate: ymd(record.healthCheckPassedDate),
            healthCheckAppointment: ymd(record.healthCheckAppointment),
            healthCheckAppointmentTime: record.healthCheckAppointmentTime ?? "",
            healthCheckResultStatus: record.healthCheckResultStatus ?? "",
          }
        : EMPTY_FORM,
    );
    setDateError(undefined);
    setDialogOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.healthCheckPassedDate) {
      setDateError("Passed date is required.");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        healthCheckPassedDate: form.healthCheckPassedDate,
        healthCheckAppointment: form.healthCheckAppointment || undefined,
        healthCheckAppointmentTime: form.healthCheckAppointmentTime || undefined,
        healthCheckResultStatus: form.healthCheckResultStatus || undefined,
      };
      const res = editingId
        ? await updateEmployeeHealthCheckHistory(employeeId, editingId, payload)
        : await addEmployeeHealthCheckHistory(employeeId, payload);
      toast.success(res.message);
      setDialogOpen(false);
      await load();
    } catch (e) {
      toast.error((e as { message?: string })?.message ?? "Failed to save health check history");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mb-4 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Health check history</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Onboarding billing uses the oldest passed date listed here. With no history, it uses the current passed date on the visa.
          </p>
        </div>
        {hasSelfVisa && !readOnly && (
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => openDialog()}>
            <Plus className="h-4 w-4" />
            Add history
          </Button>
        )}
      </div>

      <div className="mt-4">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading...
          </div>
        ) : records.length === 0 ? (
          <p className="text-sm text-slate-500">No health check history</p>
        ) : (
          records.map((record, i) => (
            <div
              key={record.id}
              className="flex items-start justify-between gap-2 border-b border-slate-100 py-3 first:pt-0 last:border-0 last:pb-0"
            >
              <div>
                <p className="text-sm font-medium text-slate-900">
                  Passed on {formatDate(record.healthCheckPassedDate)}
                  {i === 0 && record.healthCheckPassedDate && (
                    <span className="ml-2 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                      Used for billing
                    </span>
                  )}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Appointment: {formatDate(record.healthCheckAppointment)}
                  {record.healthCheckAppointmentTime ? ` at ${record.healthCheckAppointmentTime}` : ""}
                  {" · "}
                  Result: {record.healthCheckResultStatus ?? "—"}
                </p>
              </div>
              {!readOnly && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 px-2 text-xs text-slate-600"
                  onClick={() => openDialog(record)}
                >
                  <Pencil className="h-3 w-3" />
                  Edit
                </Button>
              )}
            </div>
          ))
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit health check history" : "Add health check history"}</DialogTitle>
            <DialogDescription>
              Once this change is applied, re-run billing for the affected period so onboarding billing picks it up.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <FormField label="Passed date" required error={dateError}>
              <Input
                type="date"
                value={form.healthCheckPassedDate}
                onChange={(e) => {
                  setDateError(undefined);
                  setForm((f) => ({ ...f, healthCheckPassedDate: e.target.value }));
                }}
              />
            </FormField>
            <FormField label="Appointment date">
              <Input
                type="date"
                value={form.healthCheckAppointment}
                onChange={(e) => setForm((f) => ({ ...f, healthCheckAppointment: e.target.value }))}
              />
            </FormField>
            <FormField label="Appointment time">
              <Input
                type="time"
                value={form.healthCheckAppointmentTime}
                onChange={(e) => setForm((f) => ({ ...f, healthCheckAppointmentTime: e.target.value }))}
              />
            </FormField>
            <FormField label="Result status">
              <select
                value={form.healthCheckResultStatus}
                onChange={(e) => setForm((f) => ({ ...f, healthCheckResultStatus: e.target.value }))}
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              >
                <option value="">— Select —</option>
                {RESULT_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </FormField>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} disabled={submitting} className="gap-2">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingId ? "Save changes" : "Add history"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
