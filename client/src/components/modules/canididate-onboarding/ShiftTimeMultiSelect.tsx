"use client";

import { parseShiftTimeValue, joinShiftTimes } from "@/utils/shift-time";

type ShiftTimeMultiSelectProps = {
  options: string[];
  value?: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
};

export default function ShiftTimeMultiSelect({
  options,
  value = "",
  onChange,
  error,
  disabled = false,
}: ShiftTimeMultiSelectProps) {
  const selected = parseShiftTimeValue(value);
  // A selected value can exist without being in `options` (e.g. imported
  // from Excel, or carried over after the subdivision's configured shift
  // times changed). Show it anyway so it's visible and can be removed —
  // otherwise it sits in the stored value with no way to see or untick it.
  const staleSelected = selected.filter((s) => !options.includes(s));
  const displayOptions = [...options, ...staleSelected];

  const toggle = (opt: string) => {
    if (disabled) return;
    const next = new Set(selected);
    if (next.has(opt)) next.delete(opt);
    else next.add(opt);
    onChange(joinShiftTimes([...next]));
  };

  if (options.length === 0 && staleSelected.length === 0) {
    return (
      <div className="w-full rounded-lg border border-gray-300 bg-gray-50 px-4 py-3 text-gray-400">
        No shift times available
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div
        className={`flex flex-wrap gap-2 rounded-lg border p-3 ${
          error ? "border-red-300 bg-red-50/30" : "border-gray-300 bg-white"
        }`}
      >
        {displayOptions.map((opt) => {
          const isSelected = selected.includes(opt);
          const isStale = staleSelected.includes(opt);
          return (
            <label
              key={opt}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition ${
                disabled ? "cursor-not-allowed opacity-60" : ""
              } ${
                isStale
                  ? "border-amber-400 bg-amber-50 text-amber-800"
                  : isSelected
                    ? "border-blue-600 bg-blue-50 text-blue-800"
                    : "border-gray-200 bg-gray-50 text-gray-700 hover:border-gray-300"
              }`}
              title={
                isStale
                  ? "Not in your subdivision's shift times — untick to remove"
                  : undefined
              }
            >
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                checked={isSelected}
                disabled={disabled}
                onChange={() => toggle(opt)}
              />
              <span>{opt}</span>
              {isStale && <span className="text-[10px] uppercase font-semibold">Not available</span>}
            </label>
          );
        })}
      </div>
      {selected.length > 0 && (
        <p className="text-xs text-gray-500">
          Selected: {selected.join(", ")}
        </p>
      )}
      {staleSelected.length > 0 && (
        <p className="text-xs text-amber-700">
          {staleSelected.join(", ")} {staleSelected.length > 1 ? "are" : "is"} not part of your assigned subdivision's shift times. Untick to remove, or contact HR if this should be added.
        </p>
      )}
      {error && <p className="text-sm text-red-500">{error}</p>}
    </div>
  );
}
