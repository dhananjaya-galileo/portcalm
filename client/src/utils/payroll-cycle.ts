/**
 * Helpers for deriving a payroll cycle's calendar window from a sub-division's
 * configured cycleStartDay/cycleEndDay (day-of-month). Shared by any transfer
 * screen that needs to show or suggest dates aligned to a payroll cycle.
 */

export interface CycleWindow {
  start: Date;
  end: Date;
}

const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
const clampDay = (year: number, month: number, day: number) => Math.min(day, daysInMonth(year, month));

const getCycleEnd = (start: Date, startDay: number, endDay: number): Date => {
  let endY = start.getFullYear();
  let endM = start.getMonth();
  if (endDay <= startDay) {
    // Cross-month cycle: the end date falls in the following month
    endM += 1;
    if (endM > 11) { endM = 0; endY += 1; }
  }
  return new Date(endY, endM, clampDay(endY, endM, endDay));
};

/** Find the next upcoming occurrence of the cycle (start date is today or later). */
export const getUpcomingCycleWindow = (startDay: number, endDay: number): CycleWindow => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let y = today.getFullYear();
  let m = today.getMonth();
  let start = new Date(y, m, clampDay(y, m, startDay));
  if (start < today) {
    m += 1;
    if (m > 11) { m = 0; y += 1; }
    start = new Date(y, m, clampDay(y, m, startDay));
  }

  return { start, end: getCycleEnd(start, startDay, endDay) };
};

/** Find the cycle currently in progress (start date is today or earlier). */
export const getCurrentCycleWindow = (startDay: number, endDay: number): CycleWindow => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let y = today.getFullYear();
  let m = today.getMonth();
  let start = new Date(y, m, clampDay(y, m, startDay));
  if (start > today) {
    m -= 1;
    if (m < 0) { m = 11; y -= 1; }
    start = new Date(y, m, clampDay(y, m, startDay));
  }

  return { start, end: getCycleEnd(start, startDay, endDay) };
};

export const addDays = (d: Date, days: number): Date => {
  const result = new Date(d);
  result.setDate(result.getDate() + days);
  return result;
};

export const formatCycleDate = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export const toDateInputValue = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};
