"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Calculator, Loader2, Search, UserRound } from "lucide-react";
import toast from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createManualPenalty,
  previewManualPenalty,
  searchPenaltyPeople,
  type ManualPenaltyInput,
  type ManualPenaltyPreview,
  type PenaltyEmployeeOption,
  type PenaltyPersonOption,
  type VisaPenaltyType,
} from "@/api/visa-head";
import {
  PENALTY_CURRENCY,
  PENALTY_TYPE_LABELS,
  WAIVER_REASON_LABELS,
  formatPenaltyDate as formatDate,
} from "./rvPenaltyFormat";

/** Today as YYYY-MM-DD in local time, for a date input's max. */
const todayDateInput = () => new Date().toLocaleDateString("en-CA");

const relationLabel = (relation: string | null) =>
  relation === "SELF"
    ? "Self"
    : relation
      ? relation.charAt(0) + relation.slice(1).toLowerCase()
      : "Dependant";

type Selected = { employee: PenaltyEmployeeOption; person: PenaltyPersonOption };

const PENALTY_TYPES: VisaPenaltyType[] = ["RV", "RRV", "BALANCE_PERIOD"];

type PenaltyStatus = NonNullable<ManualPenaltyInput["status"]>;
const PENALTY_STATUSES: { value: PenaltyStatus; label: string }[] = [
  { value: "ACTIVE", label: "Active" },
  { value: "WAIVED", label: "Waived" },
  { value: "CHARGED", label: "Charged" },
];
/** Why a penalty type can't be added for this person (null when it can). */
const typeUnavailable = (person: PenaltyPersonOption, type: VisaPenaltyType) => {
  if (type === "BALANCE_PERIOD") {
    if (person.balancePeriodStatus === "NOT_REQUIRED") return "not marked for balance period";
    if (person.balancePeriodDieSubmissionDate) return "already recorded";
    return null;
  }
  return person.passportDieSubmissionDate ? "already recorded" : null;
};

/**
 * Super Admin adds a penalty by hand: pick the person, enter the DIE
 * submission date (and a missing arrival / RV expiry date), check what the
 * system calculates, then add it.
 */
export default function RvPenaltyAddDialog({
  open,
  onOpenChange,
  onAdded,
  basePath,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded: () => void;
  basePath: string;
}) {
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<{ query: string; items: PenaltyEmployeeOption[] } | null>(null);
  const [selected, setSelected] = useState<Selected | null>(null);
  const [penaltyType, setPenaltyType] = useState<VisaPenaltyType>("RV");
  const [dieDate, setDieDate] = useState("");
  const [arrivalDate, setArrivalDate] = useState("");
  const [rvExpiryDate, setRvExpiryDate] = useState("");
  // Optional billing state — left alone, the penalty is saved ACTIVE and unbilled
  const [status, setStatus] = useState<PenaltyStatus>("ACTIVE");
  const [isBilled, setIsBilled] = useState(false);
  const [billedAt, setBilledAt] = useState("");
  const [remarks, setRemarks] = useState("");
  const [preview, setPreview] = useState<ManualPenaltyPreview | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [saving, setSaving] = useState(false);

  const query = search.trim();
  useEffect(() => {
    if (query.length < 2) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const res = await searchPenaltyPeople(query);
        if (!cancelled) setResults({ query, items: Array.isArray(res?.data) ? res.data : [] });
      } catch {
        if (!cancelled) setResults({ query, items: [] });
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query]);

  const searching = query.length >= 2 && results?.query !== query;
  const visibleResults = query.length >= 2 && results?.query === query ? results.items : [];

  const reset = () => {
    setSearch("");
    setResults(null);
    setSelected(null);
    setPenaltyType("RV");
    setDieDate("");
    setArrivalDate("");
    setRvExpiryDate("");
    setStatus("ACTIVE");
    setIsBilled(false);
    setBilledAt("");
    setRemarks("");
    setPreview(null);
  };

  const close = (next: boolean) => {
    if (saving) return;
    if (!next) reset();
    onOpenChange(next);
  };

  // Any change to the inputs makes the last calculation stale
  const changeInput = (fn: () => void) => {
    fn();
    setPreview(null);
  };

  const choose = (employee: PenaltyEmployeeOption, person: PenaltyPersonOption) => {
    setSelected({ employee, person });
    // Start on the detected RV/RRV type, or the first type that can still be added
    setPenaltyType(
      !typeUnavailable(person, person.detectedPenaltyType)
        ? person.detectedPenaltyType
        : (PENALTY_TYPES.find((type) => !typeUnavailable(person, type)) ?? person.detectedPenaltyType),
    );
    setDieDate("");
    setArrivalDate("");
    setRvExpiryDate("");
    setPreview(null);
  };

  const recordArrival = selected?.person.arrivalDate ?? null;
  const isBalancePeriod = penaltyType === "BALANCE_PERIOD";
  const recordRvExpiry =
    (isBalancePeriod ? selected?.person.balancePeriodRvExpiryDate : selected?.person.rvExpiryDate) ?? null;

  const buildInput = (): ManualPenaltyInput | null => {
    if (!selected || !dieDate) return null;
    return {
      visaImmigrationId: selected.person.visaImmigrationId,
      penaltyType,
      passportDieSubmissionDate: dieDate,
      ...(penaltyType === "RV" && !recordArrival && arrivalDate && { arrivalDate }),
      ...(penaltyType !== "RV" && !recordRvExpiry && rvExpiryDate && { rvExpiryDate }),
      ...(status !== "ACTIVE" && { status }),
      ...(isBilled && { isBilled }),
      ...(billedAt && { billedAt }),
      ...(status === "WAIVED" && remarks.trim() && { remarks: remarks.trim() }),
    };
  };

  // Charged is always billed and needs the billed date; Waived needs a reason
  const billingStateError =
    status === "CHARGED" && !billedAt
      ? "Enter the billed at date for a charged penalty"
      : status === "WAIVED" && !remarks.trim()
        ? "Enter a reason to waive the penalty"
        : null;

  // Billing fields only apply to a charged penalty — cleared when switching away
  const changeStatus = (next: PenaltyStatus) => {
    setStatus(next);
    setIsBilled(next === "CHARGED");
    if (next !== "CHARGED") setBilledAt("");
  };

  const handleCalculate = async () => {
    const input = buildInput();
    if (!input) {
      toast.error("Enter the DIE submission date");
      return;
    }
    setCalculating(true);
    try {
      const res = await previewManualPenalty(input);
      setPreview(res.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not calculate the penalty");
    } finally {
      setCalculating(false);
    }
  };

  const handleAdd = async () => {
    const input = buildInput();
    if (!input || !preview || preview.blockedReason) return;
    if (billingStateError) {
      toast.error(billingStateError);
      return;
    }
    setSaving(true);
    try {
      const res = await createManualPenalty(input);
      toast.success(
        `Penalty added: ${PENALTY_CURRENCY} ${res.data.penaltyAmount} (${res.data.overdueDays} days overdue)`,
      );
      reset();
      onOpenChange(false);
      onAdded();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add the penalty");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-xl bg-white max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add Penalty</DialogTitle>
          <DialogDescription>
            Pick the employee or dependant and enter the DIE submission date. The system works out the
            penalty with the same rules as the RV request batch.
          </DialogDescription>
        </DialogHeader>

        {!selected ? (
          <div className="space-y-3 py-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                autoFocus
                placeholder="Search name, EPF, NIC/passport or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            {query.length < 2 ? (
              <p className="text-sm text-slate-500">Type at least 2 characters.</p>
            ) : searching ? (
              <div className="flex justify-center py-6">
                <Loader2 className="h-6 w-6 animate-spin text-rose-500" />
              </div>
            ) : visibleResults.length === 0 ? (
              <p className="text-sm text-slate-500">No employees found.</p>
            ) : (
              <div className="max-h-80 space-y-2 overflow-y-auto">
                {visibleResults.map((e) => (
                  <div key={e.id} className="rounded-lg border border-slate-200">
                    <div className="border-b border-slate-100 bg-slate-50 px-3 py-2">
                      <p className="text-sm font-medium text-gray-900">
                        {e.fullName}
                        {!e.isActive && (
                          <span className="ml-2 text-xs font-normal text-red-600">Inactive – no penalty can be added</span>
                        )}
                      </p>
                      <p className="text-xs text-gray-500">
                        {e.employeeNo ? `EPF ${e.employeeNo} · ` : ""}
                        {e.divisionCode}
                        {e.subdivisionCode ? ` / ${e.subdivisionCode}` : ""}
                      </p>
                    </div>
                    {e.people.map((p) => {
                      const hasDie = !!p.passportDieSubmissionDate;
                      // A balance period penalty can still be added after the RV/RRV one
                      const nothingLeft =
                        !e.isActive || PENALTY_TYPES.every((type) => typeUnavailable(p, type) !== null);
                      return (
                        <button
                          key={p.visaImmigrationId}
                          type="button"
                          disabled={nothingLeft}
                          onClick={() => choose(e, p)}
                          className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-rose-50/60 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent"
                        >
                          <span className="flex items-center gap-2 text-sm text-gray-800">
                            <UserRound className="h-4 w-4 text-slate-400" />
                            {p.name}
                            <span className="text-xs text-gray-500">({relationLabel(p.relationWithCandidate)})</span>
                          </span>
                          <span className="flex flex-wrap items-center justify-end gap-1.5">
                            {hasDie ? (
                              <span className="text-xs text-gray-500">
                                DIE recorded {formatDate(p.passportDieSubmissionDate)}
                              </span>
                            ) : (
                              <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                                {p.detectedPenaltyType}
                              </Badge>
                            )}
                            {p.balancePeriodDieSubmissionDate ? (
                              <span className="text-xs text-gray-500">
                                Balance DIE {formatDate(p.balancePeriodDieSubmissionDate)}
                              </span>
                            ) : (
                              p.balancePeriodStatus === "REQUIRED" && (
                                <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                                  Balance pending
                                </Badge>
                              )
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
              <div>
                <p className="text-sm font-medium text-gray-900">
                  {selected.person.name}{" "}
                  <span className="text-xs font-normal text-gray-500">
                    ({relationLabel(selected.person.relationWithCandidate)})
                  </span>
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {selected.employee.fullName}
                  {selected.employee.employeeNo ? ` · EPF ${selected.employee.employeeNo}` : ""}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setSelected(null)} disabled={saving}>
                Change
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Penalty type</Label>
                <Select
                  value={penaltyType}
                  onValueChange={(v) => changeInput(() => setPenaltyType(v as VisaPenaltyType))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PENALTY_TYPES.map((type) => {
                      const reason = typeUnavailable(selected.person, type);
                      return (
                        <SelectItem key={type} value={type} disabled={!!reason}>
                          {PENALTY_TYPE_LABELS[type]}
                          {reason && <span className="ml-1 text-xs text-gray-400">({reason})</span>}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="manual-die-date">
                  DIE submission date <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="manual-die-date"
                  type="date"
                  max={todayDateInput()}
                  value={dieDate}
                  onChange={(e) => changeInput(() => setDieDate(e.target.value))}
                />
              </div>

              {penaltyType === "RV" ? (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="manual-arrival">Arrival date in Sri Lanka</Label>
                  {recordArrival ? (
                    <p className="text-sm text-gray-800">
                      {formatDate(recordArrival)}{" "}
                      <span className="text-xs text-gray-500">(from the employee record)</span>
                    </p>
                  ) : (
                    <>
                      <Input
                        id="manual-arrival"
                        type="date"
                        max={todayDateInput()}
                        value={arrivalDate}
                        onChange={(e) => changeInput(() => setArrivalDate(e.target.value))}
                      />
                      <p className="text-xs text-gray-500">
                        Not on the record. Used only for this penalty. The deadline is arrival + 30 days.
                      </p>
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="manual-rv-expiry">
                    {isBalancePeriod ? "Expiry of the 6-month RV" : "Expiry of the RV being renewed"}
                  </Label>
                  {recordRvExpiry ? (
                    <p className="text-sm text-gray-800">
                      {formatDate(recordRvExpiry)}{" "}
                      <span className="text-xs text-gray-500">
                        ({isBalancePeriod ? "current RV, balance period pending" : "from the employee record"})
                      </span>
                    </p>
                  ) : (
                    <>
                      <Input
                        id="manual-rv-expiry"
                        type="date"
                        value={rvExpiryDate}
                        onChange={(e) => changeInput(() => setRvExpiryDate(e.target.value))}
                      />
                      <p className="text-xs text-gray-500">
                        {isBalancePeriod
                          ? "Taken from the record only while the balance period is pending. Used only for this penalty. The deadline is this date."
                          : "Not on the record. Used only for this penalty. The deadline is this date."}
                      </p>
                    </>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Penalty status</Label>
                <Select value={status} onValueChange={(v) => changeStatus(v as PenaltyStatus)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PENALTY_STATUSES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {status === "CHARGED" && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="manual-billed-at">
                      Billed at <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id="manual-billed-at"
                      type="date"
                      value={billedAt}
                      onChange={(e) => setBilledAt(e.target.value)}
                    />
                  </div>

                  <div className="flex items-center gap-2 sm:col-span-2">
                    <Checkbox id="manual-is-billed" checked={isBilled} disabled />
                    <Label htmlFor="manual-is-billed" className="font-normal">
                      Is billed <span className="text-xs text-gray-500">(always billed when charged)</span>
                    </Label>
                  </div>
                </>
              )}

              {status === "WAIVED" && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="manual-waive-reason">
                    Reason for waiving <span className="text-red-500">*</span>
                  </Label>
                  <Textarea
                    id="manual-waive-reason"
                    rows={2}
                    maxLength={1000}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                  />
                </div>
              )}
            </div>

            {preview && (
              <div className="rounded-lg border border-slate-200 px-3 py-3 text-sm">
                {preview.blockedReason ? (
                  <div className="flex items-start gap-2 text-amber-800">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="space-y-1">
                      <p>{preview.blockedReason}</p>
                      {preview.existingPenaltyId && (
                        <Link
                          href={`${basePath}/rv-penalty/view/${preview.existingPenaltyId}`}
                          className="text-xs font-medium text-rose-700 underline"
                        >
                          View existing penalty
                        </Link>
                      )}
                    </div>
                  </div>
                ) : (
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                    <dt className="text-gray-500">Deadline</dt>
                    <dd className="text-gray-900">{formatDate(preview.deadline)}</dd>
                    <dt className="text-gray-500">Overdue</dt>
                    <dd className="text-gray-900">{preview.overdueDays} days</dd>
                    <dt className="text-gray-500">Amount</dt>
                    <dd className="font-semibold text-gray-900">
                      {PENALTY_CURRENCY} {preview.penaltyAmount}
                    </dd>
                    <dt className="text-gray-500">
                      {preview.penaltyType === "BALANCE_PERIOD" ? "Passport submitted (balance)" : "Passport acknowledged"}
                    </dt>
                    <dd className="text-gray-900">{formatDate(preview.passportAcknowledgementDate)}</dd>
                    <dt className="text-gray-500">Suggested waiver</dt>
                    <dd className="text-gray-900">
                      {preview.suggestedWaiverReason ? WAIVER_REASON_LABELS[preview.suggestedWaiverReason] : "—"}
                    </dd>
                  </dl>
                )}
              </div>
            )}

            <p className="text-xs text-gray-500">
              {isBalancePeriod
                ? "Adding the penalty also records the balance period DIE submission date for this person, so it can no longer be entered from the Balance Period page."
                : "Adding the penalty also records the DIE submission date for this person, so it can no longer be entered from the RV request batch."}
            </p>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => close(false)} disabled={saving}>
            Cancel
          </Button>
          {selected && (
            <>
              <Button variant="outline" onClick={handleCalculate} disabled={!dieDate || calculating || saving} className="gap-2">
                {calculating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Calculator className="h-4 w-4" />}
                Calculate
              </Button>
              <Button
                onClick={handleAdd}
                disabled={!preview || !!preview.blockedReason || !!billingStateError || saving}
                className="gap-2 bg-rose-600 hover:bg-rose-700 text-white"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Add Penalty
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
