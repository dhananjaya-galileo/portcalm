"use client";

import { useCallback, useMemo, useState } from "react";
import { useUrlFilters } from "@/hooks/useUrlFilters";

/**
 * "Apply Filters" pattern: `draft` holds in-progress edits, `applied` is only
 * committed (and fetched against) once `applyFilters()` is called. `applied`
 * lives in the URL query string (not component state) so it survives
 * navigating to a detail page and back; `draft` is re-seeded from it on
 * mount so the form reflects whatever was actually applied.
 */
export function useHrAppliedFilters<T extends Record<string, unknown>>(
  initial: T,
  /** URL params that survive "clear filters" (none by default). */
  keepOnClear: string[] = [],
) {
  const { searchParams, setParams, clearParams } = useUrlFilters();

  const applied = useMemo(() => {
    const result = { ...initial } as T;
    for (const key of Object.keys(initial)) {
      const raw = searchParams.get(key);
      if (raw === null) continue;
      const initialValue = initial[key];
      (result as Record<string, unknown>)[key] =
        typeof initialValue === "number" ? Number(raw) : raw;
    }
    return result;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, initial]);

  const [draft, setDraft] = useState<T>(applied);
  const [appliedSnapshot, setAppliedSnapshot] = useState(applied);
  if (applied !== appliedSnapshot && JSON.stringify(applied) !== JSON.stringify(appliedSnapshot)) {
    // URL changed from outside this hook (browser back/forward, a cleared
    // filter elsewhere) — resync the draft to match what's actually applied.
    setAppliedSnapshot(applied);
    setDraft(applied);
  }

  const patchDraft = useCallback((patch: Partial<T>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  }, []);

  const applyFilters = useCallback(() => {
    const updates: Record<string, string> = {};
    for (const key of Object.keys(initial)) {
      const value = draft[key];
      updates[key] = value === undefined || value === null ? "" : String(value);
    }
    setParams(updates);
  }, [draft, initial, setParams]);

  const clearFilters = useCallback(() => {
    setDraft(initial);
    clearParams(keepOnClear);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial, clearParams]);

  const hasPendingChanges = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(applied),
    [draft, applied],
  );

  return {
    draft,
    setDraft,
    patchDraft,
    applied,
    applyFilters,
    clearFilters,
    applyVersion: searchParams.toString(),
    hasPendingChanges,
  };
}

export function countActiveFlags(flags: boolean[]) {
  return flags.filter(Boolean).length;
}
