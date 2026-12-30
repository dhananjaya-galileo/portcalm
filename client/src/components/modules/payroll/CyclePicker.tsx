"use client";

import { useEffect, useState } from "react";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  listPayrollCycles,
  getPayrollSubdivisions,
  SubdivisionOption,
  PayrollCycle,
  PayrollStatus,
} from "@/api/payroll";

const MONTHS = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December",
];

interface CyclePickerProps {
  value: string;
  onChange: (cycleId: string, cycle: PayrollCycle | undefined) => void;
  // Only show cycles with these statuses (client-side filter). Empty = show all.
  statuses?: PayrollStatus[];
  // For division-role users: skip Division/SubDivision selects and load cycles for this code directly.
  subdivisionCodeOverride?: string;
  // Show Division/SubDivision as readonly auto-filled selects locked to this subdivision code.
  lockSubdivisionCode?: string;
  // Called whenever the active subdivisionCode changes (useful for sibling data loads).
  onSubdivisionChange?: (subdivisionCode: string) => void;
  cycleLabel?: string;
  cyclePlaceholder?: string;
  disabled?: boolean;
}

export function CyclePicker({
  value,
  onChange,
  statuses,
  subdivisionCodeOverride,
  lockSubdivisionCode,
  onSubdivisionChange,
  cycleLabel = "Payroll Cycle",
  cyclePlaceholder,
  disabled,
}: CyclePickerProps) {
  const [subdivisions, setSubdivisions] = useState<SubdivisionOption[]>([]);
  const [selectedDivisionId, setSelectedDivisionId] = useState("");
  const [selectedSubdivisionCode, setSelectedSubdivisionCode] = useState("");
  const [cycles, setCycles] = useState<PayrollCycle[]>([]);
  const [cyclesLoading, setCyclesLoading] = useState(false);

  // Load subdivisions (with division info) once.
  useEffect(() => {
    if (subdivisionCodeOverride) return; // not needed
    getPayrollSubdivisions()
      .then((res) => setSubdivisions(res?.data || []))
      .catch(() => {});
  }, [subdivisionCodeOverride]);

  // When a subdivisionCodeOverride is provided, load cycles immediately.
  useEffect(() => {
    if (!subdivisionCodeOverride) return;
    setCyclesLoading(true);
    listPayrollCycles({ limit: 100, subdivisionCode: subdivisionCodeOverride })
      .then((res) => setCycles(res?.data?.items || []))
      .catch(() => {})
      .finally(() => setCyclesLoading(false));
    onSubdivisionChange?.(subdivisionCodeOverride);
  }, [subdivisionCodeOverride]); // eslint-disable-line react-hooks/exhaustive-deps

  // When lockSubdivisionCode is set and subdivisions have loaded, auto-select and lock.
  useEffect(() => {
    if (!lockSubdivisionCode || subdivisions.length === 0) return;
    const sub = subdivisions.find((s) => s.lobCode === lockSubdivisionCode);
    if (!sub) return;
    setSelectedDivisionId(sub.divisionId);
    setSelectedSubdivisionCode(lockSubdivisionCode);
    setCyclesLoading(true);
    listPayrollCycles({ limit: 100, subdivisionCode: lockSubdivisionCode })
      .then((res) => setCycles(res?.data?.items || []))
      .catch(() => {})
      .finally(() => setCyclesLoading(false));
    onSubdivisionChange?.(lockSubdivisionCode);
  }, [lockSubdivisionCode, subdivisions]); // eslint-disable-line react-hooks/exhaustive-deps

  // Derive unique divisions from loaded subdivisions.
  const divisions = Array.from(
    new Map(
      subdivisions
        .filter((s) => s.division)
        .map((s) => [
          s.divisionId,
          { id: s.divisionId, companyName: s.division!.companyName },
        ])
    ).values()
  );

  const filteredSubdivisions = selectedDivisionId
    ? subdivisions.filter((s) => s.divisionId === selectedDivisionId)
    : [];

  const handleDivisionChange = (divId: string) => {
    setSelectedDivisionId(divId);
    setSelectedSubdivisionCode("");
    setCycles([]);
    onChange("", undefined);
  };

  const handleSubdivisionChange = (lobCode: string) => {
    setSelectedSubdivisionCode(lobCode);
    onChange("", undefined);
    onSubdivisionChange?.(lobCode);
    setCyclesLoading(true);
    listPayrollCycles({ limit: 100, subdivisionCode: lobCode })
      .then((res) => setCycles(res?.data?.items || []))
      .catch(() => {})
      .finally(() => setCyclesLoading(false));
  };

  const handleCycleChange = (cycleId: string) => {
    const allCycles = cycles;
    const cycle = allCycles.find((c) => c.id === cycleId);
    onChange(cycleId, cycle);
  };

  // Apply optional status filter.
  const visibleCycles =
    statuses && statuses.length > 0
      ? cycles.filter((c) => statuses.includes(c.status))
      : cycles;

  const cyclePickerDisabled =
    disabled ||
    (!subdivisionCodeOverride && !selectedSubdivisionCode) ||
    cyclesLoading;

  const resolvedPlaceholder =
    cyclePlaceholder ??
    (!subdivisionCodeOverride && !selectedSubdivisionCode
      ? "Select sub division first"
      : cyclesLoading
      ? "Loading…"
      : visibleCycles.length === 0
      ? "No cycles found"
      : "Select cycle");

  return (
    <>
      {/* Division + SubDivision selects — hidden when subdivisionCodeOverride is set */}
      {!subdivisionCodeOverride && (
        <>
          <div className="flex-1 min-w-[190px] max-w-xs">
            <label className="text-sm font-medium text-slate-700 mb-1 block">Division</label>
            <SearchableSelect
              options={divisions.map((d) => ({ value: d.id, label: d.companyName }))}
              value={selectedDivisionId}
              onValueChange={handleDivisionChange}
              placeholder="Select division"
              disabled={disabled || !!lockSubdivisionCode}
            />
          </div>

          <div className="flex-1 min-w-[170px] max-w-xs">
            <label className="text-sm font-medium text-slate-700 mb-1 block">Sub Division</label>
            <SearchableSelect
              options={filteredSubdivisions.map((s) => ({ value: s.lobCode, label: s.lobName }))}
              value={selectedSubdivisionCode}
              onValueChange={handleSubdivisionChange}
              placeholder={selectedDivisionId ? "Select sub division" : "Select division first"}
              disabled={disabled || !!lockSubdivisionCode || !selectedDivisionId}
            />
          </div>
        </>
      )}

      {/* Payroll Cycle select */}
      <div className="flex-1 min-w-[220px] max-w-sm">
        <label className="text-sm font-medium text-slate-700 mb-1 block">{cycleLabel}</label>
        <SearchableSelect
          options={visibleCycles.map((c) => ({ value: c.id, label: `${MONTHS[c.month - 1]} ${c.year} (${c.status})` }))}
          value={value}
          onValueChange={handleCycleChange}
          placeholder={resolvedPlaceholder}
          disabled={cyclePickerDisabled}
          width="280px"
        />
      </div>
    </>
  );
}
