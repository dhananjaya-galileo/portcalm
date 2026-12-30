"use client";

import { useEffect, useMemo, useState } from "react";
import {
  getClientServiceNationalities,
  getClientServiceScope,
  type ClientServiceAssignedScope,
} from "@/api/client-service";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/** Loads the caller's assigned divisions / sub-divisions for filter dropdowns. */
export function useAssignedScope() {
  const [scope, setScope] = useState<ClientServiceAssignedScope[]>([]);
  useEffect(() => {
    let cancelled = false;
    getClientServiceScope()
      .then((data) => !cancelled && setScope(data))
      .catch(() => {
        // Filters are optional; the list itself is scoped server-side.
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return scope;
}

// Shared across pages so moving between reports doesn't refetch the list.
let nationalitiesRequest: Promise<string[]> | null = null;

/** Nationalities of candidates / employees in the caller's scope, for the nationality filter. */
export function useNationalityOptions() {
  const [options, setOptions] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    nationalitiesRequest ??= getClientServiceNationalities().catch(() => {
      // Retry on the next mount rather than caching the failure.
      nationalitiesRequest = null;
      return [];
    });
    nationalitiesRequest.then((data) => !cancelled && setOptions(data));
    return () => {
      cancelled = true;
    };
  }, []);
  return options;
}

export function NationalityFilter({
  value,
  onChange,
  className = "w-full sm:w-48",
}: {
  value: string;
  onChange: (nationality: string) => void;
  className?: string;
}) {
  const options = useNationalityOptions();
  // Keep a remembered selection visible even if it's no longer in the list.
  const items = value !== "all" && !options.includes(value) ? [value, ...options] : options;

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={className}>
        <SelectValue placeholder="Nationality" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All nationalities</SelectItem>
        {items.map((n) => (
          <SelectItem key={n} value={n}>
            {n}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

interface ScopeFiltersProps {
  scope: ClientServiceAssignedScope[];
  divisionCode: string;
  subDivisionCode: string;
  onDivisionChange: (code: string) => void;
  onSubDivisionChange: (code: string) => void;
  /** Shows the nationality filter when set. */
  nationality?: string;
  onNationalityChange?: (nationality: string) => void;
}

export function ScopeFilters({
  scope,
  divisionCode,
  subDivisionCode,
  onDivisionChange,
  onSubDivisionChange,
  nationality,
  onNationalityChange,
}: ScopeFiltersProps) {
  const divisions = useMemo(() => {
    const map = new Map<string, string>();
    scope.forEach((s) => map.set(s.divisionCode, s.divisionName));
    return [...map.entries()];
  }, [scope]);

  const subDivisions = useMemo(
    () =>
      scope.filter(
        (s) => divisionCode === "all" || s.divisionCode === divisionCode,
      ),
    [scope, divisionCode],
  );

  const nationalityFilter = onNationalityChange && (
    <NationalityFilter value={nationality ?? "all"} onChange={onNationalityChange} />
  );

  if (scope.length === 0) return nationalityFilter || null;

  return (
    <>
      <Select
        value={divisionCode}
        onValueChange={(v) => {
          onDivisionChange(v);
          onSubDivisionChange("all");
        }}
      >
        <SelectTrigger className="w-full sm:w-52">
          <SelectValue placeholder="Division" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All divisions</SelectItem>
          {divisions.map(([code, name]) => (
            <SelectItem key={code} value={code}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={subDivisionCode} onValueChange={onSubDivisionChange}>
        <SelectTrigger className="w-full sm:w-52">
          <SelectValue placeholder="Sub-division" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All sub-divisions</SelectItem>
          {subDivisions.map((s) => (
            <SelectItem key={s.subDivisionId} value={s.subDivisionCode}>
              {s.subDivisionName}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {nationalityFilter}
    </>
  );
}
