import { format, intervalToDuration, add } from "date-fns";

const formatDate = (date?: Date | string | null) => {
  const d = date ? new Date(date) : new Date();

  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0"); // months are 0-based
  const year = d.getFullYear();

  return `${day}-${month}-${year}`;
};

import { toWords } from "number-to-words";

const getContractPeriodInWords = (
  startDate: Date | string,
  endDate: Date | string,
): string => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  let years = end.getFullYear() - start.getFullYear();
  let months = end.getMonth() - start.getMonth();
  if (months < 0) {
    years--;
    months += 12;
  }
  const parts: string[] = [];
  if (years > 0) parts.push(`${toWords(years)} year${years > 1 ? "s" : ""}`);
  if (months > 0)
    parts.push(`${toWords(months)} month${months > 1 ? "s" : ""}`);
  const result = parts.join(" and ") || "zero months";
  return result.charAt(0).toUpperCase() + result.slice(1);
};

const salaryInWords = (amount: number | string): string => {
  const num = Number(amount);
  if (isNaN(num)) return "Zero";
  const words = toWords(num).replace(/,/g, "").replace(/-/g, " ");
  return words
    .split(" ")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
};

function getOrdinal(n: number) {
  if (n > 3 && n < 21) return "th";
  switch (n % 10) {
    case 1:
      return "st";
    case 2:
      return "nd";
    case 3:
      return "rd";
    default:
      return "th";
  }
}

function buildDateParts(date: Date) {
  if (!date || isNaN(date.getTime())) {
    return {
      day: "",
      suffix: "",
      monthyear: "",
    };
  }

  const day = Number(format(date, "d"));

  return {
    day: String(day).padStart(2, "0"),
    suffix: getOrdinal(day),
    monthyear: format(date, "MMMM yyyy"),
  };
}

const formatSalary = (amount: number | string): string => {
  const num = parseFloat(String(amount));
  if (isNaN(num)) return "";
  return num.toFixed(2);
};

function formatShift(shifts: string | string[]): string | string[] {
  if (!shifts) return "—";

  const to12Hour = (time: string) => {
    if (!time || !time.includes(":")) return time || "—";
    const [h, m] = time.split(":").map(Number);
    if (isNaN(h) || isNaN(m)) return time || "—";
    const date = new Date();
    date.setHours(h, m, 0, 0);
    return new Intl.DateTimeFormat("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
      .format(date)
      .toLowerCase();
  };

  const formatSingle = (shift: string) => {
    if (!shift || shift === "—") return "—";
    shift = shift.replace(/[–—]/g, "-"); // normalize dash
    if (!shift.includes("-")) return to12Hour(shift);
    const [start, end] = shift.split("-").map((s) => s.trim());
    return `${to12Hour(start)} - ${to12Hour(end)}`;
  };

  if (Array.isArray(shifts)) {
    return shifts.map(formatSingle);
  }

  // Multiple shifts stored as comma-separated string on candidate records
  if (typeof shifts === "string" && shifts.includes(",")) {
    return shifts
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map(formatSingle);
  }

  return formatSingle(shifts);
}

function probationLabel(days: number) {
  const months = Math.floor(days / 30);

  const rawWords = toWords(months);
  const words = rawWords.charAt(0).toUpperCase() + rawWords.slice(1);

  return `${months} Months (${words} Months)`;
}

function periodLabel(startDate: Date | string, endDate: Date | string) {
  const start = new Date(startDate);
  // endDate is the last inclusive day; add 1 to get exclusive end for accurate period math
  const end = new Date(endDate);
  end.setDate(end.getDate() + 1);

  let years = end.getFullYear() - start.getFullYear();
  let months = end.getMonth() - start.getMonth();

  // adjust incomplete month (using exclusive end)
  if (end.getDate() < start.getDate()) months--;

  if (months < 0) {
    years--;
    months += 12;
  }

  const totalMonths = years * 12 + months;
  const paddedMonths = totalMonths < 10 ? `0${totalMonths}` : `${totalMonths}`;
  const monthsLabel = `${paddedMonths} Month${totalMonths === 1 ? "" : "s"}`;

  if (years <= 0) return monthsLabel;

  const paddedYears = years < 10 ? `0${years}` : `${years}`;
  return `${monthsLabel} (${paddedYears} Year${years === 1 ? "" : "s"})`;
}

/**
 * Compute the actual start and end dates for a payroll cycle.
 *
 * Rule: the payroll month is determined by the cycle END date.
 *
 * Standard cycle (cycleStartDay is null or 1):
 *   startDate = 1st of payrollMonth
 *   endDate   = last day of payrollMonth
 *
 * Off-cycle (cycleStartDay > 1, e.g. 21→20, 25→24, 26→25):
 *   endDate   = cycleEndDay of payrollMonth        (e.g. 24 April)
 *   startDate = cycleStartDay of previous month    (e.g. 25 March)
 */
function computePayrollDates(
  payrollMonth: number,   // 1–12
  payrollYear: number,
  cycleStartDay: number | null | undefined,
  cycleEndDay: number | null | undefined,
): { startDate: Date; endDate: Date } {
  const isStandard = !cycleStartDay || cycleStartDay === 1;

  if (isStandard) {
    const startDate = new Date(Date.UTC(payrollYear, payrollMonth - 1, 1));
    // last day of the month
    const endDate = new Date(Date.UTC(payrollYear, payrollMonth, 0));
    return { startDate, endDate };
  }

  // Off-cycle: end falls in payrollMonth, start falls in previous month
  const prevMonth = payrollMonth === 1 ? 12 : payrollMonth - 1;
  const prevYear = payrollMonth === 1 ? payrollYear - 1 : payrollYear;

  // Clamp to the actual last day of each month so days 29–31 never overflow
  // into the following month in months that are shorter (e.g. Feb, Apr).
  const lastDayOfPrevMonth = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
  const lastDayOfThisMonth = new Date(Date.UTC(payrollYear, payrollMonth, 0)).getUTCDate();

  const startDate = new Date(Date.UTC(prevYear, prevMonth - 1, Math.min(cycleStartDay, lastDayOfPrevMonth)));
  const endDate = new Date(Date.UTC(payrollYear, payrollMonth - 1, Math.min(cycleEndDay!, lastDayOfThisMonth)));

  return { startDate, endDate };
}

/**
 * Returns the fraction (0–1) of the cycle an employee should be paid for.
 * Used for mid-cycle joiners (commencementDate) and mid-cycle leavers (dateOfInactive).
 * Returns 1 when neither date falls inside the cycle.
 */
function calcProRateFactor(
  cycleStart: Date,
  cycleEnd: Date,
  joinDate?: Date | null,
  leaveDate?: Date | null,
): number {
  const effectiveStart = joinDate && joinDate > cycleStart ? joinDate : cycleStart;
  const effectiveEnd = leaveDate && leaveDate < cycleEnd ? leaveDate : cycleEnd;

  if (effectiveStart > effectiveEnd) return 0;

  const cycleDays = Math.floor((cycleEnd.getTime() - cycleStart.getTime()) / 86_400_000) + 1;
  const workedDays = Math.floor((effectiveEnd.getTime() - effectiveStart.getTime()) / 86_400_000) + 1;

  return workedDays / cycleDays;
}

/**
 * Parses a "YYYY-MM-DD" (or full ISO) date-range boundary. `new Date("YYYY-MM-DD")`
 * parses as UTC midnight — used bare as an upper (`lte`) bound, that cuts a date range
 * off at the very start of its last day instead of the end of it, so a "today" endDate
 * would exclude nearly all of today. Pass `endOfDay: true` for the upper bound of a range.
 */
function parseDateBoundary(value?: string, endOfDay = false): Date | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return undefined;
  if (endOfDay) d.setHours(23, 59, 59, 999);
  else d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Re-anchors a contract end date onto a new start date, preserving the exact
 * calendar length (years/months/days) of the original commencement -> contractEndDate span.
 */
function recalculateContractEndDate(
  commencementDate: Date,
  contractEndDate: Date,
  newStartDate: Date,
): Date {
  const duration = intervalToDuration({
    start: commencementDate,
    end: contractEndDate,
  });
  return add(newStartDate, duration);
}

export {
  formatDate,
  getContractPeriodInWords,
  salaryInWords,
  formatSalary,
  buildDateParts,
  formatShift,
  probationLabel,
  periodLabel,
  computePayrollDates,
  calcProRateFactor,
  parseDateBoundary,
  recalculateContractEndDate,
};
