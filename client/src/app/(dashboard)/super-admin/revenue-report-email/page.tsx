"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  CalendarClock,
  CheckCircle2,
  History,
  Info,
  Loader2,
  Mail,
  Search,
  Send,
  Users,
  X,
  XCircle,
  Clock,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  getRevenueReportEmailSettings,
  searchRevenueReportStakeholders,
  sendRevenueReportEmailNow,
  updateRevenueReportEmailSettings,
  type RevenueReportEmailRun,
  type RevenueReportEmailSettings,
  type StakeholderUser,
} from "@/api/super-admin/revenueReportEmail";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// "2026-10" → "October 2026"
const monthLabel = (key: string) => {
  const [year, month] = key.split("-").map(Number);
  return `${MONTH_NAMES[month - 1]} ${year}`;
};

const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const formatRole = (role: string) =>
  role.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

const CUTOFF_DAYS = Array.from({ length: 28 }, (_, i) => i + 1);

const RUN_STATUS_STYLES: Record<RevenueReportEmailRun["status"], { label: string; className: string; icon: typeof CheckCircle2 }> = {
  QUEUED: { label: "Queued", className: "bg-blue-50 text-blue-700 border-blue-200", icon: Clock },
  SUCCESS: { label: "Sent", className: "bg-green-50 text-green-700 border-green-200", icon: CheckCircle2 },
  FAILED: { label: "Failed", className: "bg-red-50 text-red-700 border-red-200", icon: XCircle },
};

export default function RevenueReportEmailPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirmSend, setConfirmSend] = useState(false);
  const [settings, setSettings] = useState<RevenueReportEmailSettings | null>(null);

  // Form state
  const [isActive, setIsActive] = useState(true);
  const [cutoffDay, setCutoffDay] = useState(2);
  const [sendTime, setSendTime] = useState("09:00");
  const [stakeholders, setStakeholders] = useState<StakeholderUser[]>([]);

  // Stakeholder search
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<StakeholderUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const applySettings = (s: RevenueReportEmailSettings) => {
    setSettings(s);
    setIsActive(s.isActive);
    setCutoffDay(s.cutoffDay);
    setSendTime(s.sendTime);
    setStakeholders(s.stakeholders);
  };

  useEffect(() => {
    getRevenueReportEmailSettings()
      .then(applySettings)
      .catch((err) => toast.error(err?.message ?? "Failed to load settings"))
      .finally(() => setLoading(false));
  }, []);

  // Debounced user search
  useEffect(() => {
    if (!showResults) return;
    const handle = setTimeout(async () => {
      setSearching(true);
      try {
        setResults(await searchRevenueReportStakeholders(search));
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(handle);
  }, [search, showResults]);

  // Close the results list on outside click
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) setShowResults(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const isDirty = useMemo(() => {
    if (!settings) return false;
    const savedIds = settings.stakeholders.map((s) => s.id).sort().join(",");
    const currentIds = stakeholders.map((s) => s.id).sort().join(",");
    return (
      settings.isActive !== isActive ||
      settings.cutoffDay !== cutoffDay ||
      settings.sendTime !== sendTime ||
      savedIds !== currentIds
    );
  }, [settings, isActive, cutoffDay, sendTime, stakeholders]);

  const selectedIds = useMemo(() => new Set(stakeholders.map((s) => s.id)), [stakeholders]);

  const addStakeholder = (user: StakeholderUser) => {
    if (selectedIds.has(user.id)) return;
    setStakeholders((prev) => [...prev, user]);
  };

  const removeStakeholder = (id: string) => setStakeholders((prev) => prev.filter((s) => s.id !== id));

  const handleSave = async () => {
    if (stakeholders.length === 0) {
      toast.error("Select at least one stakeholder");
      return;
    }
    setSaving(true);
    try {
      const updated = await updateRevenueReportEmailSettings({
        isActive,
        cutoffDay,
        sendTime,
        stakeholderUserIds: stakeholders.map((s) => s.id),
      });
      applySettings(updated);
      toast.success("Settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleSendNow = async () => {
    setConfirmSend(false);
    setSending(true);
    try {
      const run = await sendRevenueReportEmailNow();
      if (run.status === "FAILED") toast.error(run.error ?? "Sending failed");
      else toast.success(`Report queued for ${run.recipients.length} stakeholder(s). It will be emailed shortly.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sending failed");
    } finally {
      try {
        applySettings(await getRevenueReportEmailSettings());
      } catch { /* keep current view */ }
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-10">
        <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
        <span className="text-sm text-slate-500">Loading…</span>
      </div>
    );
  }

  if (!settings) {
    return <p className="text-sm text-slate-500 py-10">Settings could not be loaded.</p>;
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Revenue Report Email</h1>
        <p className="text-sm text-slate-500 mt-1">
          Email the HR Revenue and Visa Revenue reports (Excel and PDF) to Finance and other
          stakeholders every month on the cut-off date.
        </p>
      </div>

      {/* Report period note */}
      <div className="flex gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
        <Info className="h-5 w-5 shrink-0 text-blue-600 mt-0.5" />
        <div className="space-y-1">
          <p>
            <strong>The report sent on the cut-off date covers the whole previous month.</strong>{" "}
            For example, the report sent on {ordinal(cutoffDay)} November covers October.
          </p>
          <p>
            The report is sent even if approvals are not finished. Approvals given so far are shown in
            the report, and pending ones are left blank.
          </p>
        </div>
      </div>

      {/* Schedule */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5" />
            Schedule
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-slate-900">Send automatically every month</p>
              <p className="text-xs text-slate-500">Turn off to pause the monthly email. Send Now still works.</p>
            </div>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Cut-off day of the month</Label>
              <Select value={String(cutoffDay)} onValueChange={(v) => setCutoffDay(Number(v))}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-64">
                  {CUTOFF_DAYS.map((d) => (
                    <SelectItem key={d} value={String(d)}>
                      {ordinal(d)} of every month{d === 2 ? " (default)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="send-time">Send time</Label>
              <Input
                id="send-time"
                type="time"
                value={sendTime}
                onChange={(e) => setSendTime(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 text-sm">
            <div className="rounded-lg bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500">Next send</p>
              <p className="font-medium text-slate-900">
                {settings.isActive ? formatDateTime(settings.nextSendAt) : "Paused"}
              </p>
              {settings.isActive && (
                <p className="text-xs text-slate-500">Covers {monthLabel(settings.nextReportMonth)}</p>
              )}
            </div>
            <div className="rounded-lg bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500">Last sent</p>
              <p className="font-medium text-slate-900">
                {settings.lastSentAt ? formatDateTime(settings.lastSentAt) : "Not sent yet"}
              </p>
            </div>
          </div>
          {isDirty && (
            <p className="text-xs text-amber-700">You have unsaved changes. Next send is updated after you save.</p>
          )}
        </CardContent>
      </Card>

      {/* Stakeholders */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Stakeholders
            <span className="text-sm font-normal text-slate-500">({stakeholders.length})</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-slate-500">
            Finance users are added by default. Search for users to add more, or remove anyone who
            should not receive the report.
          </p>

          <div ref={searchBoxRef} className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              className="pl-9"
              placeholder="Search users by name, email or role…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onFocus={() => setShowResults(true)}
            />
            {showResults && (
              <div className="absolute z-20 mt-1 w-full max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                {searching ? (
                  <div className="flex items-center gap-2 px-4 py-3 text-sm text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" /> Searching…
                  </div>
                ) : results.length === 0 ? (
                  <p className="px-4 py-3 text-sm text-slate-500">No users found</p>
                ) : (
                  results.map((u) => {
                    const added = selectedIds.has(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        disabled={added}
                        onClick={() => addStakeholder(u)}
                        className="flex w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-slate-50 disabled:cursor-default disabled:opacity-60"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">{u.name ?? u.email}</p>
                          <p className="truncate text-xs text-slate-500">
                            {u.email} · {formatRole(u.role)}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs font-medium text-blue-700">
                          {added ? "Added" : "Add"}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {stakeholders.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
              No stakeholders selected. Add at least one to send the report.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {stakeholders.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{s.name ?? s.email}</p>
                    <p className="truncate text-xs text-slate-500">
                      {s.email} · {formatRole(s.role)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeStakeholder(s.id)}
                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    aria-label={`Remove ${s.name ?? s.email}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Email preview */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            Email
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-slate-800">
            {settings.emailMessage}
          </div>
          <p className="text-xs text-slate-500">
            Attachments: HR Revenue Report and Visa Revenue Report, each as Excel (.xlsx) and PDF, for all divisions.
          </p>
        </CardContent>
      </Card>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          onClick={handleSave}
          disabled={saving || !isDirty || stakeholders.length === 0}
          className="bg-blue-700 hover:bg-blue-800 text-white"
        >
          {saving && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
          Save Settings
        </Button>
        <Button
          variant="outline"
          onClick={() => setConfirmSend(true)}
          disabled={sending || isDirty || settings.stakeholders.length === 0}
        >
          {sending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Send className="h-4 w-4 mr-1" />}
          {sending ? "Sending…" : "Send Now"}
        </Button>
        {isDirty && <span className="text-xs text-slate-500">Save your changes before using Send Now.</span>}
      </div>

      {/* History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5" />
            Send History
          </CardTitle>
        </CardHeader>
        <CardContent>
          {settings.recentRuns.length === 0 ? (
            <p className="text-sm text-slate-500">No reports have been sent yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="py-2 pr-4 font-medium">Date</th>
                    <th className="py-2 pr-4 font-medium">Report month</th>
                    <th className="py-2 pr-4 font-medium">Type</th>
                    <th className="py-2 pr-4 font-medium">Recipients</th>
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {settings.recentRuns.map((run) => {
                    const style = RUN_STATUS_STYLES[run.status];
                    const StatusIcon = style.icon;
                    return (
                      <tr key={run.id} className="align-top">
                        <td className="py-2.5 pr-4 whitespace-nowrap text-slate-800">
                          {formatDateTime(run.sentAt ?? run.ranAt)}
                        </td>
                        <td className="py-2.5 pr-4 whitespace-nowrap text-slate-800">{monthLabel(run.reportMonth)}</td>
                        <td className="py-2.5 pr-4 whitespace-nowrap text-slate-600">
                          {run.trigger === "MANUAL" ? "Send Now" : "Scheduled"}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-600">
                          {run.recipients.length > 0 ? (
                            <span title={run.recipients.map((r) => r.email).join(", ")}>
                              {run.recipients.length} stakeholder(s)
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="py-2.5">
                          <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${style.className}`}>
                            <StatusIcon className="h-3 w-3" />
                            {style.label}
                          </span>
                          {run.status === "FAILED" && run.error && (
                            <p className="mt-1 text-xs text-red-600">{run.error}</p>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={confirmSend} onOpenChange={setConfirmSend}>
        <AlertDialogContent className="bg-white border border-gray-200 shadow-xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-gray-900">Send the revenue report now?</AlertDialogTitle>
            <AlertDialogDescription className="text-gray-600">
              The HR and Visa Revenue reports for <strong>{monthLabel(settings.sendNowReportMonth)}</strong> will
              be emailed to {settings.stakeholders.length} stakeholder(s). This doesn&apos;t change the
              monthly schedule.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleSendNow} className="bg-blue-700 hover:bg-blue-800 text-white">
              Send Now
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
