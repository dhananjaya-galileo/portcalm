"use client";

import { useMemo } from "react";
import { format } from "date-fns";

import { useUrlFilters } from "@/hooks/useUrlFilters";

/** URL params of the card filter — kept when a list's own filters are cleared. */
export const STATS_CARD_URL_PARAMS = [
  "statsCard",
  "statsDate",
  "statsDivisionCode",
  "statsSubdivisionCode",
];

/**
 * Set when a dashboard stat card is clicked with a date selected: the list shows
 * only that card's records for the date. `statsCardParams` then replaces the
 * page's own base filter, since a card on a past date can include records that
 * have since moved on (e.g. no longer pending).
 *
 * @param labels card key → title, for the cards that link to this list.
 */
export function useStatsCardFilter(labels: Record<string, string>) {
  const { get, setParams } = useUrlFilters();
  const card = get("statsCard", "");
  const date = get("statsDate", "");
  const divisionCode = get("statsDivisionCode", "");
  const subdivisionCode = get("statsSubdivisionCode", "");
  // Sub-division chosen on the dashboard (All time), for lists that have no
  // sub-division dropdown; it shows in a banner instead.
  const subDivision = get("subDivision", "");

  const statsCardOn =
    Object.keys(labels).includes(card) &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(Date.parse(date));

  const statsCardParams = useMemo(
    () =>
      statsCardOn
        ? {
            statsCard: card,
            statsDate: date,
            statsDivisionCode: divisionCode || undefined,
            statsSubdivisionCode: subdivisionCode || undefined,
          }
        : undefined,
    [statsCardOn, card, date, divisionCode, subdivisionCode],
  );

  return {
    statsCardOn,
    statsCardParams,
    statsCardLabel: statsCardOn
      ? `${labels[card]} · ${format(new Date(`${date}T00:00:00`), "d MMM yyyy")}`
      : "",
    subDivisionCode: !statsCardOn && subDivision ? subDivision : undefined,
    clearSubDivision: () => setParams({ subDivision: undefined }),
    clearStatsCard: () =>
      setParams(
        Object.fromEntries(STATS_CARD_URL_PARAMS.map((p) => [p, undefined])),
      ),
  };
}

export function StatsCardBanner({
  label,
  onClear,
}: {
  label: string;
  onClear: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">
      <span>{label}</span>
      <button
        type="button"
        className="font-medium text-blue-700 hover:underline"
        onClick={onClear}
      >
        Clear
      </button>
    </div>
  );
}
