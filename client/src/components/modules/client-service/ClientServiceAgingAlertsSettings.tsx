"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellRing, Loader2, Plus, Save, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import {
  getClientServiceAgingRules,
  saveClientServiceAgingRules,
  type AgingRule,
  type AgingRuleCatalogEntry,
} from "@/api/client-service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useClientServiceBasePath, ErrorNotice, PageHeader, formatDate } from "./shared";

type DraftRule = AgingRule & { key: number };

let nextKey = 1;
const toDraft = (r: AgingRule): DraftRule => ({ ...r, key: nextKey++ });

/**
 * A Client Service user's own aging thresholds: "alert me when items in
 * <report> / <stage> have waited at least <N> days". The daily alert job
 * sends one in-app summary for every rule that is crossed; the Aging Report
 * flags the same items as "Past My Thresholds".
 */
export default function ClientServiceAgingAlertsSettings() {
  const basePath = useClientServiceBasePath();
  const [catalog, setCatalog] = useState<AgingRuleCatalogEntry[]>([]);
  const [rules, setRules] = useState<DraftRule[]>([]);
  const [saved, setSaved] = useState<string>("[]");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getClientServiceAgingRules()
      .then((res) => {
        if (cancelled) return;
        setCatalog(res.catalog);
        setRules(res.rules.map(toDraft));
        setSaved(JSON.stringify(res.rules.map(stripForCompare)));
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const update = (key: number, patch: Partial<AgingRule>) =>
    setRules((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const addRule = () => {
    const first = catalog[0];
    if (!first) return;
    setRules((rs) => [
      ...rs,
      toDraft({ reportKey: first.reportKey, stageKey: "ANY", thresholdDays: 7, isActive: true }),
    ]);
  };

  const duplicateKeys = new Set(
    rules
      .map((r) => `${r.reportKey}:${r.stageKey}`)
      .filter((k, i, all) => all.indexOf(k) !== i),
  );
  const invalid = rules.some(
    (r) => !Number.isInteger(r.thresholdDays) || r.thresholdDays < 1 || r.thresholdDays > 365,
  );
  const dirty = JSON.stringify(rules.map(stripForCompare)) !== saved;

  const save = async () => {
    setSaving(true);
    try {
      const res = await saveClientServiceAgingRules(
        rules.map(({ reportKey, stageKey, thresholdDays, isActive }) => ({
          reportKey,
          stageKey,
          thresholdDays,
          isActive,
        })),
      );
      setRules(res.rules.map(toDraft));
      setSaved(JSON.stringify(res.rules.map(stripForCompare)));
      toast.success("Aging alerts saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save aging alerts");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Aging Alerts"
        description="Set how long items may wait at a step before you're alerted. Checked every morning against everything in your divisions; items past a threshold are also flagged on the Pending Aging Report."
        viewOnly={false}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link href={`${basePath}/reports/aging`}>Open Aging Report</Link>
            </Button>
            <Button
              className="gap-2 bg-blue-600 text-white hover:bg-blue-700"
              onClick={save}
              disabled={saving || loading || !dirty || invalid || duplicateKeys.size > 0}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save
            </Button>
          </div>
        }
      />

      {error && <ErrorNotice message={error} />}

      <section className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3">
          <h2 className="flex items-center gap-2 text-base font-semibold text-gray-900">
            <BellRing className="h-4 w-4" /> My Thresholds
          </h2>
          <Button variant="outline" className="gap-1" onClick={addRule} disabled={loading || !catalog.length}>
            <Plus className="h-4 w-4" /> Add rule
          </Button>
        </div>

        {loading ? (
          <p className="px-5 py-6 text-center text-sm text-gray-500">Loading…</p>
        ) : rules.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-gray-500">
            No thresholds yet. Add a rule, e.g. &ldquo;New Visa Applications → Pending DIE → 10
            days&rdquo;.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-2">Report</th>
                  <th className="px-5 py-2">Stage</th>
                  <th className="px-5 py-2">Alert after (days)</th>
                  <th className="px-5 py-2">Active</th>
                  <th className="px-5 py-2">Last alerted</th>
                  <th className="px-5 py-2" aria-label="Remove" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rules.map((r) => {
                  const entry = catalog.find((c) => c.reportKey === r.reportKey);
                  const dup = duplicateKeys.has(`${r.reportKey}:${r.stageKey}`);
                  const badDays =
                    !Number.isInteger(r.thresholdDays) || r.thresholdDays < 1 || r.thresholdDays > 365;
                  return (
                    <tr key={r.key} className="align-top">
                      <td className="px-5 py-2">
                        <Select
                          value={r.reportKey}
                          onValueChange={(v) => update(r.key, { reportKey: v, stageKey: "ANY" })}
                        >
                          <SelectTrigger className="w-64">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {catalog.map((c) => (
                              <SelectItem key={c.reportKey} value={c.reportKey}>
                                {c.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="px-5 py-2">
                        <Select value={r.stageKey} onValueChange={(v) => update(r.key, { stageKey: v })}>
                          <SelectTrigger className="w-64">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="ANY">Any stage</SelectItem>
                            {entry?.stages.map((s) => (
                              <SelectItem key={s.key} value={s.key}>
                                {s.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {dup && (
                          <p className="mt-1 text-xs text-red-600">Duplicate of another rule</p>
                        )}
                      </td>
                      <td className="px-5 py-2">
                        <Input
                          type="number"
                          min={1}
                          max={365}
                          value={Number.isNaN(r.thresholdDays) ? "" : r.thresholdDays}
                          onChange={(e) =>
                            update(r.key, { thresholdDays: parseInt(e.target.value, 10) })
                          }
                          className="w-28"
                        />
                        {badDays && <p className="mt-1 text-xs text-red-600">1–365 days</p>}
                      </td>
                      <td className="px-5 py-2 pt-4">
                        <Switch
                          checked={r.isActive}
                          onCheckedChange={(v) => update(r.key, { isActive: v })}
                          aria-label="Rule active"
                          className="data-[state=checked]:bg-blue-600 data-[state=unchecked]:bg-gray-300 [&>span]:bg-white [&>span]:shadow"
                        />
                      </td>
                      <td className="px-5 py-2 pt-4 whitespace-nowrap text-gray-600">
                        {r.lastAlertedAt ? formatDate(r.lastAlertedAt) : "—"}
                      </td>
                      <td className="px-5 py-2 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Remove rule"
                          onClick={() => setRules((rs) => rs.filter((x) => x.key !== r.key))}
                        >
                          <Trash2 className="h-4 w-4 text-gray-500" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function stripForCompare(r: AgingRule) {
  return {
    reportKey: r.reportKey,
    stageKey: r.stageKey,
    thresholdDays: r.thresholdDays,
    isActive: r.isActive,
  };
}
