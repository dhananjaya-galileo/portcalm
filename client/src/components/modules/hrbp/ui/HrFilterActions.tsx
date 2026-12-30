"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import ApplyFiltersButton from "@/components/modules/hrbp/reports/ApplyFiltersButton";

type Props = {
  resultCount?: number;
  resultLabel?: string;
  activeFiltersCount: number;
  hasPendingChanges?: boolean;
  loading?: boolean;
  onApply: () => void;
  onClear: () => void;
};

export function HrFilterActions({
  resultCount,
  resultLabel = "results found",
  activeFiltersCount,
  hasPendingChanges = false,
  loading = false,
  onApply,
  onClear,
}: Props) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
        {resultCount !== undefined && (
          <Badge className="bg-blue-50 text-blue-700 border-blue-200">
            {resultCount.toLocaleString()} {resultLabel}
          </Badge>
        )}
        {activeFiltersCount > 0 && (
          <span>
            ({activeFiltersCount} filter{activeFiltersCount !== 1 ? "s" : ""} active)
          </span>
        )}
        {hasPendingChanges && (
          <span className="text-amber-600 font-medium">Unapplied filter changes</span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ApplyFiltersButton onClick={onApply} loading={loading} />
        <Button
          type="button"
          variant="outline"
          onClick={onClear}
          disabled={activeFiltersCount === 0 && !hasPendingChanges}
          className="border-gray-300"
        >
          Clear Filters
        </Button>
      </div>
    </div>
  );
}
