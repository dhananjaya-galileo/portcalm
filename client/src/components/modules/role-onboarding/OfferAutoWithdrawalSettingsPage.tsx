"use client";

import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Database,
  Loader2,
  RotateCcw,
  Save,
} from "lucide-react";
import {
  getOfferAutoWithdrawSettings,
  updateOfferAutoWithdrawSettings,
  type OfferAutoWithdrawSettings,
  type UpdateOfferAutoWithdrawSettingsPayload,
} from "@/api/onboarding-team/offerAutoWithdraw";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

const DEFAULT_FORM_VALUES: UpdateOfferAutoWithdrawSettingsPayload = {
  enabled: true,
  withdrawCalendarDays: 15,
};

const formatCalendarDays = (days: number) =>
  `${days} calendar ${days === 1 ? "day" : "days"}`;

const toPayload = (s: OfferAutoWithdrawSettings): UpdateOfferAutoWithdrawSettingsPayload => ({
  enabled: s.enabled,
  withdrawCalendarDays: s.withdrawCalendarDays,
});

export default function OfferAutoWithdrawalSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverSettings, setServerSettings] = useState<OfferAutoWithdrawSettings | null>(null);
  const [form, setForm] = useState<UpdateOfferAutoWithdrawSettingsPayload>(DEFAULT_FORM_VALUES);

  useEffect(() => {
    let cancelled = false;
    getOfferAutoWithdrawSettings()
      .then((res) => {
        if (cancelled) return;
        setServerSettings(res.data);
        setForm(toPayload(res.data));
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setError(err.message || "Failed to load offer auto-withdrawal settings");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const validationError = useMemo(() => {
    if (
      !Number.isInteger(form.withdrawCalendarDays) ||
      form.withdrawCalendarDays < 1 ||
      form.withdrawCalendarDays > 365
    ) {
      return "Auto-withdrawal deadline must be a whole number between 1 and 365.";
    }
    return null;
  }, [form]);

  const isDirty = useMemo(() => {
    if (!serverSettings) return false;
    const baseline = toPayload(serverSettings);
    return JSON.stringify(baseline) !== JSON.stringify(form);
  }, [form, serverSettings]);

  const deadlineDays = Number.isInteger(form.withdrawCalendarDays)
    ? form.withdrawCalendarDays
    : 15;
  const noResponseWindowDays = Math.max(0, deadlineDays - 1);

  const handleSave = async () => {
    if (validationError) {
      toast.error(validationError);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await updateOfferAutoWithdrawSettings(form);
      setServerSettings(res.data);
      setForm(toPayload(res.data));
      toast.success("Offer auto-withdrawal configuration saved.");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save configuration";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleResetToDefaults = () => {
    setForm({ ...DEFAULT_FORM_VALUES });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Offer Auto-Withdrawal Configuration
            </h1>
            {serverSettings && (
              <Badge
                variant="outline"
                className={
                  serverSettings.source === "database"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-amber-200 bg-amber-50 text-amber-700"
                }
              >
                <Database className="mr-1 h-3 w-3" />
                {serverSettings.source === "database" ? "Saved in System Config" : "System Default"}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Configure the calendar-day deadline when pending local offer letters are automatically
            withdrawn due to no response. Settings are stored in System Config and applied by the
            daily 9:00 AM auto-withdrawal job.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleResetToDefaults}
            disabled={loading || saving}
            className="gap-1.5"
          >
            <RotateCcw className="h-4 w-4" />
            Default (15 Days)
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={loading || saving || Boolean(validationError) || !isDirty}
            className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Settings
          </Button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <Card>
          <CardContent className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading configuration…
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader className="border-b border-slate-100 pb-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <CalendarClock className="h-5 w-5 text-blue-600" />
                    Auto-Withdrawal Deadline (No Response)
                  </CardTitle>
                  <CardDescription className="mt-1">
                    Automatically withdraw pending local offer letters when they remain pending on
                    the configured calendar day. System default is Day 15 (no response within 14
                    calendar days).
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2.5">
                  <Label htmlFor="auto-withdraw-enabled" className="text-xs font-medium text-slate-600">
                    {form.enabled ? "Enabled" : "Paused"}
                  </Label>
                  <Switch
                    id="auto-withdraw-enabled"
                    checked={form.enabled}
                    onCheckedChange={(checked) => setForm((f) => ({ ...f, enabled: checked }))}
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-5 pt-5">
              <div className="max-w-sm space-y-2">
                <Label htmlFor="withdraw-calendar-days" className="text-sm font-medium text-slate-700">
                  Auto-Withdrawal Deadline (Calendar Days)
                </Label>
                <Input
                  id="withdraw-calendar-days"
                  type="number"
                  min={1}
                  max={365}
                  value={Number.isNaN(form.withdrawCalendarDays) ? "" : form.withdrawCalendarDays}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      withdrawCalendarDays: e.target.value === "" ? NaN : Number(e.target.value),
                    }))
                  }
                />
                <p className="text-xs text-slate-500">
                  Triggers auto-withdrawal on Day {deadlineDays} (no response within{" "}
                  {noResponseWindowDays} calendar {noResponseWindowDays === 1 ? "day" : "days"}).
                  Default: <span className="font-semibold">15</span>.
                </p>
              </div>

              {validationError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{validationError}</span>
                </div>
              )}

              <div
                className={`rounded-lg border px-4 py-3 text-sm ${
                  form.enabled
                    ? "border-blue-100 bg-blue-50/70 text-blue-900"
                    : "border-amber-200 bg-amber-50 text-amber-900"
                }`}
              >
                {form.enabled ? (
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                    <div className="space-y-1.5">
                      <p>
                        Pending local offers still unanswered on{" "}
                        <strong>Day {deadlineDays}</strong> will be automatically withdrawn (
                        {noResponseWindowDays === 0
                          ? "no response on the day of issuance"
                          : `no response within ${formatCalendarDays(noResponseWindowDays)}`}
                        ).
                      </p>
                      <p className="text-xs text-blue-800/90">
                        Changing this value will automatically reflect in the withdrawal reason
                        recorded at the time of auto-withdrawal:{" "}
                        <span className="font-medium">
                          &ldquo;[Withdrawn] Auto-Withdrawn – No Response: candidate did not
                          respond to the offer letter{" "}
                          {noResponseWindowDays === 0
                            ? "on the day of issuance"
                            : `within ${formatCalendarDays(noResponseWindowDays)} of issuance`}
                          .&rdquo;
                        </span>
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      Automatic offer withdrawal is currently <strong>paused</strong>. The daily
                      cron job will skip withdrawing offers until re-enabled.
                    </span>
                  </div>
                )}
              </div>
              {serverSettings?.updatedAt && (
                <p className="text-xs text-slate-500">
                  Last saved on{" "}
                  <span className="font-medium text-slate-700">
                    {new Date(serverSettings.updatedAt).toLocaleString()}
                  </span>
                  {serverSettings.updatedBy?.name || serverSettings.updatedBy?.email
                    ? ` by ${serverSettings.updatedBy.name ?? serverSettings.updatedBy.email}`
                    : ""}
                  .
                </p>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
