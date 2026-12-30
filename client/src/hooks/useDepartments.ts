"use client";

import { useEffect, useState, useCallback } from "react";
import { getDepartments } from "@/api/onboarding-division";

/** Department option from API (includes designations for onboarding forms) */
export interface DepartmentOption {
  id: string;
  name: string;
  designations?: {
    id: string;
    title: string;
    level: string;
    departmentId: string;
  }[];
}

// Module-level cache: shared across all hook instances, persists for the browser session.
let cachedDepartments: DepartmentOption[] | null = null;
let inflightPromise: Promise<DepartmentOption[]> | null = null;

async function fetchOnce(): Promise<DepartmentOption[]> {
  if (cachedDepartments) return cachedDepartments;
  if (inflightPromise) return inflightPromise;

  inflightPromise = getDepartments().then((res) => {
    const data = res?.data ?? res;
    const list = Array.isArray(data) ? data : (data?.departments ?? []);
    cachedDepartments = list
      .map(
        (d: { id?: string; name?: string; designations?: unknown[] }) => ({
          id: d.id ?? "",
          name: d.name ?? "",
          designations: d.designations ?? [],
        })
      )
      .filter(
        (d: DepartmentOption) =>
          d.name.trim().toLowerCase() !== "not available"
      );
    inflightPromise = null;
    return cachedDepartments!;
  });

  return inflightPromise;
}

export function useDepartments() {
  const [departments, setDepartments] = useState<DepartmentOption[]>(
    cachedDepartments ?? []
  );
  const [loading, setLoading] = useState(!cachedDepartments);
  const [error, setError] = useState<Error | null>(null);

  const fetchDepartments = useCallback(async (bustCache = false) => {
    if (bustCache) cachedDepartments = null;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchOnce();
      setDepartments(list);
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Failed to load departments"));
      setDepartments([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (cachedDepartments) return; // already have data, skip the fetch
    fetchDepartments();
  }, [fetchDepartments]);

  return { departments, loading, error, refetch: () => fetchDepartments(true) };
}
