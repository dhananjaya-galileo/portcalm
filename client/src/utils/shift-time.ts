/** Parse stored shift time (single value or comma-separated list). */
export function parseShiftTimeValue(value?: string | null): string[] {
  if (!value?.trim()) return [];
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Join selected shift times for API / form storage. */
export function joinShiftTimes(times: string[]): string {
  return times.join(", ");
}

/** Display label for one or more stored shift times. */
export function formatShiftTimeDisplay(value?: string | null): string {
  const times = parseShiftTimeValue(value);
  if (times.length === 0) return "—";
  return times.join(", ");
}
