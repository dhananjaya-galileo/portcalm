"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Plus,
  Trash2,
  Edit,
  Send,
  Power,
  PowerOff,
  Loader2,
  Clock,
  Mail,
  FileText,
  Calendar,
  ChevronRight,
  AlertCircle,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  listReportSchedules,
  getReportSchedule,
  deleteReportSchedule,
  toggleReportSchedule,
  sendReportScheduleNow,
  ReportSchedule,
  RecipientDeliveryResult,
} from "@/api/super-admin/adminReports";
import ScheduleFormModal from "./ScheduleFormModal";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function frequencyLabel(schedule: ReportSchedule) {
  switch (schedule.frequency) {
    case "DAILY":
      return `Every day at ${schedule.scheduledTime}`;
    case "WEEKLY":
      return `Every ${DAY_NAMES[schedule.scheduledDay ?? 1]} at ${schedule.scheduledTime}`;
    case "MONTHLY":
      return `Day ${schedule.scheduledDay ?? 1} of each month at ${schedule.scheduledTime}`;
    case "CUSTOM":
      return `Custom cron: ${schedule.cronExpression ?? "N/A"}`;
    default:
      return schedule.frequency;
  }
}

function RunStatusBadge({ status }: { status: string }) {
  if (status === "SUCCESS") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
        <CheckCircle2 size={12} /> Sent
      </span>
    );
  }
  if (status === "QUEUED") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
        <Clock size={12} /> Queued
      </span>
    );
  }
  if (status === "PARTIAL") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
        <AlertCircle size={12} /> Partial
      </span>
    );
  }
  if (status === "FAILED") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 bg-red-50 px-2 py-0.5 rounded-full">
        <XCircle size={12} /> Failed
      </span>
    );
  }
  if (status === "SCHEDULED") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 bg-violet-50 px-2 py-0.5 rounded-full">
        <Calendar size={12} /> Scheduled
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
      <Clock size={12} /> Pending
    </span>
  );
}

function RecipientStatusIcon({ status }: { status: RecipientDeliveryResult["status"] }) {
  if (status === "SENT") return <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />;
  if (status === "FAILED") return <XCircle size={14} className="text-red-600 shrink-0" />;
  return <Clock size={14} className="text-blue-600 shrink-0" />;
}

export default function ScheduledReportsTab() {
  const [schedules, setSchedules] = useState<ReportSchedule[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<ReportSchedule | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<ReportSchedule | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const loadSchedules = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await listReportSchedules();
      setSchedules(data);
      setSelectedId((prev) => {
        if (data.length === 0) return null;
        if (prev && data.some((s) => s.id === prev)) return prev;
        return data[0].id;
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load schedules";
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const detail = await getReportSchedule(id);
      setSelectedDetail(detail);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load schedule details";
      toast.error(msg);
      setSelectedDetail(schedules.find((s) => s.id === id) ?? null);
    } finally {
      setDetailLoading(false);
    }
  }, [schedules]);

  useEffect(() => {
    loadSchedules();
  }, [loadSchedules]);

  useEffect(() => {
    if (selectedId) {
      loadDetail(selectedId);
    } else {
      setSelectedDetail(null);
    }
  }, [selectedId, loadDetail]);

  const hasQueuedDeliveries =
    selectedDetail?.runs?.some(
      (run) =>
        run.status === "QUEUED" ||
        (run.deliveryDetails ?? []).some((d) => d.status === "QUEUED"),
    ) ?? false;

  // Refresh while waiting for cron or for queued emails to finish sending
  useEffect(() => {
    if (!selectedId || !selectedDetail) return;

    const nextRunMs = selectedDetail.nextRunAt
      ? new Date(selectedDetail.nextRunAt).getTime()
      : null;
    const msUntilRun = nextRunMs != null ? nextRunMs - Date.now() : null;
    const awaitingScheduledRun =
      selectedDetail.isActive &&
      msUntilRun != null &&
      msUntilRun <= 20 * 60 * 1000 &&
      msUntilRun >= -20 * 60 * 1000;

    if (!awaitingScheduledRun && !hasQueuedDeliveries) return;

    const interval = setInterval(() => {
      loadDetail(selectedId);
    }, 15000);

    return () => clearInterval(interval);
  }, [selectedId, selectedDetail, hasQueuedDeliveries, loadDetail]);

  const handleSelect = (id: string) => {
    setSelectedId(id);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this scheduled report?")) return;
    setActionLoading(id);
    try {
      await deleteReportSchedule(id);
      toast.success("Schedule deleted");
      if (selectedId === id) {
        setSelectedId(null);
        setSelectedDetail(null);
      }
      await loadSchedules();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggle = async (id: string, isActive: boolean) => {
    setActionLoading(id);
    try {
      await toggleReportSchedule(id, !isActive);
      toast.success(isActive ? "Schedule disabled" : "Schedule enabled");
      await loadSchedules();
      if (selectedId === id) await loadDetail(id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setActionLoading(null);
    }
  };

  const handleSendNow = async (id: string) => {
    setActionLoading(id);
    try {
      const result = await sendReportScheduleNow(id);
      if (result.success) {
        toast.success(result.message || "Report email(s) sent successfully");
      } else {
        toast.error(result.message || "Some or all emails failed to send");
      }
      await loadSchedules();
      if (selectedId === id) await loadDetail(id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Send failed");
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          Automate report delivery to one or more email recipients on a recurring schedule.
        </p>
        <button
          onClick={() => {
            setEditingSchedule(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 shadow-sm transition-colors"
        >
          <Plus size={16} />
          New Schedule
        </button>
      </div>

      {loadError && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-red-50 border border-red-100 text-red-700 text-sm">
          <AlertCircle size={18} className="shrink-0" />
          <div>
            <p className="font-medium">Could not load schedules</p>
            <p className="text-red-600/80 mt-0.5">{loadError}</p>
          </div>
          <button
            onClick={loadSchedules}
            className="ml-auto px-3 py-1.5 bg-white border border-red-200 rounded-lg text-xs font-medium hover:bg-red-50"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-24">
          <Loader2 className="animate-spin text-slate-400" size={36} />
        </div>
      ) : schedules.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-16 text-center">
          <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-4">
            <Clock size={32} className="text-slate-400" />
          </div>
          <h3 className="text-lg font-semibold text-slate-900">No scheduled reports</h3>
          <p className="text-slate-500 text-sm mt-1 max-w-sm mx-auto">
            Create a schedule to automatically email analytics reports to your team.
          </p>
          <button
            onClick={() => setModalOpen(true)}
            className="mt-6 inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
          >
            <Plus size={16} />
            Create first schedule
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 min-h-[520px]">
          {/* Schedule list */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/80">
              <h3 className="text-sm font-semibold text-slate-700">
                Schedules ({schedules.length})
              </h3>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {schedules.map((schedule) => {
                const isSelected = selectedId === schedule.id;
                return (
                  <button
                    key={schedule.id}
                    type="button"
                    onClick={() => handleSelect(schedule.id)}
                    className={`w-full text-left px-4 py-4 transition-colors hover:bg-slate-50 focus:outline-none focus:bg-blue-50 ${
                      isSelected ? "bg-blue-50 border-l-4 border-l-blue-600" : "border-l-4 border-l-transparent"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-slate-900 truncate">
                            {schedule.name}
                          </span>
                          <span
                            className={`text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded ${
                              schedule.isActive
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {schedule.isActive ? "Active" : "Off"}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1 truncate">
                          {frequencyLabel(schedule)}
                        </p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {schedule.reportKeys.length} reports · {schedule.recipients.length} recipients
                        </p>
                      </div>
                      <ChevronRight
                        size={16}
                        className={`shrink-0 text-slate-400 mt-1 transition-transform ${
                          isSelected ? "text-blue-500 rotate-90" : ""
                        }`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Detail panel */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden">
            {detailLoading && !selectedDetail ? (
              <div className="flex-1 flex items-center justify-center">
                <Loader2 className="animate-spin text-slate-400" size={32} />
              </div>
            ) : selectedDetail ? (
              <>
                <div className="px-6 py-5 border-b border-slate-100">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-bold text-slate-900">{selectedDetail.name}</h2>
                      <p className="text-sm text-slate-500 mt-1">{frequencyLabel(selectedDetail)}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        title="Send now (delivers immediately via email server)"
                        disabled={actionLoading === selectedDetail.id}
                        onClick={() => handleSendNow(selectedDetail.id)}
                        className="p-2.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors disabled:opacity-50"
                      >
                        {actionLoading === selectedDetail.id ? (
                          <Loader2 size={18} className="animate-spin" />
                        ) : (
                          <Send size={18} />
                        )}
                      </button>
                      <button
                        title={selectedDetail.isActive ? "Disable" : "Enable"}
                        disabled={actionLoading === selectedDetail.id}
                        onClick={() =>
                          handleToggle(selectedDetail.id, selectedDetail.isActive)
                        }
                        className="p-2.5 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-50"
                      >
                        {selectedDetail.isActive ? <PowerOff size={18} /> : <Power size={18} />}
                      </button>
                      <button
                        title="Edit"
                        onClick={() => {
                          setEditingSchedule(selectedDetail);
                          setModalOpen(true);
                        }}
                        className="p-2.5 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                      >
                        <Edit size={18} />
                      </button>
                      <button
                        title="Delete"
                        disabled={actionLoading === selectedDetail.id}
                        onClick={() => handleDelete(selectedDetail.id)}
                        className="p-2.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                      <p className="text-xs text-slate-500 font-medium">Status</p>
                      <p className={`text-sm font-semibold mt-1 ${selectedDetail.isActive ? "text-emerald-600" : "text-slate-500"}`}>
                        {selectedDetail.isActive ? "Active" : "Disabled"}
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                      <p className="text-xs text-slate-500 font-medium">Reports</p>
                      <p className="text-sm font-semibold mt-1 text-slate-900">
                        {selectedDetail.reportKeys.length}
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                      <p className="text-xs text-slate-500 font-medium">Recipients</p>
                      <p className="text-sm font-semibold mt-1 text-slate-900">
                        {selectedDetail.recipients.length}
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                      <p className="text-xs text-slate-500 font-medium">Timezone</p>
                      <p className="text-sm font-semibold mt-1 text-slate-900 truncate">
                        {selectedDetail.timezone}
                      </p>
                    </div>
                  </div>

                  {selectedDetail.nextRunAt && selectedDetail.isActive && (
                    <div className="flex items-center gap-2 p-3 rounded-xl bg-blue-50 border border-blue-100 text-sm text-blue-800">
                      <Calendar size={16} />
                      <span>
                        Next delivery:{" "}
                        <strong>{new Date(selectedDetail.nextRunAt).toLocaleString()}</strong>
                      </span>
                    </div>
                  )}

                  <div>
                    <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                      <FileText size={14} />
                      Included Reports
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {selectedDetail.reportKeys.map((key) => (
                        <span
                          key={key}
                          className="text-xs px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100"
                        >
                          {key.replace(/_/g, " ")}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                      <Mail size={14} />
                      Recipients
                    </h4>
                    <div className="space-y-1.5">
                      {selectedDetail.recipients.map((email) => (
                        <div
                          key={email}
                          className="text-sm text-slate-700 px-3 py-2 rounded-lg bg-slate-50 border border-slate-100"
                        >
                          {email}
                        </div>
                      ))}
                    </div>
                  </div>

                  {(selectedDetail.nextRunAt && selectedDetail.isActive &&
                    new Date(selectedDetail.nextRunAt) > new Date()) ||
                  (selectedDetail.runs && selectedDetail.runs.length > 0) ? (
                    <div>
                      <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">
                        Delivery Queue & History
                      </h4>
                      <div className="space-y-3">
                        {selectedDetail.nextRunAt &&
                          selectedDetail.isActive &&
                          new Date(selectedDetail.nextRunAt) > new Date() && (
                            <div className="p-3 rounded-xl border border-violet-100 bg-violet-50/50">
                              <div className="flex items-center justify-between gap-3">
                                <div>
                                  <p className="text-sm text-slate-700">
                                    {new Date(selectedDetail.nextRunAt).toLocaleString()}
                                  </p>
                                  <p className="text-xs text-slate-400 mt-0.5">
                                    Waiting for scheduled delivery
                                  </p>
                                </div>
                                <RunStatusBadge status="SCHEDULED" />
                              </div>
                              <div className="mt-3 pt-3 border-t border-violet-100 space-y-1.5">
                                {selectedDetail.recipients.map((email) => (
                                  <div
                                    key={`upcoming-${email}`}
                                    className="flex items-start gap-2 text-xs"
                                  >
                                    <Calendar size={14} className="text-violet-600 shrink-0 mt-0.5" />
                                    <div className="min-w-0">
                                      <p className="text-slate-700 truncate">{email}</p>
                                      <p className="text-slate-400">Scheduled</p>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        {(selectedDetail.runs ?? []).map((run) => {
                          const details = (run.deliveryDetails ??
                            []) as RecipientDeliveryResult[];
                          return (
                            <div
                              key={run.id}
                              className="p-3 rounded-xl border border-slate-100 bg-white"
                            >
                              <div className="flex items-center justify-between gap-3">
                                <div>
                                  <p className="text-sm text-slate-700">
                                    {new Date(run.ranAt).toLocaleString()}
                                  </p>
                                  {run.rowCount != null && (
                                    <p className="text-xs text-slate-400 mt-0.5">
                                      {run.rowCount} data rows exported
                                    </p>
                                  )}
                                </div>
                                <RunStatusBadge status={run.status} />
                              </div>
                              {run.error && (
                                <p className="text-xs text-red-600 mt-2">{run.error}</p>
                              )}
                              {details.length > 0 && (
                                <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5">
                                  {details.map((d) => (
                                    <div
                                      key={`${run.id}-${d.email}`}
                                      className="flex items-start gap-2 text-xs"
                                    >
                                      <RecipientStatusIcon status={d.status} />
                                      <div className="min-w-0">
                                        <p className="text-slate-700 truncate">{d.email}</p>
                                        <p className="text-slate-400 capitalize">{d.status.toLowerCase()}</p>
                                        {d.error && (
                                          <p className="text-red-600 mt-0.5">{d.error}</p>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">
                Select a schedule to view details
              </div>
            )}
          </div>
        </div>
      )}

      {modalOpen && (
        <ScheduleFormModal
          schedule={editingSchedule}
          onClose={() => {
            setModalOpen(false);
            setEditingSchedule(null);
          }}
          onSaved={async (saved) => {
            const wasEditing = Boolean(editingSchedule);
            setModalOpen(false);
            setEditingSchedule(null);
            setSelectedId(saved.id);
            setSelectedDetail(saved);
            await loadSchedules();
            await loadDetail(saved.id);
            toast.success(wasEditing ? "Schedule updated" : "Schedule created");
          }}
        />
      )}
    </div>
  );
}
