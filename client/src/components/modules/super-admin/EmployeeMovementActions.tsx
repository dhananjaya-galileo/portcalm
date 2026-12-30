"use client";

import { useImperativeHandle, useState, type Ref } from "react";
import { ArrowLeftRight, Loader2, UserCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";
import {
  addEmployeeInternalTransfer,
  addEmployeeRejoin,
  getEmployeeFilterOptions,
  updateEmployeeInternalTransfer,
  updateEmployeeRejoin,
} from "@/api/employee";
import { getDepartments } from "@/api/hris";

const EMPTY_REJOIN = {
  employeeNo: "",
  rejoinDate: "",
  previousInactiveDate: "",
  previousSubdivisionCode: "",
  previousDesignationId: "",
  remarks: "",
};

const EMPTY_TRANSFER = {
  groupDateOfJoin: "",
  transferDate: "",
  fromSubdivisionCode: "",
  toSubdivisionCode: "",
  fromDesignationId: "",
  toDesignationId: "",
  previousInactiveDate: "",
  remarks: "",
};

type RejoinForm = typeof EMPTY_REJOIN;
type TransferForm = typeof EMPTY_TRANSFER;

const toOptional = (v: string) => (v.trim() ? v.trim() : undefined);

export function FormField({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium text-slate-600">
        {label}
        {required && <span className="ml-0.5 text-red-500">*</span>}
      </Label>
      {children}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

/** Subdivision dropdown with a manual-entry fallback for codes no longer in the list. */
function SubdivisionPicker({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: SearchableSelectOption[];
}) {
  const [manual, setManual] = useState(
    () => !!value && !options.some((o) => o.value === value),
  );

  return (
    <div className="space-y-1">
      {manual ? (
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Enter subdivision code"
        />
      ) : (
        <SearchableSelect
          options={options}
          value={value}
          onValueChange={onChange}
          placeholder="Select subdivision"
          width="var(--radix-popover-trigger-width)"
        />
      )}
      <button
        type="button"
        className="text-xs text-blue-600 hover:underline"
        onClick={() => {
          setManual((m) => !m);
          onChange("");
        }}
      >
        {manual ? "Pick from list" : "Not listed? Enter code manually"}
      </button>
    </div>
  );
}

export interface RejoinRecord {
  id: string;
  employeeNo?: string | null;
  rejoinDate?: string | null;
  previousInactiveDate?: string | null;
  previousSubdivisionCode?: string | null;
  previousDesignationId?: string | null;
  remarks?: string | null;
}

export interface InternalTransferRecord {
  id: string;
  groupDateOfJoin?: string | null;
  transferDate?: string | null;
  fromSubdivisionCode?: string | null;
  toSubdivisionCode?: string | null;
  fromDesignationId?: string | null;
  toDesignationId?: string | null;
  previousInactiveDate?: string | null;
  remarks?: string | null;
}

/** Lets the parent open the dialogs in edit mode for an existing history record. */
export interface EmployeeMovementActionsHandle {
  editRejoin: (record: RejoinRecord) => void;
  editTransfer: (record: InternalTransferRecord) => void;
}

const ymd = (v?: string | null) => v?.slice(0, 10) ?? "";

export default function EmployeeMovementActions({
  employee,
  onSaved,
  ref,
}: {
  employee: {
    id: string;
    groupDateOfJoin?: string | null;
    subdivisionCode?: string | null;
    designationId?: string | null;
  };
  onSaved: () => Promise<void> | void;
  ref?: Ref<EmployeeMovementActionsHandle>;
}) {
  const [subdivisionOptions, setSubdivisionOptions] = useState<
    SearchableSelectOption[]
  >([]);
  const [designationOptions, setDesignationOptions] = useState<
    SearchableSelectOption[]
  >([]);
  const [lookupsLoaded, setLookupsLoaded] = useState(false);
  const [lookupsLoading, setLookupsLoading] = useState(false);

  const [rejoinOpen, setRejoinOpen] = useState(false);
  const [rejoinData, setRejoinData] = useState<RejoinForm>(EMPTY_REJOIN);
  const [rejoinErrors, setRejoinErrors] = useState<
    Partial<Record<"employeeNo" | "rejoinDate", string>>
  >({});
  const [rejoinSubmitting, setRejoinSubmitting] = useState(false);
  const [editingRejoinId, setEditingRejoinId] = useState<string | null>(null);

  const [editingTransferId, setEditingTransferId] = useState<string | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferData, setTransferData] = useState<TransferForm>(EMPTY_TRANSFER);
  const [transferErrors, setTransferErrors] = useState<
    Partial<Record<"groupDateOfJoin" | "transferDate", string>>
  >({});
  const [transferSubmitting, setTransferSubmitting] = useState(false);

  const loadLookups = async () => {
    if (lookupsLoaded || lookupsLoading) return;
    setLookupsLoading(true);
    try {
      const [filterRes, deptRes] = await Promise.allSettled([
        getEmployeeFilterOptions(),
        getDepartments(),
      ]);
      if (filterRes.status === "fulfilled") {
        setSubdivisionOptions(
          (filterRes.value?.data?.subdivisions ?? []).map((s) => ({
            value: s.code,
            label: s.name ? `${s.code} – ${s.name}` : s.code,
          })),
        );
      }
      if (deptRes.status === "fulfilled") {
        const seen = new Set<string>();
        const desigs: SearchableSelectOption[] = [];
        for (const dept of deptRes.value?.data ?? []) {
          for (const d of dept.designations ?? []) {
            if (seen.has(d.id)) continue;
            seen.add(d.id);
            desigs.push({ value: d.id, label: d.title });
          }
        }
        desigs.sort((a, b) => a.label.localeCompare(b.label));
        setDesignationOptions(desigs);
      }
      setLookupsLoaded(true);
    } finally {
      setLookupsLoading(false);
    }
  };

  const openRejoin = (record?: RejoinRecord) => {
    setEditingRejoinId(record?.id ?? null);
    setRejoinData(
      record
        ? {
            employeeNo: record.employeeNo ?? "",
            rejoinDate: ymd(record.rejoinDate),
            previousInactiveDate: ymd(record.previousInactiveDate),
            previousSubdivisionCode: record.previousSubdivisionCode ?? "",
            previousDesignationId: record.previousDesignationId ?? "",
            remarks: record.remarks ?? "",
          }
        : EMPTY_REJOIN,
    );
    setRejoinErrors({});
    setRejoinOpen(true);
    loadLookups();
  };

  const openTransfer = (record?: InternalTransferRecord) => {
    setEditingTransferId(record?.id ?? null);
    setTransferData(
      record
        ? {
            groupDateOfJoin: ymd(record.groupDateOfJoin),
            transferDate: ymd(record.transferDate),
            fromSubdivisionCode: record.fromSubdivisionCode ?? "",
            toSubdivisionCode: record.toSubdivisionCode ?? "",
            fromDesignationId: record.fromDesignationId ?? "",
            toDesignationId: record.toDesignationId ?? "",
            previousInactiveDate: ymd(record.previousInactiveDate),
            remarks: record.remarks ?? "",
          }
        : {
            ...EMPTY_TRANSFER,
            groupDateOfJoin: ymd(employee.groupDateOfJoin),
            fromSubdivisionCode: employee.subdivisionCode ?? "",
            fromDesignationId: employee.designationId ?? "",
          },
    );
    setTransferErrors({});
    setTransferOpen(true);
    loadLookups();
  };

  useImperativeHandle(ref, () => ({
    editRejoin: (record) => openRejoin(record),
    editTransfer: (record) => openTransfer(record),
  }));

  const handleRejoinSubmit = async () => {
    const errs: typeof rejoinErrors = {};
    if (!rejoinData.employeeNo.trim()) errs.employeeNo = "Employee No is required.";
    if (!rejoinData.rejoinDate) errs.rejoinDate = "Rejoin date is required.";
    setRejoinErrors(errs);
    if (Object.keys(errs).length) return;

    setRejoinSubmitting(true);
    try {
      const payload = {
        employeeNo: rejoinData.employeeNo.trim(),
        rejoinDate: rejoinData.rejoinDate,
        previousInactiveDate: toOptional(rejoinData.previousInactiveDate),
        previousSubdivisionCode: toOptional(rejoinData.previousSubdivisionCode),
        previousDesignationId: toOptional(rejoinData.previousDesignationId),
        remarks: toOptional(rejoinData.remarks),
      };
      if (editingRejoinId) {
        const res = await updateEmployeeRejoin(employee.id, editingRejoinId, payload);
        toast.success(res.message);
      } else {
        const res = await addEmployeeRejoin(employee.id, payload);
        toast.success(res.message);
      }
      setRejoinOpen(false);
      await onSaved();
    } catch (err) {
      toast.error((err as Error)?.message || "Failed to save rejoin record");
    } finally {
      setRejoinSubmitting(false);
    }
  };

  const handleTransferSubmit = async () => {
    const errs: typeof transferErrors = {};
    if (!transferData.groupDateOfJoin)
      errs.groupDateOfJoin = "Group date of join is required.";
    if (!transferData.transferDate) errs.transferDate = "Transfer date is required.";
    setTransferErrors(errs);
    if (Object.keys(errs).length) return;

    setTransferSubmitting(true);
    try {
      const payload = {
        groupDateOfJoin: transferData.groupDateOfJoin,
        transferDate: transferData.transferDate,
        fromSubdivisionCode: toOptional(transferData.fromSubdivisionCode),
        toSubdivisionCode: toOptional(transferData.toSubdivisionCode),
        fromDesignationId: toOptional(transferData.fromDesignationId),
        toDesignationId: toOptional(transferData.toDesignationId),
        previousInactiveDate: toOptional(transferData.previousInactiveDate),
        remarks: toOptional(transferData.remarks),
      };
      if (editingTransferId) {
        const res = await updateEmployeeInternalTransfer(employee.id, editingTransferId, payload);
        toast.success(res.message);
      } else {
        const res = await addEmployeeInternalTransfer(employee.id, payload);
        toast.success(res.message);
      }
      setTransferOpen(false);
      await onSaved();
    } catch (err) {
      toast.error(
        (err as Error)?.message || "Failed to save internal transfer record",
      );
    } finally {
      setTransferSubmitting(false);
    }
  };

  const lookupHint = lookupsLoading ? (
    <p className="flex items-center gap-2 text-xs text-slate-500">
      <Loader2 className="h-3 w-3 animate-spin" />
      Loading subdivisions and designations...
    </p>
  ) : null;

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
          onClick={() => openRejoin()}
        >
          <UserCheck className="h-4 w-4" />
          Rejoin
        </Button>
        <Button
          size="sm"
          className="gap-1.5 bg-violet-600 text-white hover:bg-violet-700"
          onClick={() => openTransfer()}
        >
          <ArrowLeftRight className="h-4 w-4" />
          Internal Transfer
        </Button>
      </div>

      {/* Rejoin dialog */}
      <Dialog
        open={rejoinOpen}
        onOpenChange={(open) => !rejoinSubmitting && setRejoinOpen(open)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingRejoinId ? "Edit rejoin record" : "Add rejoin record"}
            </DialogTitle>
            <DialogDescription>
              Record this employee&apos;s previous stint before they rejoined.
            </DialogDescription>
          </DialogHeader>
          {lookupHint}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Previous employee no" required error={rejoinErrors.employeeNo}>
              <Input
                value={rejoinData.employeeNo}
                onChange={(e) =>
                  setRejoinData((d) => ({ ...d, employeeNo: e.target.value }))
                }
                placeholder="e.g. 123-200001"
              />
            </FormField>
            <FormField label="Rejoin date" required error={rejoinErrors.rejoinDate}>
              <Input
                type="date"
                value={rejoinData.rejoinDate}
                onChange={(e) =>
                  setRejoinData((d) => ({ ...d, rejoinDate: e.target.value }))
                }
              />
            </FormField>
            <FormField label="Previous inactive date">
              <Input
                type="date"
                value={rejoinData.previousInactiveDate}
                onChange={(e) =>
                  setRejoinData((d) => ({
                    ...d,
                    previousInactiveDate: e.target.value,
                  }))
                }
              />
            </FormField>
            <FormField label="Previous designation">
              <SearchableSelect
                options={designationOptions}
                value={rejoinData.previousDesignationId}
                onValueChange={(v) =>
                  setRejoinData((d) => ({ ...d, previousDesignationId: v }))
                }
                placeholder="Select designation"
                width="var(--radix-popover-trigger-width)"
              />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Previous subdivision">
                <SubdivisionPicker
                  key={`rejoin-${rejoinOpen}-${lookupsLoaded}`}
                  value={rejoinData.previousSubdivisionCode}
                  onChange={(v) =>
                    setRejoinData((d) => ({ ...d, previousSubdivisionCode: v }))
                  }
                  options={subdivisionOptions}
                />
              </FormField>
            </div>
            <div className="sm:col-span-2">
              <FormField label="Remarks">
                <Textarea
                  rows={3}
                  value={rejoinData.remarks}
                  onChange={(e) =>
                    setRejoinData((d) => ({ ...d, remarks: e.target.value }))
                  }
                />
              </FormField>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRejoinOpen(false)}
              disabled={rejoinSubmitting}
            >
              Cancel
            </Button>
            <Button onClick={handleRejoinSubmit} disabled={rejoinSubmitting}>
              {rejoinSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingRejoinId ? "Update" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Internal transfer dialog */}
      <Dialog
        open={transferOpen}
        onOpenChange={(open) => !transferSubmitting && setTransferOpen(open)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingTransferId
                ? "Edit internal transfer record"
                : "Add internal transfer record"}
            </DialogTitle>
            <DialogDescription>
              Record a transfer of this employee between subdivisions.
            </DialogDescription>
          </DialogHeader>
          {lookupHint}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Group date of join"
              required
              error={transferErrors.groupDateOfJoin}
            >
              <Input
                type="date"
                value={transferData.groupDateOfJoin}
                onChange={(e) =>
                  setTransferData((d) => ({ ...d, groupDateOfJoin: e.target.value }))
                }
              />
            </FormField>
            <FormField
              label="Transfer date"
              required
              error={transferErrors.transferDate}
            >
              <Input
                type="date"
                value={transferData.transferDate}
                onChange={(e) =>
                  setTransferData((d) => ({ ...d, transferDate: e.target.value }))
                }
              />
            </FormField>
            <FormField label="From subdivision">
              <SubdivisionPicker
                key={`from-${transferOpen}-${lookupsLoaded}`}
                value={transferData.fromSubdivisionCode}
                onChange={(v) =>
                  setTransferData((d) => ({ ...d, fromSubdivisionCode: v }))
                }
                options={subdivisionOptions}
              />
            </FormField>
            <FormField label="To subdivision">
              <SubdivisionPicker
                key={`to-${transferOpen}-${lookupsLoaded}`}
                value={transferData.toSubdivisionCode}
                onChange={(v) =>
                  setTransferData((d) => ({ ...d, toSubdivisionCode: v }))
                }
                options={subdivisionOptions}
              />
            </FormField>
            <FormField label="From designation">
              <SearchableSelect
                options={designationOptions}
                value={transferData.fromDesignationId}
                onValueChange={(v) =>
                  setTransferData((d) => ({ ...d, fromDesignationId: v }))
                }
                placeholder="Select designation"
                width="var(--radix-popover-trigger-width)"
              />
            </FormField>
            <FormField label="To designation">
              <SearchableSelect
                options={designationOptions}
                value={transferData.toDesignationId}
                onValueChange={(v) =>
                  setTransferData((d) => ({ ...d, toDesignationId: v }))
                }
                placeholder="Select designation"
                width="var(--radix-popover-trigger-width)"
              />
            </FormField>
            <FormField label="Previous inactive date">
              <Input
                type="date"
                value={transferData.previousInactiveDate}
                onChange={(e) =>
                  setTransferData((d) => ({
                    ...d,
                    previousInactiveDate: e.target.value,
                  }))
                }
              />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Remarks">
                <Textarea
                  rows={3}
                  value={transferData.remarks}
                  onChange={(e) =>
                    setTransferData((d) => ({ ...d, remarks: e.target.value }))
                  }
                />
              </FormField>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setTransferOpen(false)}
              disabled={transferSubmitting}
            >
              Cancel
            </Button>
            <Button onClick={handleTransferSubmit} disabled={transferSubmitting}>
              {transferSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingTransferId ? "Update" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
