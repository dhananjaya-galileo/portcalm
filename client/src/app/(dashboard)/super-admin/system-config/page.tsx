"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CalendarClock, Hash, Loader2, Pencil, Check, X } from "lucide-react";
import toast from "react-hot-toast";
import {
  getRequestNumberConfig,
  updateRequestNumberConfig,
  getPcecBatchNumberConfig,
  updatePcecBatchNumberConfig,
  getDependantPcecBatchNumberConfig,
  updateDependantPcecBatchNumberConfig,
  getVisaCancellationBatchNumberConfig,
  updateVisaCancellationBatchNumberConfig,
  getRvExtensionWindowConfig,
  updateRvExtensionWindowConfig,
  getRvUpcomingRenewalConfig,
  updateRvUpcomingRenewalConfig,
  getBatchEntryLimitConfig,
  updateBatchEntryLimitConfig,
  type SystemConfig,
} from "@/api/super-admin";
import { PassportValidityRulesCard } from "@/components/common/PassportValidityRulesCard";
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

interface ConfigItemDef {
  key: string;
  label: string;
  description: string;
  icon: typeof Hash;
  get: () => Promise<SystemConfig | null>;
  update: (value: string) => Promise<SystemConfig>;
  confirmMessage: (value: string) => ReactNode;
  /** Shown instead of the raw value when set; also used when the key isn't set yet. */
  formatValue?: (value: string | null) => string;
}

// Register new editable configs here as they come up — each gets a row for free.
const CONFIG_ITEMS: ConfigItemDef[] = [
  {
    key: "REQUEST_NUMBER",
    label: "Request Number",
    description:
      "Shared counter used when generating candidate/employee request letters. The next letter issued uses this value + 1.",
    icon: Hash,
    get: getRequestNumberConfig,
    update: updateRequestNumberConfig,
    confirmMessage: (value) => (
      <>
        The next request letter generated will use{" "}
        <span className="font-medium text-gray-900">{Number(value) + 1}</span>
        . Setting this lower than a number already issued on an existing letter can create
        duplicates.
      </>
    ),
  },
  {
    key: "PCEC_BATCH_NUMBER",
    label: "PCEC Batch Number",
    description:
      "Batch sequence counter used when generating Candidate/Employee PCEC batches. The next batch generated uses this value + 1 (e.g. PCBPO/B001/001).",
    icon: Hash,
    get: getPcecBatchNumberConfig,
    update: updatePcecBatchNumberConfig,
    confirmMessage: (value) => (
      <>
        The next PCEC batch generated will use batch number{" "}
        <span className="font-medium text-gray-900">
          B{String(Number(value) + 1).padStart(3, "0")}
        </span>{" "}
        (PCBPO/B{String(Number(value) + 1).padStart(3, "0")}/001). Setting this lower than a number already issued on an existing batch can create duplicates.
      </>
    ),
    formatValue: (value) =>
      value === null ? "Not set" : `${value} (B${String(Number(value)).padStart(3, "0")})`,
  },
  {
    key: "DEPENDANT_PCEC_BATCH_NUMBER",
    label: "Dependant PCEC Batch Number",
    description:
      "Batch sequence counter used when generating Dependant PCEC batches. The next batch generated uses this value + 1 (e.g. PCBPO/DV/B65/001).",
    icon: Hash,
    get: getDependantPcecBatchNumberConfig,
    update: updateDependantPcecBatchNumberConfig,
    confirmMessage: (value) => (
      <>
        The next Dependant PCEC batch generated will use batch number{" "}
        <span className="font-medium text-gray-900">
          B{Number(value) + 1}
        </span>{" "}
        (PCBPO/DV/B{Number(value) + 1}/001). Setting this lower than a number already issued on an existing batch can create duplicates.
      </>
    ),
    formatValue: (value) =>
      value === null ? "Not set" : `${value} (B${Number(value)})`,
  },
  {
    key: "VISA_CANCELLATION_BATCH_NUMBER",
    label: "Visa Cancellation Batch Number",
    description:
      "Batch sequence counter used when generating Visa Cancellation Request letters to DIE. The next batch generated uses this value + 1 (e.g. PCBPO/CANCELLATION/BATCH/005).",
    icon: Hash,
    get: getVisaCancellationBatchNumberConfig,
    update: updateVisaCancellationBatchNumberConfig,
    confirmMessage: (value) => (
      <>
        The next Visa Cancellation batch generated will use batch number{" "}
        <span className="font-medium text-gray-900">
          {String(Number(value) + 1).padStart(3, "0")}
        </span>{" "}
        (PCBPO/CANCELLATION/BATCH/{String(Number(value) + 1).padStart(3, "0")}). Setting this lower than a number already issued on an existing batch can create duplicates.
      </>
    ),
    formatValue: (value) =>
      value === null ? "Not set" : `${value} (${String(Number(value)).padStart(3, "0")})`,
  },
  {
    key: "RV_EXTENSION_WINDOW_WEEKS",
    label: "RV Extension Restriction (weeks)",
    description:
      "Division ER can request an RV extension only within this many weeks before the residence visa expires. 0 = no restriction. Not set = 6 weeks. Max 52.",
    icon: CalendarClock,
    get: getRvExtensionWindowConfig,
    update: updateRvExtensionWindowConfig,
    confirmMessage: (value) =>
      Number(value) === 0 ? (
        "RV extension requests will be allowed at any time."
      ) : (
        <>
          RV extension requests will be allowed only within the last{" "}
          <span className="font-medium text-gray-900">{Number(value)}</span> week
          {Number(value) === 1 ? "" : "s"} before the residence visa expires.
        </>
      ),
    formatValue: (value) =>
      value === null ? "6 weeks (default)" : Number(value) === 0 ? "No restriction" : `${Number(value)} weeks`,
  },
  {
    key: "RV_UPCOMING_RENEWAL_MONTHS",
    label: "Upcoming RV Renewals (months)",
    description:
      "RV Renewal tracker lists employees whose residence visa or contract ends within this many months. Not set = 3 months. Min 1, max 12.",
    icon: CalendarClock,
    get: getRvUpcomingRenewalConfig,
    update: updateRvUpcomingRenewalConfig,
    confirmMessage: (value) => (
      <>
        The RV Renewal tracker will list employees whose residence visa or contract ends within the next{" "}
        <span className="font-medium text-gray-900">{Number(value)}</span> month
        {Number(value) === 1 ? "" : "s"}.
      </>
    ),
    formatValue: (value) =>
      value === null ? "3 months (default)" : `${Number(value)} month${Number(value) === 1 ? "" : "s"}`,
  },
  {
    key: "BATCH_ENTRY_LIMIT",
    label: "Batch Entry Limit",
    description:
      "Maximum number of entries allowed per batch (e.g. DIE and LE batches). Default 10. Only Super Admin or Visa Team Head can change this limit.",
    icon: Hash,
    get: getBatchEntryLimitConfig,
    update: updateBatchEntryLimitConfig,
    confirmMessage: (value) => (
      <>
        Each batch will now be limited to a maximum of{" "}
        <span className="font-medium text-gray-900">{Number(value)}</span>{" "}
        entries.
      </>
    ),
    formatValue: (value) =>
      value === null ? "10 entries (default)" : `${Number(value)} entries`,
  },
];

function ConfigRow({ def }: { def: ConfigItemDef }) {
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmValue, setConfirmValue] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setConfig(await def.get());
    } catch {
      toast.error(`Failed to load ${def.label}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startEdit = () => {
    setDraft(config?.value ?? "");
    setEditing(true);
  };

  const requestSave = () => {
    if (!/^\d+$/.test(draft)) {
      toast.error("Value must be a whole number");
      return;
    }
    setConfirmValue(draft);
  };

  const confirmSave = async () => {
    if (confirmValue === null) return;
    setSaving(true);
    try {
      setConfig(await def.update(confirmValue));
      setEditing(false);
      toast.success(`${def.label} updated`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to update ${def.label}`);
    } finally {
      setSaving(false);
      setConfirmValue(null);
    }
  };

  const Icon = def.icon;
  const current = config ? Number(config.value) : null;

  return (
    <>
      <AlertDialog open={confirmValue !== null} onOpenChange={(open) => { if (!open) setConfirmValue(null); }}>
        <AlertDialogContent className="bg-white">
          <AlertDialogHeader>
            <AlertDialogTitle>Change {def.label}?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmValue !== null ? def.confirmMessage(confirmValue) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving} className="cursor-pointer disabled:cursor-not-allowed">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={saving}
              className="bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:cursor-not-allowed"
              onClick={confirmSave}
            >
              {saving ? "Saving…" : "Yes, update"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="flex items-center justify-between py-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
            <Icon size={16} className="text-blue-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-900">{def.label}</p>
            <p className="text-xs text-gray-400 mt-0.5 max-w-md">{def.description}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {loading ? (
            <Loader2 size={16} className="animate-spin text-gray-400" />
          ) : editing ? (
            <>
              <input
                type="text"
                inputMode="numeric"
                value={draft}
                onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ""))}
                className="w-32 px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                autoFocus
              />
              <button
                type="button"
                onClick={requestSave}
                disabled={saving}
                className="p-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
              >
                <Check size={14} />
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                disabled={saving}
                className="p-1.5 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
              >
                <X size={14} />
              </button>
            </>
          ) : (
            <>
              <span className="text-sm font-mono text-gray-900 bg-gray-50 border border-gray-200 rounded-lg px-3 py-1.5 min-w-[80px] text-center">
                {def.formatValue
                  ? def.formatValue(config?.value ?? null)
                  : current === null
                    ? "Not set"
                    : current}
              </span>
              <button
                type="button"
                onClick={startEdit}
                className="p-1.5 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 cursor-pointer transition-colors"
              >
                <Pencil size={14} />
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
}

export default function SystemConfigPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">System Config</h1>
        <p className="text-gray-500 mt-1 text-sm">
          Editable system-wide values.
        </p>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 divide-y divide-gray-100">
        {CONFIG_ITEMS.map((def) => (
          <ConfigRow key={def.key} def={def} />
        ))}
      </div>

      <PassportValidityRulesCard />
    </div>
  );
}
