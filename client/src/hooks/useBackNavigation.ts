"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";

/**
 * Returns a `goBack()` function for a detail/edit page's "Back" control.
 *
 * Prefers browser/router history (`router.back()`) so a list page reached
 * via URL-backed filters (see `useUrlFilters`) is restored exactly as the
 * user left it, instead of remounting with default filters. Falls back to
 * pushing `fallbackPath` when there's no in-app history to return to (a
 * deep link, a bookmark, or a link opened in a new tab).
 *
 * Usage:
 *   const goBack = useBackNavigation("/super-admin/employees");
 *   <Button onClick={goBack}>Back</Button>
 *   // or, keeping a real <Link> for right-click / open-in-new-tab:
 *   <Link href={backPath} onClick={(e) => { if (canGoBack()) { e.preventDefault(); goBack(); } }}>
 */
export function useBackNavigation(fallbackPath: string) {
  const router = useRouter();
  return useCallback(() => {
    if (canGoBack()) router.back();
    else router.push(fallbackPath);
  }, [router, fallbackPath]);
}

/** True when this tab has in-app history to go back to. */
export function canGoBack() {
  return typeof window !== "undefined" && window.history.length > 1;
}
