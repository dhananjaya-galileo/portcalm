"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import {
  createDivisionRule,
  getAllRules,
  DivisionRule,
} from "@/api/payroll";
import toast from "react-hot-toast";

/* -------------------------------------------------------------------------- */

const STATUS_BADGE: Record<string, string> = {
  ACTIVE: "bg-green-100 text-green-800",
  SUPERSEDED: "bg-slate-100 text-slate-500",
};

const DEDUCTION_MODES = ["NO_DEDUCTION", "PER_MINUTE", "FIXED"] as const;

type RuleFormData = {
  effectiveDate: string;
  otMultiplier: string;
  doubleOtMultiplier: string;
  phMultiplier: string;
  edpMultiplier: string;
  mercantileMultiplier: string;
  poyaMultiplier: string;
  offDayMultiplier: string;
  workingDaysPerMonth: string;
  workingHoursPerMonth: string;
  gracePeriodMinutes: string;
  lateDeductionMode: string;
  lateDeductionValue: string;
  earlyDeductionMode: string;
  earlyDeductionValue: string;
  epfEmployeeRate: string;
  epfEmployerRate: string;
  etfEmployerRate: string;
  roundingMode: string;
};

const DEFAULT_FORM: RuleFormData = {
  effectiveDate: "",
  otMultiplier: "1.5",
  doubleOtMultiplier: "2",
  phMultiplier: "1.5",
  edpMultiplier: "2",
  mercantileMultiplier: "1.5",
  poyaMultiplier: "1.5",
  offDayMultiplier: "1",
  workingDaysPerMonth: "30",
  workingHoursPerMonth: "240",
  gracePeriodMinutes: "0",
  lateDeductionMode: "NO_DEDUCTION",
  lateDeductionValue: "0",
  earlyDeductionMode: "NO_DEDUCTION",
  earlyDeductionValue: "0",
  epfEmployeeRate: "0.08",
  epfEmployerRate: "0.12",
  etfEmployerRate: "0.03",
  roundingMode: "HALF_UP",
};

/* -------------------------------------------------------------------------- */

export default function DivisionRulesPage() {
  const auth = useAuthStore((s) => s.auth);
  const userRole = auth?.user?.role as Role;

  const canCreate = userRole === Role.SUPER_ADMIN;

  const [rules, setRules] = useState<DivisionRule[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<RuleFormData>(DEFAULT_FORM);
  const [creating, setCreating] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const loadRules = useCallback(async (p = 1) => {
    setLoading(true);
    try {
      const res = await getAllRules({ page: p });
      setRules((res as any)?.data?.items || []);
      setTotal((res as any)?.data?.total || 0);
    } catch {
      toast.error("Failed to load payroll rules");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRules(1);
  }, [loadRules]);

  const setField = (key: keyof RuleFormData, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleCreate = async () => {
    if (!form.effectiveDate) return toast.error("Effective date is required");
    setCreating(true);
    try {
      await createDivisionRule({
        effectiveDate: new Date(form.effectiveDate).toISOString(),
        otMultiplier: Number(form.otMultiplier),
        doubleOtMultiplier: Number(form.doubleOtMultiplier),
        phMultiplier: Number(form.phMultiplier),
        edpMultiplier: Number(form.edpMultiplier),
        mercantileMultiplier: Number(form.mercantileMultiplier),
        poyaMultiplier: Number(form.poyaMultiplier),
        offDayMultiplier: Number(form.offDayMultiplier),
        workingDaysPerMonth: Number(form.workingDaysPerMonth),
        workingHoursPerMonth: Number(form.workingHoursPerMonth),
        gracePeriodMinutes: Number(form.gracePeriodMinutes),
        lateDeductionMode: form.lateDeductionMode,
        lateDeductionValue: Number(form.lateDeductionValue),
        earlyDeductionMode: form.earlyDeductionMode,
        earlyDeductionValue: Number(form.earlyDeductionValue),
        epfEmployeeRate: Number(form.epfEmployeeRate),
        epfEmployerRate: Number(form.epfEmployerRate),
        etfEmployerRate: Number(form.etfEmployerRate),
        roundingMode: form.roundingMode,
      });
      toast.success("Global payroll rule created and activated");
      setShowCreate(false);
      setForm(DEFAULT_FORM);
      loadRules(1);
    } catch (e: any) {
      toast.error(e?.message || "Failed to create rule");
    } finally {
      setCreating(false);
    }
  };

  const fmt = (v: number) => (v * 100).toFixed(0) + "%";

  const totalPages = Math.ceil(total / 10);

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Global Payroll Rules</h1>
          <p className="text-sm text-slate-500 mt-1">
            A single rule set applies to all divisions. Only Super Admin can create new rules.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => loadRules(page)} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-1 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          {canCreate && (
            <Button size="sm" onClick={() => { setForm(DEFAULT_FORM); setShowAdvanced(false); setShowCreate(true); }}>
              <Plus className="h-4 w-4 mr-1" /> New Rule
            </Button>
          )}
        </div>
      </div>

      {/* View-only notice for DIVISION_ER */}
      {userRole === Role.DIVISION_ER && (
        <div className="mb-4 flex items-center gap-2 text-sm text-blue-700 bg-blue-50 border border-blue-200 rounded-lg p-3">
          Payroll rules are set globally by Super Admin and apply uniformly across all divisions.
        </div>
      )}

      {/* Rules Table */}
      {rules.length > 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                {["Version", "Status", "Effective Date", "OT", "Double OT", "PH", "EPF Emp", "EPF Empr", "ETF", "Rounding", "Created"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rules.map((rule) => (
                <tr key={rule.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-800">v{rule.version}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_BADGE[rule.status] || ""}`}>
                      {rule.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{new Date(rule.effectiveDate).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-slate-600">{rule.otMultiplier}x</td>
                  <td className="px-4 py-3 text-slate-600">{rule.doubleOtMultiplier}x</td>
                  <td className="px-4 py-3 text-slate-600">{rule.phMultiplier}x</td>
                  <td className="px-4 py-3 text-slate-600">{fmt(rule.epfEmployeeRate)}</td>
                  <td className="px-4 py-3 text-slate-600">{fmt(rule.epfEmployerRate)}</td>
                  <td className="px-4 py-3 text-slate-600">{fmt(rule.etfEmployerRate)}</td>
                  <td className="px-4 py-3 text-slate-600">{rule.roundingMode}</td>
                  <td className="px-4 py-3 text-slate-500">{new Date(rule.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-sm text-slate-600">
              <span>{total} rule{total !== 1 ? "s" : ""} total</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => { setPage(p => p - 1); loadRules(page - 1); }}>
                  Previous
                </Button>
                <span className="px-2 py-1">Page {page} of {totalPages}</span>
                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => { setPage(p => p + 1); loadRules(page + 1); }}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : !loading ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-12 text-center text-slate-400">
          No payroll rules configured yet.
          {canCreate && (
            <p className="mt-2 text-sm">Click <span className="font-medium">New Rule</span> to create the first global rule.</p>
          )}
        </div>
      ) : null}

      {/* Create Rule Dialog — SUPER_ADMIN only */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto bg-white">
          <DialogHeader>
            <DialogTitle>Create Global Payroll Rule</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-xs text-blue-700 bg-blue-50 border border-blue-100 rounded-lg p-3">
              This rule will be <strong>activated immediately</strong> and applied to all divisions. The previous active rule will be superseded.
            </p>

            <div>
              <label className="text-sm font-medium text-slate-700 mb-1 block">Effective Date <span className="text-red-500">*</span></label>
              <Input type="date" value={form.effectiveDate} onChange={(e) => setField("effectiveDate", e.target.value)} className="max-w-xs" />
            </div>

            <div className="grid grid-cols-4 gap-3">
              {[
                { key: "otMultiplier", label: "OT ×" },
                { key: "doubleOtMultiplier", label: "Double OT ×" },
                { key: "phMultiplier", label: "PH ×" },
                { key: "edpMultiplier", label: "EDP ×" },
                { key: "mercantileMultiplier", label: "Mercantile ×" },
                { key: "poyaMultiplier", label: "Poya ×" },
                { key: "offDayMultiplier", label: "Off Day ×" },
              ].map(({ key, label }) => (
                <div key={key}>
                  <label className="text-xs font-medium text-slate-600 mb-1 block">{label}</label>
                  <Input
                    type="number" step="0.1" min="0"
                    value={form[key as keyof RuleFormData]}
                    onChange={(e) => setField(key as keyof RuleFormData, e.target.value)}
                    className="h-8 text-sm"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">Working Days/Month</label>
                <Input type="number" min="1" value={form.workingDaysPerMonth} onChange={(e) => setField("workingDaysPerMonth", e.target.value)} className="h-8 text-sm" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">Working Hours/Month</label>
                <Input type="number" min="1" value={form.workingHoursPerMonth} onChange={(e) => setField("workingHoursPerMonth", e.target.value)} className="h-8 text-sm" />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAdvanced((p) => !p)}
              className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"
            >
              {showAdvanced ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              Advanced Settings (Late/Early deductions, EPF/ETF rates)
            </button>

            {showAdvanced && (
              <div className="space-y-4 border-t border-slate-100 pt-4">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-600 mb-1 block">Grace Period (mins)</label>
                    <Input type="number" min="0" value={form.gracePeriodMinutes} onChange={(e) => setField("gracePeriodMinutes", e.target.value)} className="h-8 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 mb-1 block">Late Deduction Mode</label>
                    <SearchableSelect
                      options={DEDUCTION_MODES.map((m) => ({ value: m, label: m }))}
                      value={form.lateDeductionMode}
                      onValueChange={(v) => setField("lateDeductionMode", v)}
                      placeholder="Select mode"
                      width="160px"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 mb-1 block">Late Value</label>
                    <Input type="number" min="0" step="0.01" value={form.lateDeductionValue} onChange={(e) => setField("lateDeductionValue", e.target.value)} className="h-8 text-sm" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-600 mb-1 block">Early Deduction Mode</label>
                    <SearchableSelect
                      options={DEDUCTION_MODES.map((m) => ({ value: m, label: m }))}
                      value={form.earlyDeductionMode}
                      onValueChange={(v) => setField("earlyDeductionMode", v)}
                      placeholder="Select mode"
                      width="160px"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 mb-1 block">Early Value</label>
                    <Input type="number" min="0" step="0.01" value={form.earlyDeductionValue} onChange={(e) => setField("earlyDeductionValue", e.target.value)} className="h-8 text-sm" />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {[
                    { key: "epfEmployeeRate", label: "EPF Employee Rate" },
                    { key: "epfEmployerRate", label: "EPF Employer Rate" },
                    { key: "etfEmployerRate", label: "ETF Employer Rate" },
                  ].map(({ key, label }) => (
                    <div key={key}>
                      <label className="text-xs font-medium text-slate-600 mb-1 block">{label}</label>
                      <Input type="number" step="0.01" min="0" max="1" value={form[key as keyof RuleFormData]} onChange={(e) => setField(key as keyof RuleFormData, e.target.value)} className="h-8 text-sm" />
                    </div>
                  ))}
                </div>

                <div className="max-w-[160px]">
                  <label className="text-xs font-medium text-slate-600 mb-1 block">Rounding Mode</label>
                  <SearchableSelect
                    options={[
                      { value: "HALF_UP", label: "Half Up" },
                      { value: "FLOOR", label: "Floor" },
                      { value: "CEIL", label: "Ceil" },
                    ]}
                    value={form.roundingMode}
                    onValueChange={(v) => setField("roundingMode", v)}
                    placeholder="Select mode"
                    width="160px"
                  />
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={creating}>
              {creating ? "Creating…" : "Create & Activate Rule"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
