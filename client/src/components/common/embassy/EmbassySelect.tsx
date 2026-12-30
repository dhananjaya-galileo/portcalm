"use client";

import { useEffect, useState } from "react";
import { getActiveEmbassies, type Embassy } from "@/api/embassies";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Label } from "@/components/ui/label";
import { useAuthStore } from "@/store/auth/auth.store";

/** Roles that may pick an embassy on an Entry Visa application (PP-1373). */
const EMBASSY_SELECT_ROLES = [
  "SUPER_ADMIN",
  "VISA_TEAM",
  "VISA_TEAM_HEAD",
  "DIVISION_ER",
  "DIVISION_HEAD",
];

interface EmbassySelectProps {
  /** The Departure Country chosen above; the list follows it. */
  country: string | undefined;
  value: string | null | undefined;
  onChange: (embassyId: string | null) => void;
  disabled?: boolean;
  label?: string;
}

/**
 * Embassy dropdown for the Entry Visa application. It appears once a country is chosen,
 * lists only that country's active embassies, and refreshes when the country changes. A
 * saved choice that no longer belongs to the country is cleared.
 */
export default function EmbassySelect({
  country,
  value,
  onChange,
  disabled,
  label = "Embassy",
}: EmbassySelectProps) {
  const role = useAuthStore((s) => s.auth?.user?.role as string | undefined);
  const allowed = !!role && EMBASSY_SELECT_ROLES.includes(role);
  // The last fetch result and the country it was for; state is only set after the fetch resolves.
  const [result, setResult] = useState<{ country: string; list: Embassy[]; error: string | null }>({
    country: "",
    list: [],
    error: null,
  });

  useEffect(() => {
    if (!allowed || !country) return;
    let cancelled = false;
    getActiveEmbassies(country)
      .then((list) => {
        if (cancelled) return;
        setResult({ country, list, error: null });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setResult({
          country,
          list: [],
          error: e instanceof Error ? e.message : "Could not load embassies",
        });
      });
    return () => {
      cancelled = true;
    };
    // The list is reloaded only when the country changes.
  }, [country, allowed]);

  if (!allowed || !country) return null;

  const loading = result.country !== country;
  const loaded = loading ? [] : result.list;
  // A saved choice that is not in the active list (deactivated embassy) stays visible instead of
  // looking empty; changing the country clears it (see the country field).
  const embassies =
    value && !loading && !loaded.some((e) => e.id === value)
      ? [...loaded, { id: value, name: "Saved embassy (no longer active)" } as Embassy]
      : loaded;
  const error = loading ? null : result.error;

  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-medium text-gray-700">{label}</Label>
      <SearchableSelect
        options={embassies.map((e) => ({ value: e.id, label: e.name }))}
        value={value ?? ""}
        onValueChange={(v) => onChange(v || null)}
        placeholder={
          loading
            ? "Loading embassies..."
            : embassies.length === 0
              ? `No embassies set up for ${country}`
              : "Select embassy"
        }
        disabled={disabled || loading || embassies.length === 0}
        width="100%"
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
      {!loading && !error && embassies.length === 0 && (
        <p className="text-xs text-gray-500">
          Ask the Visa Team to add an embassy for this country. The letter then uses the default address.
        </p>
      )}
    </div>
  );
}
