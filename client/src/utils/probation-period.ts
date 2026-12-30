export const PROBATION_PERIOD_LABEL = "Probation period (days)";

export function formatProbationPeriodValue(
  value: string | number | null | undefined,
): string {
  if (value === null || value === undefined || value === "") return "—";
  const raw = String(value).trim();
  if (!raw) return "—";

  const withoutDays = raw.replace(/\s*days?$/i, "").trim();
  const num = Number(withoutDays);
  if (!Number.isNaN(num)) return `${num} days`;

  return raw;
}
