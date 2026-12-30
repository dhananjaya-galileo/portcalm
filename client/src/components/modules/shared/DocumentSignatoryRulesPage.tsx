"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, Pencil, Save, X } from "lucide-react";
import { toast } from "react-hot-toast";
import {
  getDocumentSignatoryRules,
  createDocumentSignatoryRule,
  updateDocumentSignatoryRule,
  deleteDocumentSignatoryRule,
  type DocumentSignatoryRule,
  type DocumentSignatoryRuleInput,
} from "@/api/super-admin";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// Document type codes — must mirror DOCUMENT_TYPES in backend/src/config/documentTypes.config.ts
const DOCUMENT_TYPE_OPTIONS = [
  { value: "OFFER-LOCAL", label: "Offer Letter (Local)" },
  { value: "CONTRACT-GEN", label: "General Employment Contract" },
  { value: "ALLOW-CONF-HS", label: "Confirmation of Allowance Entitlement" },
  { value: "TERM", label: "Termination Letter" },
  { value: "TERM-DET", label: "Termination Letter (Detailed)" },
];

const SIGNATORY_OPTIONS = ["General Manager", "General HR Manager", "Senior Manager HR", "Manager HR", "CEO", "COO"];

const FIXED_CURRENCY = "USD";

function documentTypeLabel(code: string): string {
  return DOCUMENT_TYPE_OPTIONS.find((opt) => opt.value === code)?.label ?? code;
}

interface DraftRule {
  documentName: string;
  fromSalary: string;
  toSalary: string;
  currencyType: string;
  signatory: string;
  isActive: boolean;
}

const EMPTY_DRAFT: DraftRule = {
  documentName: "",
  fromSalary: "",
  toSalary: "",
  currencyType: FIXED_CURRENCY,
  signatory: "",
  isActive: true,
};

function toDraft(rule: DocumentSignatoryRule): DraftRule {
  return {
    documentName: rule.documentName,
    fromSalary: rule.fromSalary,
    toSalary: rule.toSalary ?? "",
    currencyType: rule.currencyType,
    signatory: rule.signatory,
    isActive: rule.isActive,
  };
}

function toPayload(draft: DraftRule): DocumentSignatoryRuleInput {
  return {
    documentName: draft.documentName.trim(),
    fromSalary: Number(draft.fromSalary),
    toSalary: Number(draft.toSalary),
    currencyType: FIXED_CURRENCY,
    signatory: draft.signatory.trim(),
    isActive: draft.isActive,
  };
}

function validateDraft(draft: DraftRule): string | null {
  if (!draft.documentName.trim()) return "Document is required";
  if (draft.fromSalary.trim() === "" || Number.isNaN(Number(draft.fromSalary))) return "From salary is required";
  if (draft.toSalary.trim() === "" || Number.isNaN(Number(draft.toSalary))) return "To salary is required";
  if (Number(draft.toSalary) <= Number(draft.fromSalary)) return "To salary must be greater than from salary";
  if (!draft.signatory.trim()) return "Signatory is required";
  return null;
}

export default function DocumentSignatoryRulesPage() {
  const [rules, setRules] = useState<DocumentSignatoryRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newDraft, setNewDraft] = useState<DraftRule>(EMPTY_DRAFT);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<DraftRule>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const loadRules = () => {
    setLoading(true);
    getDocumentSignatoryRules()
      .then(setRules)
      .catch(() => toast.error("Failed to load document signatory rules"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadRules();
  }, []);

  const startCreate = () => {
    setEditingId(null);
    setNewDraft(EMPTY_DRAFT);
    setCreating(true);
  };

  const cancelCreate = () => {
    setCreating(false);
    setNewDraft(EMPTY_DRAFT);
  };

  const submitCreate = async () => {
    const error = validateDraft(newDraft);
    if (error) {
      toast.error(error);
      return;
    }
    setSaving(true);
    try {
      const created = await createDocumentSignatoryRule(toPayload(newDraft));
      setRules((prev) => [...prev, created]);
      toast.success("Rule created");
      cancelCreate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create rule");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (rule: DocumentSignatoryRule) => {
    setCreating(false);
    setEditingId(rule.id);
    setEditDraft(toDraft(rule));
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const submitEdit = async (id: string) => {
    const error = validateDraft(editDraft);
    if (error) {
      toast.error(error);
      return;
    }
    setSaving(true);
    try {
      const updated = await updateDocumentSignatoryRule(id, toPayload(editDraft));
      setRules((prev) => prev.map((r) => (r.id === id ? updated : r)));
      toast.success("Rule updated");
      setEditingId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update rule");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDeleteId) return;
    const id = pendingDeleteId;
    setPendingDeleteId(null);
    try {
      await deleteDocumentSignatoryRule(id);
      setRules((prev) => prev.filter((r) => r.id !== id));
      toast.success("Rule deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete rule");
    }
  };

  const renderFields = (draft: DraftRule, onChange: (next: DraftRule) => void) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
      <div className="lg:col-span-2">
        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
          Document Type
        </label>
        <select
          value={draft.documentName}
          onChange={(e) => onChange({ ...draft, documentName: e.target.value })}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">Select a document...</option>
          {DOCUMENT_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
          From Salary <span className="text-red-500">*</span>
        </label>
        <input
          type="number"
          required
          value={draft.fromSalary}
          onChange={(e) => onChange({ ...draft, fromSalary: e.target.value })}
          placeholder="0"
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
          To Salary <span className="text-red-500">*</span>
        </label>
        <input
          type="number"
          required
          value={draft.toSalary}
          onChange={(e) => onChange({ ...draft, toSalary: e.target.value })}
          placeholder="2500"
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
          Currency
        </label>
        <input
          type="text"
          value={FIXED_CURRENCY}
          readOnly
          disabled
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-gray-100 text-gray-500 cursor-not-allowed"
        />
      </div>

      <div className="lg:col-span-6">
        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
          Signatory
        </label>
        <select
          value={draft.signatory}
          onChange={(e) => onChange({ ...draft, signatory: e.target.value })}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">Select a signatory...</option>
          {SIGNATORY_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <div className="lg:col-span-6 flex items-center gap-2">
        <input
          id="isActive"
          type="checkbox"
          checked={draft.isActive}
          onChange={(e) => onChange({ ...draft, isActive: e.target.checked })}
          className="h-4 w-4 rounded border-gray-300"
        />
        <label htmlFor="isActive" className="text-sm text-gray-600">
          Active
        </label>
      </div>
    </div>
  );

  return (
    <>
      <AlertDialog open={pendingDeleteId !== null} onOpenChange={(open) => { if (!open) setPendingDeleteId(null); }}>
        <AlertDialogContent className="max-w-sm p-0 overflow-hidden gap-0">
          <div className="bg-red-50 border-b border-red-100 px-6 pt-6 pb-5">
            <AlertDialogTitle className="text-gray-900 text-base font-semibold leading-tight">
              Delete this rule?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-red-700 text-sm mt-1 leading-snug">
              This signatory rule will be permanently removed.
            </AlertDialogDescription>
          </div>
          <div className="bg-white px-6 py-4 flex justify-end gap-2">
            <AlertDialogCancel className="border border-gray-200 text-gray-700 bg-white hover:bg-gray-50 rounded-lg px-4 py-2 text-sm font-medium">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-red-600 hover:bg-red-700 text-white border-0 rounded-lg px-4 py-2 text-sm font-medium"
            >
              Delete
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      <div className="max-w-5xl mx-auto">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Document Signatory Rules</h1>
            <p className="text-gray-600 mt-1">
              Default final signatory per document, based on the candidate&apos;s basic salary range.
            </p>
          </div>
          {!creating && (
            <button
              onClick={startCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors font-medium shrink-0"
            >
              <Plus size={14} />
              Add Rule
            </button>
          )}
        </div>

        {creating && (
          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm mb-4">
            {renderFields(newDraft, setNewDraft)}
            <div className="flex justify-end gap-2 mt-4">
              <button
                onClick={cancelCreate}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 transition-colors"
              >
                <X size={14} />
                Cancel
              </button>
              <button
                onClick={submitCreate}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm bg-gray-900 text-white rounded-lg hover:bg-gray-800 disabled:opacity-40 transition-colors font-medium"
              >
                <Save size={14} />
                {saving ? "Saving..." : "Save Rule"}
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-500">Loading...</div>
        ) : rules.length === 0 && !creating ? (
          <div className="bg-white rounded-xl border border-dashed border-gray-300 p-10 text-center text-gray-400">
            No signatory rules configured yet. Add the first rule above.
          </div>
        ) : (
          <div className="space-y-3">
            {rules.map((rule) =>
              editingId === rule.id ? (
                <div key={rule.id} className="bg-white border border-blue-200 rounded-xl p-5 shadow-sm">
                  {renderFields(editDraft, setEditDraft)}
                  <div className="flex justify-end gap-2 mt-4">
                    <button
                      onClick={cancelEdit}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 transition-colors"
                    >
                      <X size={14} />
                      Cancel
                    </button>
                    <button
                      onClick={() => submitEdit(rule.id)}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm bg-gray-900 text-white rounded-lg hover:bg-gray-800 disabled:opacity-40 transition-colors font-medium"
                    >
                      <Save size={14} />
                      {saving ? "Saving..." : "Save"}
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  key={rule.id}
                  className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center gap-4"
                >
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-4 gap-x-4 gap-y-1">
                    <div>
                      <p className="text-xs text-gray-400 uppercase tracking-wide">Document</p>
                      <p className="text-sm font-semibold text-gray-800">{documentTypeLabel(rule.documentName)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase tracking-wide">Salary Range</p>
                      <p className="text-sm text-gray-700">
                        {rule.currencyType} {rule.fromSalary} — {rule.toSalary}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-xs text-gray-400 uppercase tracking-wide">Signatory</p>
                      <p className="text-sm text-gray-700">{rule.signatory}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-xs font-semibold px-2 py-1 rounded-full ${
                        rule.isActive ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-500"
                      }`}
                    >
                      {rule.isActive ? "Active" : "Inactive"}
                    </span>
                    <button
                      onClick={() => startEdit(rule)}
                      className="p-2 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      onClick={() => setPendingDeleteId(rule.id)}
                      className="p-2 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ),
            )}
          </div>
        )}
      </div>
    </>
  );
}
