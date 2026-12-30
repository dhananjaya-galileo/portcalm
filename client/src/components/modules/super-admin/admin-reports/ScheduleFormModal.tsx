"use client";

import React, { useEffect, useState } from "react";
import { X, Plus, Loader2 } from "lucide-react";
import {
  createReportSchedule,
  updateReportSchedule,
  getAdminReportCatalog,
  getAdminReportFilterOptions,
  AdminReportDefinition,
  AdminReportFilters,
  AdminReportKey,
  ReportFrequency,
  ReportSchedule,
  FilterOptions,
} from "@/api/super-admin/adminReports";

interface Props {
  schedule: ReportSchedule | null;
  onClose: () => void;
  onSaved: (schedule: ReportSchedule) => void;
}

export default function ScheduleFormModal({ schedule, onClose, onSaved }: Props) {
  const [name, setName] = useState(schedule?.name ?? "");
  const [reportKeys, setReportKeys] = useState<AdminReportKey[]>(
    schedule?.reportKeys ?? [],
  );
  const [recipients, setRecipients] = useState<string[]>(
    schedule?.recipients ?? [""],
  );
  const [frequency, setFrequency] = useState<ReportFrequency>(
    schedule?.frequency ?? "DAILY",
  );
  const [scheduledTime, setScheduledTime] = useState(
    schedule?.scheduledTime ?? "09:00",
  );
  const [scheduledDay, setScheduledDay] = useState<number>(
    schedule?.scheduledDay ?? 1,
  );
  const [cronExpression, setCronExpression] = useState(
    schedule?.cronExpression ?? "0 9 * * *",
  );
  const [filters, setFilters] = useState<AdminReportFilters>(
    schedule?.filters ?? {},
  );
  const [catalog, setCatalog] = useState<AdminReportDefinition[]>([]);
  const [filterOptions, setFilterOptions] = useState<FilterOptions | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getAdminReportCatalog(), getAdminReportFilterOptions()]).then(
      ([cat, opts]) => {
        setCatalog(cat);
        setFilterOptions(opts);
      },
    );
  }, []);

  const toggleReportKey = (key: AdminReportKey) => {
    setReportKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const validRecipients = recipients.filter((r) => r.trim() && r.includes("@"));
    if (!name.trim()) {
      setError("Schedule name is required");
      return;
    }
    if (reportKeys.length === 0) {
      setError("Select at least one report");
      return;
    }
    if (validRecipients.length === 0) {
      setError("Add at least one valid email recipient");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        reportKeys,
        filters,
        recipients: validRecipients,
        frequency,
        scheduledTime,
        scheduledDay: frequency === "DAILY" ? undefined : scheduledDay,
        cronExpression: frequency === "CUSTOM" ? cronExpression : undefined,
        isActive: true,
      };

      const saved = schedule
        ? await updateReportSchedule(schedule.id, payload)
        : await createReportSchedule(payload);
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save schedule");
    } finally {
      setSaving(false);
    }
  };

  const subdivisions =
    filterOptions?.divisions.find((d) => d.code === filters.divisionCode)
      ?.subdivisions ?? [];

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-slate-200">
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 bg-slate-50/50">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {schedule ? "Edit Schedule" : "New Scheduled Report"}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Configure reports, recipients, and delivery frequency
            </p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-lg text-slate-500">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg">{error}</div>
          )}

          <div>
            <label className="text-sm font-medium text-gray-700">Schedule Name</label>
            <input
              type="text"
              className="w-full mt-1 border rounded-lg px-3 py-2 text-sm"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Weekly User Summary"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-gray-700">Reports to Include</label>
            <div className="mt-2 grid grid-cols-2 gap-2 max-h-40 overflow-y-auto">
              {catalog.map((report) => (
                <label
                  key={report.key}
                  className="flex items-center gap-2 text-sm p-2 rounded border cursor-pointer hover:bg-gray-50"
                >
                  <input
                    type="checkbox"
                    checked={reportKeys.includes(report.key)}
                    onChange={() => toggleReportKey(report.key)}
                  />
                  {report.label}
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="text-sm font-medium text-gray-700">Email Recipients</label>
            <div className="mt-2 space-y-2">
              {recipients.map((email, idx) => (
                <div key={idx} className="flex gap-2">
                  <input
                    type="email"
                    className="flex-1 border rounded-lg px-3 py-2 text-sm"
                    value={email}
                    onChange={(e) => {
                      const next = [...recipients];
                      next[idx] = e.target.value;
                      setRecipients(next);
                    }}
                    placeholder="recipient@company.com"
                  />
                  {recipients.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setRecipients((r) => r.filter((_, i) => i !== idx))
                      }
                      className="px-2 text-red-600 hover:bg-red-50 rounded"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => setRecipients((r) => [...r, ""])}
                className="flex items-center gap-1 text-sm text-blue-600 hover:underline"
              >
                <Plus size={14} />
                Add recipient
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium text-gray-700">Frequency</label>
              <select
                className="w-full mt-1 border rounded-lg px-3 py-2 text-sm"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as ReportFrequency)}
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="CUSTOM">Custom (Cron)</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700">Delivery Time</label>
              <input
                type="time"
                className="w-full mt-1 border rounded-lg px-3 py-2 text-sm"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
              />
            </div>
          </div>

          {frequency === "WEEKLY" && (
            <div>
              <label className="text-sm font-medium text-gray-700">Day of Week</label>
              <select
                className="w-full mt-1 border rounded-lg px-3 py-2 text-sm"
                value={scheduledDay}
                onChange={(e) => setScheduledDay(parseInt(e.target.value, 10))}
              >
                {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map(
                  (day, idx) => (
                    <option key={day} value={idx}>
                      {day}
                    </option>
                  ),
                )}
              </select>
            </div>
          )}

          {frequency === "MONTHLY" && (
            <div>
              <label className="text-sm font-medium text-gray-700">Day of Month</label>
              <input
                type="number"
                min={1}
                max={31}
                className="w-full mt-1 border rounded-lg px-3 py-2 text-sm"
                value={scheduledDay}
                onChange={(e) => setScheduledDay(parseInt(e.target.value, 10))}
              />
            </div>
          )}

          {frequency === "CUSTOM" && (
            <div>
              <label className="text-sm font-medium text-gray-700">Cron Expression</label>
              <input
                type="text"
                className="w-full mt-1 border rounded-lg px-3 py-2 text-sm font-mono"
                value={cronExpression}
                onChange={(e) => setCronExpression(e.target.value)}
                placeholder="0 9 * * 1"
              />
              <p className="text-xs text-gray-400 mt-1">
                Format: minute hour day-of-month month day-of-week
              </p>
            </div>
          )}

          <div>
            <label className="text-sm font-medium text-gray-700">Report Filters (optional)</label>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <input
                type="date"
                className="border rounded-lg px-3 py-2 text-sm"
                value={filters.fromDate ?? ""}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, fromDate: e.target.value || undefined }))
                }
                placeholder="From date"
              />
              <input
                type="date"
                className="border rounded-lg px-3 py-2 text-sm"
                value={filters.toDate ?? ""}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, toDate: e.target.value || undefined }))
                }
                placeholder="To date"
              />
              <select
                className="border rounded-lg px-3 py-2 text-sm"
                value={filters.divisionCode ?? ""}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    divisionCode: e.target.value || undefined,
                    subdivisionCode: undefined,
                  }))
                }
              >
                <option value="">All Divisions</option>
                {filterOptions?.divisions.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select
                className="border rounded-lg px-3 py-2 text-sm"
                value={filters.subdivisionCode ?? ""}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    subdivisionCode: e.target.value || undefined,
                  }))
                }
                disabled={!filters.divisionCode}
              >
                <option value="">All Subdivisions</option>
                {subdivisions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border rounded-lg text-sm hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 shadow-sm"
            >
              {saving && <Loader2 size={16} className="animate-spin" />}
              {schedule ? "Update Schedule" : "Create Schedule"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
