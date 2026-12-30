"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, FileCheck } from "lucide-react";
import type { ApprovedOfferLettersBySubdivisionRow } from "@/api/onboarding-team";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TOP_CHIPS = 8;
const MAX_BAR_ROWS = 12;

type Props = {
  rows: ApprovedOfferLettersBySubdivisionRow[];
  activeSubdivision?: string;
  onSubdivisionSelect?: (code: string) => void;
  loading?: boolean;
};

export default function ApprovedOfferLettersBySubdivision({
  rows,
  activeSubdivision = "all",
  onSubdivisionSelect,
  loading = false,
}: Props) {
  const [expanded, setExpanded] = useState(false);

  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const maxCount = rows[0]?.count ?? 1;
  const topRows = rows.slice(0, TOP_CHIPS);
  const hasMore = rows.length > TOP_CHIPS;
  const hiddenChipCount = rows
    .slice(TOP_CHIPS)
    .reduce((sum, row) => sum + row.count, 0);
  const barRows = rows.slice(0, MAX_BAR_ROWS);
  const barRowsCount = barRows.reduce((sum, row) => sum + row.count, 0);
  const barRowsTruncated = rows.length > MAX_BAR_ROWS;

  const pendingHint = useMemo(() => {
    if (rows.length === 0) return null;
    return `${rows.length} subdivision${rows.length === 1 ? "" : "s"}`;
  }, [rows.length]);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="h-16 animate-pulse rounded-lg bg-slate-100" />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-6 text-center">
        <p className="text-sm text-slate-500">
          No accepted offers match the current filters.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
            <FileCheck className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Accepted offers by subdivision
            </p>
            {pendingHint && (
              <p className="text-xs text-slate-500">{pendingHint}</p>
            )}
          </div>
        </div>
        <div className="flex items-baseline gap-1.5 rounded-lg bg-slate-50 px-3 py-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Total
          </span>
          <span className="text-xl font-bold text-slate-900">{total}</span>
        </div>
      </div>

      <div className="px-4 py-3">
        <div className="flex flex-wrap gap-2">
          {onSubdivisionSelect && (
            <button
              type="button"
              onClick={() => onSubdivisionSelect("all")}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                activeSubdivision === "all"
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-300",
              )}
            >
              All ({total})
            </button>
          )}
          {topRows.map((row) => {
            const code = row.subdivisionCode ?? "unassigned";
            const isActive =
              activeSubdivision === (row.subdivisionCode ?? "unassigned");
            return (
              <button
                key={code}
                type="button"
                disabled={!onSubdivisionSelect}
                onClick={() =>
                  onSubdivisionSelect?.(row.subdivisionCode ?? "unassigned")
                }
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  onSubdivisionSelect && "cursor-pointer",
                  !onSubdivisionSelect && "cursor-default",
                  isActive
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300",
                )}
              >
                {row.subdivisionName}{" "}
                <span
                  className={cn(
                    "ml-0.5",
                    isActive ? "text-emerald-100" : "text-slate-500",
                  )}
                >
                  {row.count}
                </span>
              </button>
            );
          })}
          {hasMore && !expanded && (
            <span className="self-center text-xs text-slate-500">
              +{rows.length - TOP_CHIPS} more ({hiddenChipCount})
            </span>
          )}
        </div>

        {rows.length > 1 && (
          <div className="mt-3 border-t border-slate-100 pt-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 gap-1 px-2 text-slate-600"
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? (
                <>
                  <ChevronUp className="h-4 w-4" />
                  Hide breakdown
                </>
              ) : (
                <>
                  <ChevronDown className="h-4 w-4" />
                  View all subdivisions ({rows.length})
                </>
              )}
            </Button>

            {expanded && (
              <>
                <div className="relative">
                  <div className="mt-2 max-h-52 space-y-2 overflow-y-auto pr-1">
                    {barRows.map((row) => {
                      const code = row.subdivisionCode ?? "unassigned";
                      const width = Math.max(
                        8,
                        Math.round((row.count / maxCount) * 100),
                      );
                      const isActive =
                        activeSubdivision ===
                        (row.subdivisionCode ?? "unassigned");

                      return (
                        <button
                          key={code}
                          type="button"
                          disabled={!onSubdivisionSelect}
                          onClick={() =>
                            onSubdivisionSelect?.(
                              row.subdivisionCode ?? "unassigned",
                            )
                          }
                          className={cn(
                            "flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors",
                            onSubdivisionSelect && "hover:bg-slate-50",
                            isActive && "bg-emerald-50",
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-slate-800">
                              {row.subdivisionName}
                            </p>
                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-emerald-500"
                                style={{ width: `${width}%` }}
                              />
                            </div>
                          </div>
                          <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">
                            {row.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {barRows.length > 4 && (
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-6 rounded-b-lg bg-gradient-to-t from-white to-transparent" />
                  )}
                </div>
                <p className="mt-2 px-2 text-xs text-slate-500">
                  {barRowsTruncated
                    ? `Showing top ${MAX_BAR_ROWS} of ${rows.length} subdivisions (${barRowsCount} of ${total}). Use the subdivision filter for others.`
                    : `Showing all ${rows.length} subdivisions — ${barRowsCount} of ${total} accounted for. Scroll above for the full list.`}
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
