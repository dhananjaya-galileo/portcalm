// utils/date-format.ts
import { format } from "date-fns";

/**
 * Safely parse a date-only string (YYYY-MM-DD) or ISO datetime string into a local
 * Date object without UTC timezone rollback.
 */
export const parseLocalDate = (val?: unknown): Date | null => {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  if (typeof val === "string") {
    const match = val.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      const [, y, m, d] = match;
      const date = new Date(Number(y), Number(m) - 1, Number(d));
      return isNaN(date.getTime()) ? null : date;
    }
  }
  const fallback = new Date(val as any);
  return isNaN(fallback.getTime()) ? null : fallback;
};

/**
 * Formats a Date as YYYY-MM-DD using the LOCAL calendar day. Do not use
 * toISOString().split("T")[0] for a date-only value: east of UTC (Sri Lanka, UTC+5:30)
 * a local-midnight Date becomes the previous day in UTC.
 */
export const toLocalDateString = (d: Date): string => format(d, "yyyy-MM-dd");

/**
 * Formats a date using date-fns format (default "PPP", e.g. "April 22nd, 2000")
 * safely preserving the calendar date regardless of local client timezone.
 */
export const formatDateSafe = (val: unknown, formatStr = "PPP"): string => {
  if (val === null || val === undefined || val === "") return "-";
  try {
    const d = parseLocalDate(val);
    return !d ? "-" : format(d, formatStr);
  } catch {
    return "-";
  }
};

export const formatDateTime = (isoString?: string | null) => {
  if (!isoString) return "-";

  // Parse components directly from the string to avoid timezone conversion
  const match = isoString.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/
  );
  if (!match) return isoString;

  const [, year, month, day, hour, minute, second] = match;
  const h = parseInt(hour, 10);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;

  return `${month}/${day}/${year}, ${String(h12).padStart(2, "0")}:${minute}:${second} ${ampm}`;
};

export const formatDate = (isoString?: string | null) => {
  if (!isoString) return "-";

  const match = isoString.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoString;

  const [, year, month, day] = match;
  return `${month}/${day}/${year}`;
};

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const MONTH_ABBR = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

// "DD Mon YYYY" style (e.g. "01 Jun 2026"), parsed directly from the ISO string
// to avoid timezone conversion — same reasoning as formatDate above.
export const formatDateShort = (isoString?: string | null): string => {
  if (!isoString) return "-";

  const match = isoString.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoString;

  const [, year, month, day] = match;
  return `${day} ${MONTH_ABBR[parseInt(month, 10) - 1]} ${year}`;
};

// "DD-MM-YYYY" style (e.g. "01-06-2026"), parsed directly from the ISO string.
export const formatDateDMY = (isoString?: string | null): string => {
  if (!isoString) return "-";

  const match = isoString.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoString;

  const [, year, month, day] = match;
  return `${day}-${month}-${year}`;
};

// BillingPeriod.billingMonth may be stored as "YYYY-MM" (current format) or as a
// legacy human-readable "Month YYYY" string (pre-dates the YYYY-MM validation) —
// this normalizes either into a "MONTH YYYY" display label.
export const formatBillingMonth = (billingMonth?: string | null): string => {
  if (!billingMonth) return "-";

  const match = billingMonth.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (match) {
    const [, year, month] = match;
    return `${MONTH_NAMES[parseInt(month, 10) - 1]} ${year}`.toUpperCase();
  }

  return billingMonth.toUpperCase();
};

// LEP, RVP and ONB reports cover the 26th of the previous month to the 25th of the selected month.
export function fixedBillingWindowLabel(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const previous = monthNumber === 1
    ? `${year - 1}-12`
    : `${year}-${String(monthNumber - 1).padStart(2, "0")}`;
  return `${formatDateShort(`${previous}-26`)} – ${formatDateShort(`${month}-25`)}`;
}
