import { buildDateParts } from "./date";

/**
 * Dates printed in the poor-attendance warning letter, one per line.
 * Uses the free-text incidentDates (split on commas / new lines), else the issue's incident date.
 * ISO dates (yyyy-mm-dd) are shown as "12th January 2026"; anything else is kept as typed.
 */
export function buildAbsenceDateList(incidentDates?: string | null, incidentDate?: Date | string | null): string[] {
  let raw: string[] = [];
  if (incidentDates) {
    raw = incidentDates.split(/[,\n]/).map((d: string) => d.trim()).filter(Boolean);
  } else if (incidentDate && !isNaN(new Date(incidentDate).getTime())) {
    raw = [new Date(incidentDate).toISOString().slice(0, 10)];
  }
  return raw.map((d: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
    const p = buildDateParts(new Date(`${d}T00:00:00`));
    return `${p.day}${p.suffix} ${p.monthyear}`;
  });
}
