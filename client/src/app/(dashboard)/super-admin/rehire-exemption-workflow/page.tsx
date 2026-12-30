"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, ChevronUp, ChevronDown, Save, RotateCcw } from "lucide-react";
import { toast } from "react-hot-toast";
import {
  getExemptionFlowSteps,
  replaceExemptionFlow,
  type RehireExemptionFlowStep,
} from "@/api/rehire-compliance";
import { getAllRoles } from "@/api/super-admin";

interface RoleOption {
  id: string;
  name: string;
  displayName: string;
}

// Only these roles participate in the rehire exemption approval chain
// (mirrors REHIRE_FULL_VISIBILITY_ROLES minus SUPER_ADMIN in backend/src/constants/rehireCompliance.constants.ts).
const ALLOWED_APPROVER_ROLES = new Set(["GENERAL_HR_MANAGER", "GM", "HR_MANAGER"]);

interface DraftStep {
  id?: string;
  order: number;
  label: string;
  role: string; // single role per step, stored as allowedRoles: [role]
}

export default function RehireExemptionWorkflowPage() {
  const [draft, setDraft] = useState<DraftStep[]>([]);
  const [savedSteps, setSavedSteps] = useState<RehireExemptionFlowStep[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const stepsToDraft = (steps: RehireExemptionFlowStep[]): DraftStep[] =>
    steps.map((s) => ({
      id: s.id,
      order: s.order,
      label: s.label,
      role: s.allowedRoles[0] ?? "",
    }));

  useEffect(() => {
    getAllRoles()
      .then((res) => {
        const rawRoles: RoleOption[] = Array.isArray(res?.data) ? res.data : [];
        setRoles(rawRoles.filter((r) => ALLOWED_APPROVER_ROLES.has(r.name)));
      })
      .catch(() => toast.error("Failed to load roles"));

    setLoading(true);
    getExemptionFlowSteps()
      .then((res) => {
        const steps = res?.data ?? [];
        setSavedSteps(steps);
        setDraft(stepsToDraft(steps));
        setIsDirty(false);
      })
      .catch(() => toast.error("Failed to load rehire exemption approval flow"))
      .finally(() => setLoading(false));
  }, []);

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
      draft.map((s, i) => (i === idx ? { ...s, role: roleName, label: s.label || autoLabel } : s)),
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
    if (draft.length === 0) {
      toast.error("The flow must have at least one step");
      return;
    }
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
      const updated = await replaceExemptionFlow(
        draft.map((s) => ({ order: s.order, label: s.label.trim(), allowedRoles: [s.role] })),
      );
      setSavedSteps(updated);
      setDraft(stepsToDraft(updated));
      setIsDirty(false);
      toast.success("Rehire exemption approval flow saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save approval flow");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Rehire Exemption Approval Flow</h1>
          <p className="text-gray-600 mt-1">
            Configure who approves a rehire exemption request (bypassing the 12-month rehire
            restriction, or a blacklist) — add, remove, reorder, or reassign stages at any time.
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

      {loading ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-500">
          Loading...
        </div>
      ) : (
        <div className="space-y-3">
          {draft.length === 0 && (
            <div className="bg-white rounded-xl border border-dashed border-gray-300 p-10 text-center text-gray-400">
              No steps configured yet. Add the first step below — until then, exemption requests
              cannot be submitted.
            </div>
          )}

          {draft.map((step, idx) => (
            <div
              key={idx}
              className="bg-white border border-gray-200 rounded-xl p-5 flex gap-4 items-start shadow-sm"
            >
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

              <div className="flex-1 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                    Approver Role
                  </label>
                  <select
                    value={step.role}
                    onChange={(e) => handleRoleChange(idx, e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select a role...</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.name}>
                        {r.displayName}
                      </option>
                    ))}
                  </select>
                </div>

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

              <button
                onClick={() => removeStep(idx)}
                className="p-2 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors mt-0.5"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}

          <button
            onClick={addStep}
            className="w-full flex items-center justify-center gap-2 py-3 border border-dashed border-gray-300 rounded-xl text-sm text-gray-500 hover:border-gray-400 hover:text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <Plus size={16} />
            Add Step
          </button>
        </div>
      )}
    </div>
  );
}
