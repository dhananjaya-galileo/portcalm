"use client";

import { useCallback } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";

type ParamUpdates = Record<string, string | number | undefined>;

/**
 * Keeps list filter/search/pagination state in the URL query string instead
 * of component `useState`, so it survives navigating to a detail page and
 * back. Writes go through `router.replace` (no extra history entries), so a
 * detail page's Back button (see `useBackNavigation`) lands on this exact
 * filtered/paginated URL instead of a reset list.
 *
 * Usage:
 *   const { get, getNumber, setParams, clearParams } = useUrlFilters();
 *   const status = get("status"); // "all" when absent
 *   const page = getNumber("page", 1);
 *   <Select onValueChange={(v) => setParams({ status: v })} />
 */
export function useUrlFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const get = useCallback(
    (key: string, fallback = "all") => searchParams.get(key) ?? fallback,
    [searchParams],
  );

  const getNumber = useCallback(
    (key: string, fallback: number) => {
      const raw = searchParams.get(key);
      const n = raw ? Number(raw) : NaN;
      return Number.isFinite(n) && n > 0 ? n : fallback;
    },
    [searchParams],
  );

  /**
   * Merge `updates` into the URL's query string. A value of `""`, `"all"`,
   * or `undefined` removes that key (keeps URLs clean); anything else is
   * stringified and set. Resets `page` back to `"1"` unless `page` is one
   * of the keys being updated (pass `{ resetPage: false }` to opt out
   * entirely, e.g. when only changing rows-per-page and setting page
   * yourself).
   */
  const setParams = useCallback(
    (updates: ParamUpdates, opts: { resetPage?: boolean } = {}) => {
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(updates).forEach(([key, value]) => {
        if (value === undefined || value === "" || value === "all") {
          params.delete(key);
        } else {
          params.set(key, String(value));
        }
      });
      const shouldResetPage = opts.resetPage ?? !("page" in updates);
      if (shouldResetPage) params.set("page", "1");
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [searchParams, router, pathname],
  );

  /** Reset every filter, keeping only the params listed in `keep` (e.g. page size). */
  const clearParams = useCallback(
    (keep: string[] = []) => {
      const params = new URLSearchParams();
      keep.forEach((key) => {
        const value = searchParams.get(key);
        if (value) params.set(key, value);
      });
      const qs = params.toString();
      router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
    },
    [searchParams, router, pathname],
  );

  return { searchParams, get, getNumber, setParams, clearParams };
}
