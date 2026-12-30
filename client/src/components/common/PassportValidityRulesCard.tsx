"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, BookUser, Loader2, RotateCcw } from "lucide-react";
import toast from "react-hot-toast";
import {
  getPassportValidityConfig,
  updatePassportValidityConfig,
  PASSPORT_VALIDITY_DEFAULT_MONTHS,
  type PassportValidityYears,
} from "@/api/super-admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

const YEARS: PassportValidityYears[] = [1, 2, 3, 4];
const MIN = 1;
const MAX = 120;

type Values = Record<PassportValidityYears, number>;

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

/**
 * Minimum passport validity required per visa length (1-4 years), edited
 * together in one table. Shared by Super Admin System Config and the Visa
 * Team Head RV Extension Restriction page (same SystemConfig keys).
 */
export function PassportValidityRulesCard() {
  const [saved, setSaved] = useState<Values>({ ...PASSPORT_VALIDITY_DEFAULT_MONTHS });
  const [draft, setDraft] = useState<Record<PassportValidityYears, string>>(
    () => toDraft(PASSPORT_VALIDITY_DEFAULT_MONTHS),
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    Promise.all(YEARS.map((y) => getPassportValidityConfig(y)))
      .then((configs) => {
        const values = { ...PASSPORT_VALIDITY_DEFAULT_MONTHS };
        configs.forEach((c, i) => {
          if (c && /^\d+$/.test(c.value)) values[YEARS[i]] = Number(c.value);
        });
        setSaved(values);
        setDraft(toDraft(values));
      })
      .catch(() => toast.error("Failed to load passport validity rules"))
      .finally(() => setLoading(false));
  }, []);

  const rows = useMemo(
    () =>
      YEARS.map((years) => {
        const raw = draft[years];
        const value = Number(raw);
        const valid = /^\d+$/.test(raw) && value >= MIN && value <= MAX;
        const visaMonths = years * 12;
        return {
          years,
          raw,
          value,
          valid,
          visaMonths,
          buffer: valid ? value - visaMonths : null,
          changed: valid && value !== saved[years],
          isDefault: valid && value === PASSPORT_VALIDITY_DEFAULT_MONTHS[years],
        };
      }),
    [draft, saved],
  );

  const changes = rows.filter((r) => r.changed);
  const allValid = rows.every((r) => r.valid);
  const isAllDefault = rows.every((r) => r.isDefault);

  const save = async () => {
    setSaving(true);
    const next = { ...saved };
    try {
      for (const r of changes) {
        await updatePassportValidityConfig(r.years, String(r.value));
        next[r.years] = r.value;
      }
      toast.success("Passport validity rules updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update passport validity rules");
    } finally {
      setSaved(next);
      setDraft(toDraft(next));
      setSaving(false);
      setConfirmOpen(false);
    }
  };

  return (
    <>
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 p-6 border-b border-gray-100">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-indigo-50 rounded-lg">
              <BookUser className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-gray-900">Passport Validity Rules</h2>
              <p className="text-sm text-gray-500 mt-0.5 max-w-2xl">
                Minimum passport validity required for each visa length. Used for the RV extension
                check and the passport validity reminders (6 and 4 weeks before a passport falls
                below its requirement).
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDraft(toDraft(PASSPORT_VALIDITY_DEFAULT_MONTHS))}
            disabled={loading || saving || isAllDefault}
            className="gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to defaults
          </Button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-left text-xs font-medium uppercase tracking-wide text-gray-500">
                  <th className="px-6 py-3">Visa length</th>
                  <th className="px-6 py-3">Visa period</th>
                  <th className="px-6 py-3">Minimum passport validity</th>
                  <th className="px-6 py-3">Buffer over visa period</th>
                  <th className="px-6 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((r) => (
                  <tr key={r.years} className={r.changed ? "bg-blue-50/40" : undefined}>
                    <td className="px-6 py-4 font-medium text-gray-900">
                      {plural(r.years, "year")} visa
                    </td>
                    <td className="px-6 py-4 text-gray-600">{r.visaMonths} months</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <Input
                          aria-label={`Minimum passport validity for a ${r.years}-year visa`}
                          inputMode="numeric"
                          value={r.raw}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, [r.years]: e.target.value.replace(/[^\d]/g, "") }))
                          }
                          disabled={saving}
                          className={`w-24 ${r.valid ? "" : "border-red-400 focus-visible:ring-red-300"}`}
                        />
                        <span className="text-gray-500">months</span>
                      </div>
                      {!r.valid && (
                        <p className="mt-1 text-xs text-red-600">
                          Enter {MIN}–{MAX} months
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {r.buffer === null ? (
                        <span className="text-gray-400">—</span>
                      ) : r.buffer < 0 ? (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {r.buffer} months (shorter than the visa)
                        </span>
                      ) : (
                        <span className="text-gray-700">+{plural(r.buffer, "month")}</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {r.changed ? (
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
                          Unsaved
                        </span>
                      ) : r.isDefault ? (
                        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                          Default
                        </span>
                      ) : (
                        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">
                          Custom
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-gray-100 bg-gray-50/60">
          <p className="text-xs text-gray-500">
            Default rule: visa period + 6 months ({YEARS.map((y) => PASSPORT_VALIDITY_DEFAULT_MONTHS[y]).join(" / ")}).
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDraft(toDraft(saved))}
              disabled={saving || changes.length === 0}
            >
              Discard
            </Button>
            <Button
              size="sm"
              onClick={() => setConfirmOpen(true)}
              disabled={loading || saving || !allValid || changes.length === 0}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              Save changes{changes.length ? ` (${changes.length})` : ""}
            </Button>
          </div>
        </div>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={(open) => !saving && setConfirmOpen(open)}>
        <AlertDialogContent className="bg-white">
          <AlertDialogHeader>
            <AlertDialogTitle>Update passport validity rules?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-gray-600">
                <p>The RV extension check and reminders will use the new values.</p>
                <ul className="space-y-1">
                  {changes.map((r) => (
                    <li key={r.years}>
                      <span className="font-medium text-gray-900">{plural(r.years, "year")} visa:</span>{" "}
                      {saved[r.years]} → <span className="font-medium text-gray-900">{r.value} months</span>
                    </li>
                  ))}
                </ul>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                save();
              }}
              disabled={saving}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {saving && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
              Save
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function toDraft(values: Values): Record<PassportValidityYears, string> {
  return { 1: String(values[1]), 2: String(values[2]), 3: String(values[3]), 4: String(values[4]) };
}
