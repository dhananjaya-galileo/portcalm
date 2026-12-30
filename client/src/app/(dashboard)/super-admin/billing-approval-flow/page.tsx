"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, ChevronUp, ChevronDown, Save, RotateCcw } from "lucide-react";
import { toast } from "react-hot-toast";
import {
  getApprovalFlow,
  replaceApprovalFlow,
  getAllRoles,
  type BillingApprovalFlowStep,
  type BillingApprovalFlowType,
} from "@/api/super-admin";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// ─── Roles allowed in billing approval flows ──────────────────────────────────

const BILLING_FLOW_ALLOWED_ROLES = new Set([
  "HR_DATA_ANALYST",
  "VISA_TEAM_HEAD",
  "DIVISION_HEAD",
  "DIVISION_ER",
  "PAYROLL_HEAD",
  "ONBOARDING_HEAD",
  "ANALYST",
  "SENIOR_MANAGER_HR",
  "GENERAL_HR_MANAGER",
  "GM",
  "FINANCE_TEAM",
  "FINANCE_HEAD",
]);

// ─── Allowed first-step roles per flow type ───────────────────────────────────

const FIRST_STEP_ROLES: Record<BillingApprovalFlowType, string[]> = {
  LEP: ["HR_DATA_ANALYST", "VISA_TEAM_HEAD", "FINANCE_TEAM", "FINANCE_HEAD"],
  RVP: ["HR_DATA_ANALYST", "VISA_TEAM_HEAD", "FINANCE_TEAM", "FINANCE_HEAD"],
  ONB: ["ANALYST", "HR_DATA_ANALYST", "PAYROLL_HEAD", "FINANCE_TEAM", "FINANCE_HEAD"],
  HRM: ["ANALYST", "HR_DATA_ANALYST", "PAYROLL_HEAD", "FINANCE_TEAM", "FINANCE_HEAD"],
  HR_REVENUE: ["PAYROLL_HEAD", "ONBOARDING_HEAD"],
  VISA_REVENUE: ["HR_DATA_ANALYST"],
};

// ─── Max steps allowed per flow type (undefined = unlimited) ─────────────────

const MAX_STEPS: Partial<Record<BillingApprovalFlowType, number>> = {
  LEP: 4,
  RVP: 4,
  ONB: 4,
  HRM: 4,
  HR_REVENUE: 3,
  VISA_REVENUE: 4,
};

// ─── Allowed roles restricted per step position per flow type ─────────────────
// Only applies beyond step 0. If defined, the dropdown shows only those roles.

const STEP_ALLOWED_ROLES: Partial<Record<BillingApprovalFlowType, Record<number, string[]>>> = {
  LEP: {
    1: ["VISA_TEAM_HEAD"],
    2: ["DIVISION_HEAD"],
    3: ["GM"],
  },
  RVP: {
    1: ["VISA_TEAM_HEAD"],
    2: ["DIVISION_HEAD"],
    3: ["GM"],
  },
  ONB: {
    1: ["PAYROLL_HEAD"],
    2: ["DIVISION_HEAD", "DIVISION_ER"],
    3: ["GENERAL_HR_MANAGER"],
  },
  HRM: {
    1: ["PAYROLL_HEAD"],
    2: ["DIVISION_HEAD", "DIVISION_ER"],
    3: ["GENERAL_HR_MANAGER"],
  },
  HR_REVENUE: {
    1: ["GENERAL_HR_MANAGER"],
    2: ["FINANCE_TEAM", "FINANCE_HEAD"],
  },
  VISA_REVENUE: {
    1: ["VISA_TEAM_HEAD"],
    2: ["GM"],
    3: ["FINANCE_TEAM", "FINANCE_HEAD"],
  },
};

// ─── Flow type metadata ────────────────────────────────────────────────────────

const FLOW_TYPES: { value: BillingApprovalFlowType; label: string }[] = [
  { value: "LEP", label: "Landing Endorsement Processing" },
  { value: "RVP", label: "Resident Visa Processing" },
  { value: "ONB", label: "Onboarding Processing Fee" },
  { value: "HRM", label: "HR Management Fee" },
  { value: "HR_REVENUE", label: "HR Revenue (ONB | HRM)" },
  { value: "VISA_REVENUE", label: "Visa Revenue (LE | RV)" },
];

// ─── Types ─────────────────────────────────────────────────────────────────────

interface RoleOption {
  id: string;
  name: string;
  displayName: string;
}

interface DraftStep {
  id?: string;
  order: number;
  label: string;
  role: string; // single role name
}

// ─── Page ──────────────────────────────────────────────────────────────────────

export default function BillingApprovalFlowPage() {
  const [activeFlowType, setActiveFlowType] = useState<BillingApprovalFlowType>("LEP");
  const [flowCache, setFlowCache] = useState<Record<string, BillingApprovalFlowStep[]>>({});
  const [draft, setDraft] = useState<DraftStep[]>([]);
  const [savedSteps, setSavedSteps] = useState<BillingApprovalFlowStep[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [pendingTab, setPendingTab] = useState<BillingApprovalFlowType | null>(null);

  // Load roles once
  useEffect(() => {
    getAllRoles()
      .then((res) => {
        const rawRoles: RoleOption[] = Array.isArray(res?.data) ? res.data : [];
        setRoles(rawRoles);
      })
      .catch(() => toast.error("Failed to load roles"));
  }, []);

  // Load flow when tab changes
  useEffect(() => {
    if (flowCache[activeFlowType]) {
      const steps = flowCache[activeFlowType];
      setSavedSteps(steps);
      setDraft(stepsToDraft(steps));
      setIsDirty(false);
      return;
    }
    setLoading(true);
    getApprovalFlow(activeFlowType)
      .then((steps) => {
        setFlowCache((prev) => ({ ...prev, [activeFlowType]: steps }));
        setSavedSteps(steps);
        setDraft(stepsToDraft(steps));
        setIsDirty(false);
      })
      .catch(() => toast.error("Failed to load approval flow"))
      .finally(() => setLoading(false));
  }, [activeFlowType]);

  const stepsToDraft = (steps: BillingApprovalFlowStep[]): DraftStep[] =>
    steps.map((s) => ({
      id: s.id,
      order: s.order,
      label: s.label,
      role: s.allowedRoles[0] ?? "",
    }));

  const markDirty = (newDraft: DraftStep[]) => {
    setDraft(newDraft);
    setIsDirty(true);
  };

  const addStep = () => {
    const nextOrder = draft.length > 0 ? Math.max(...draft.map((s) => s.order)) + 1 : 1;
    markDirty([...draft, { order: nextOrder, label: "", role: "" }]);
  };

  const removeStep = (idx: number) => {
    markDirty(
      draft.filter((_, i) => i !== idx).map((s, i) => ({ ...s, order: i + 1 })),
    );
  };

  const moveStep = (idx: number, direction: "up" | "down") => {
    const next = [...draft];
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= next.length) return;
    [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
    markDirty(next.map((s, i) => ({ ...s, order: i + 1 })));
  };

  const handleRoleChange = (idx: number, roleName: string) => {
    const roleObj = roles.find((r) => r.name === roleName);
    const autoLabel = roleObj?.displayName ?? "";
    markDirty(
      draft.map((s, i) =>
        i === idx ? { ...s, role: roleName, label: autoLabel } : s,
      ),
    );
  };

  const handleLabelChange = (idx: number, label: string) => {
    markDirty(draft.map((s, i) => (i === idx ? { ...s, label } : s)));
  };

  const handleReset = () => {
    setDraft(stepsToDraft(savedSteps));
    setIsDirty(false);
  };

  const handleSave = async () => {
    for (const step of draft) {
      if (!step.label.trim()) {
        toast.error("All steps must have a label");
        return;
      }
      if (!step.role) {
        toast.error(`Step "${step.label || `#${step.order}`}" must have a role`);
        return;
      }
    }

    try {
      setSaving(true);
      const updated = await replaceApprovalFlow(
        activeFlowType,
        draft.map((s) => ({ order: s.order, label: s.label.trim(), allowedRoles: [s.role] })),
      );
      setFlowCache((prev) => ({ ...prev, [activeFlowType]: updated }));
      setSavedSteps(updated);
      setDraft(stepsToDraft(updated));
      setIsDirty(false);
      toast.success("Approval flow saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save approval flow");
    } finally {
      setSaving(false);
    }
  };

  const handleTabChange = (ft: BillingApprovalFlowType) => {
    if (isDirty) {
      setPendingTab(ft);
      return;
    }
    setActiveFlowType(ft);
    setIsDirty(false);
  };

  const confirmTabSwitch = () => {
    if (pendingTab) {
      setActiveFlowType(pendingTab);
      setIsDirty(false);
    }
    setPendingTab(null);
  };

  return (
    <>
    <AlertDialog open={pendingTab !== null} onOpenChange={(open) => { if (!open) setPendingTab(null); }}>
      <AlertDialogContent className="max-w-sm p-0 overflow-hidden gap-0">
        {/* Colored header band */}
        <div className="bg-amber-50 border-b border-amber-100 px-6 pt-6 pb-5 flex items-start gap-4">
          <div className="flex items-center justify-center w-11 h-11 rounded-full bg-amber-100 border border-amber-200 shrink-0">
            <svg className="w-5 h-5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
            </svg>
          </div>
          <div>
            <AlertDialogTitle className="text-gray-900 text-base font-semibold leading-tight">
              Unsaved Changes
            </AlertDialogTitle>
            <AlertDialogDescription className="text-amber-700 text-sm mt-1 leading-snug">
              You have unsaved changes in this flow. Switching tabs will discard them.
            </AlertDialogDescription>
          </div>
        </div>
        {/* Footer */}
        <div className="bg-white px-6 py-4 flex justify-end gap-2">
          <AlertDialogCancel className="border border-gray-200 text-gray-700 bg-white hover:bg-gray-50 rounded-lg px-4 py-2 text-sm font-medium">
            Stay
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={confirmTabSwitch}
            className="bg-red-600 hover:bg-red-700 text-white border-0 rounded-lg px-4 py-2 text-sm font-medium"
          >
            Discard &amp; Switch
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
    <div className="max-w-3xl mx-auto">
      {/* Header */}
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Billing Approval Flow</h1>
          <p className="text-gray-600 mt-1">
            Configure the sequential approval steps for each billing report type.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isDirty && (
            <button
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 transition-colors"
            >
              <RotateCcw size={14} />
              Reset
            </button>
          )}
          <button
            onClick={handleSave}
            disabled={saving || !isDirty}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm bg-gray-900 text-white rounded-lg hover:bg-gray-800 disabled:opacity-40 transition-colors font-medium"
          >
            <Save size={14} />
            {saving ? "Saving..." : "Save Flow"}
          </button>
        </div>
      </div>

      {/* Flow type tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1 mb-6 bg-gray-100 rounded-xl p-1">
        {FLOW_TYPES.map((ft) => (
          <button
            key={ft.value}
            onClick={() => handleTabChange(ft.value)}
            className={`min-w-0 py-2 px-2 rounded-lg text-xs font-semibold text-center transition-colors ${
              activeFlowType === ft.value
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            <span className="block font-bold">{ft.value}</span>
            <span className="block font-normal text-[10px] leading-tight mt-0.5 opacity-70">{ft.label}</span>
          </button>
        ))}
      </div>

      {/* Steps */}
      {loading ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-500">
          Loading...
        </div>
      ) : (
        <div className="space-y-3">
          {draft.length === 0 && (
            <div className="bg-white rounded-xl border border-dashed border-gray-300 p-10 text-center text-gray-400">
              No steps configured for this flow type. Add the first step below.
            </div>
          )}

          {draft.map((step, idx) => (
            <div
              key={idx}
              className="bg-white border border-gray-200 rounded-xl p-5 flex gap-4 items-start shadow-sm"
            >
              {/* Reorder */}
              <div className="flex flex-col items-center gap-1 pt-1">
                <button
                  onClick={() => moveStep(idx, "up")}
                  disabled={idx === 0}
                  className="p-1 rounded text-gray-300 hover:text-gray-600 hover:bg-gray-100 disabled:opacity-20 transition-colors"
                >
                  <ChevronUp size={15} />
                </button>
                <span className="text-xs font-bold text-gray-400 select-none">{idx + 1}</span>
                <button
                  onClick={() => moveStep(idx, "down")}
                  disabled={idx === draft.length - 1}
                  className="p-1 rounded text-gray-300 hover:text-gray-600 hover:bg-gray-100 disabled:opacity-20 transition-colors"
                >
                  <ChevronDown size={15} />
                </button>
              </div>

              {/* Fields */}
              <div className="flex-1 space-y-3">
                {/* Role select */}
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                    Allowed Role
                  </label>
                  <select
                    value={step.role}
                    onChange={(e) => handleRoleChange(idx, e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select a role...</option>
                    {roles
                      .filter((r) => BILLING_FLOW_ALLOWED_ROLES.has(r.name))
                      .filter((r) => {
                        if (idx === 0) return FIRST_STEP_ROLES[activeFlowType].includes(r.name);
                        const restricted = STEP_ALLOWED_ROLES[activeFlowType]?.[idx];
                        if (restricted) return restricted.includes(r.name);
                        return r.name === step.role || !draft.some((s, i) => i !== idx && s.role === r.name);
                      })
                      .map((r) => (
                        <option key={r.id} value={r.name}>
                          {r.displayName}
                        </option>
                      ))}
                  </select>
                </div>

                {/* Label — auto-filled, editable */}
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                    Step Label
                  </label>
                  <input
                    type="text"
                    value={step.label}
                    onChange={(e) => handleLabelChange(idx, e.target.value)}
                    placeholder="Auto-filled from role, or type a custom label"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Remove */}
              <button
                onClick={() => removeStep(idx)}
                className="p-2 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors mt-0.5"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}

          {(!MAX_STEPS[activeFlowType] || draft.length < MAX_STEPS[activeFlowType]) && (
            <button
              onClick={addStep}
              className="w-full flex items-center justify-center gap-2 py-3 border border-dashed border-gray-300 rounded-xl text-sm text-gray-500 hover:border-gray-400 hover:text-gray-700 hover:bg-gray-50 transition-colors"
            >
              <Plus size={16} />
              Add Step
            </button>
          )}
        </div>
      )}
    </div>
    </>
  );
}
