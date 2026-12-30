"use client";

import { useEffect, useState } from "react";
import { CalendarClock, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import {
  getRvExtensionWindowConfig,
  updateRvExtensionWindowConfig,
  getRvUpcomingRenewalConfig,
  updateRvUpcomingRenewalConfig,
  getBatchEntryLimitConfig,
  updateBatchEntryLimitConfig,
  type SystemConfig,
} from "@/api/super-admin";
import { PassportValidityRulesCard } from "@/components/common/PassportValidityRulesCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

interface SettingDef {
  id: string;
  /** Used in toasts and the confirm dialog, e.g. "RV extension restriction" */
  name: string;
  inputLabel: string;
  unit: string;
  min: number;
  max: number;
  /** Backend default when the setting has never been saved */
  defaultValue: number;
  hint: string;
  get: () => Promise<SystemConfig | null>;
  update: (value: string) => Promise<SystemConfig>;
  describe: (value: number) => string;
  formatValue?: (value: number) => string;
  /** Shows a "Remove restriction" shortcut that saves 0 */
  allowZero?: boolean;
}

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

const SETTINGS: SettingDef[] = [
  {
    id: "rv-window-weeks",
    name: "RV extension restriction",
    inputLabel: "Restriction period (weeks)",
    unit: "week",
    min: 0,
    max: 52,
    defaultValue: 6,
    hint: "Enter 0 for no restriction. Maximum 52 weeks.",
    get: getRvExtensionWindowConfig,
    update: updateRvExtensionWindowConfig,
    describe: (weeks) =>
      weeks === 0
        ? "No restriction — Division ER can request an RV extension at any time."
        : `Division ER can request an RV extension only within the last ${plural(weeks, "week")} before the residence visa expires.`,
    formatValue: (weeks) => (weeks === 0 ? "No restriction" : plural(weeks, "week")),
    allowZero: true,
  },
  {
    id: "rv-upcoming-months",
    name: "Upcoming RV renewals period",
    inputLabel: "Upcoming period (months)",
    unit: "month",
    min: 1,
    max: 12,
    defaultValue: 3,
    hint: "Minimum 1, maximum 12 months.",
    get: getRvUpcomingRenewalConfig,
    update: updateRvUpcomingRenewalConfig,
    describe: (months) =>
      `The RV Renewal tracker lists employees whose residence visa or contract ends within the next ${plural(months, "month")}.`,
  },
  {
    id: "batch-entry-limit",
    name: "Batch entry limit",
    inputLabel: "Entry limit per batch",
    unit: "entry",
    min: 1,
    max: 100,
    defaultValue: 10,
    hint: "Minimum 1, maximum 100 entries per batch. Configurable by Visa Team Head and Super Admin.",
    get: getBatchEntryLimitConfig,
    update: updateBatchEntryLimitConfig,
    describe: (limit) =>
      `Each batch (e.g. DIE and LE batches) is limited to a maximum of ${plural(limit, "entry")}.`,
  },
];

function SettingCard({ def }: { def: SettingDef }) {
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    def
      .get()
      .then((c) => {
        setConfig(c);
        setDraft(c?.value ?? String(def.defaultValue));
      })
      .catch(() => toast.error(`Failed to load ${def.name}`))
      .finally(() => setLoading(false));
  }, [def]);

  // Not set yet = the backend default
  const current = config ? Number(config.value) : def.defaultValue;
  const draftValue = Number(draft);
  const draftValid = /^\d+$/.test(draft) && draftValue >= def.min && draftValue <= def.max;
  const format = def.formatValue ?? ((v: number) => plural(v, def.unit));

  const save = async () => {
    setSaving(true);
    try {
      const updated = await def.update(String(draftValue));
      setConfig(updated);
      setDraft(updated.value);
      toast.success(`${def.name} updated`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to update ${def.name}`);
    } finally {
      setSaving(false);
      setConfirmOpen(false);
    }
  };

  return (
    <>
      <Card className="max-w-xl bg-white">
        <CardHeader className="pb-2">
          <p className="text-sm text-gray-500">{def.name}</p>
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
          ) : (
            <>
              <p className="text-lg font-semibold text-gray-900">{format(current)}</p>
              <p className="text-xs text-gray-500">{def.describe(current)}</p>
            </>
          )}
        </CardHeader>
        <CardContent className="space-y-3 pt-4 border-t border-gray-100">
          <div className="space-y-1.5">
            <Label htmlFor={def.id}>{def.inputLabel}</Label>
            <div className="flex items-center gap-2">
              <Input
                id={def.id}
                inputMode="numeric"
                value={draft}
                onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ""))}
                disabled={loading || saving}
                className="w-32"
              />
              <Button
                onClick={() => setConfirmOpen(true)}
                disabled={loading || saving || !draftValid || draftValue === current}
                className="bg-blue-600 hover:bg-blue-700 text-white"
              >
                Save
              </Button>
              {def.allowZero && current !== 0 && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setDraft("0");
                    setConfirmOpen(true);
                  }}
                  disabled={loading || saving}
                >
                  Remove restriction
                </Button>
              )}
            </div>
            <p className="text-xs text-gray-500">{def.hint}</p>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={confirmOpen} onOpenChange={(open) => !saving && setConfirmOpen(open)}>
        <AlertDialogContent className="bg-white">
          <AlertDialogHeader>
            <AlertDialogTitle>Change {def.name.toLowerCase()}?</AlertDialogTitle>
            <AlertDialogDescription>{draftValid ? def.describe(draftValue) : null}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving} className="cursor-pointer disabled:cursor-not-allowed">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={saving}
              className="bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:cursor-not-allowed"
              onClick={(e) => {
                e.preventDefault();
                save();
              }}
            >
              {saving ? "Saving…" : "Yes, update"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Visa Team Head controls for RV renewal timing (shared SystemConfig keys, also on Super Admin System Config). */
export default function RvExtensionRestrictionPage() {
  return (
    <div className="bg-gray-50 px-7 py-6 space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-blue-100 rounded-xl">
          <CalendarClock className="w-6 h-6 text-blue-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">RV Extension Restriction</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Control how early Division ER can request an RV extension, and how far ahead the RV Renewal tracker
            shows upcoming renewals.
          </p>
        </div>
      </div>

      {SETTINGS.map((def) => (
        <SettingCard key={def.id} def={def} />
      ))}

      <div className="max-w-4xl">
        <PassportValidityRulesCard />
      </div>
    </div>
  );
}
