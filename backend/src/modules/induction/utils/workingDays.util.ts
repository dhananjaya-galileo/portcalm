/**
 * Calendar & Working-Day utilities for Induction Flow.
 * Working days are Monday–Friday, skipping configured public holidays & Poya days.
 */

export function toDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseDateOnly(input: string | Date): Date {
  if (input instanceof Date) {
    return new Date(
      Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate()),
    );
  }
  const trimmed = String(input).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) {
    return new Date(
      Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
    );
  }
  const parsed = new Date(trimmed);
  return new Date(
    Date.UTC(
      parsed.getUTCFullYear(),
      parsed.getUTCMonth(),
      parsed.getUTCDate(),
    ),
  );
}

export function todayDateOnly(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

export function isWeekend(date: Date): boolean {
  const day = date.getUTCDay();
  return day === 0 || day === 6; // Sunday = 0, Saturday = 6
}

export function isWorkingDay(date: Date, holidayKeys: Set<string>): boolean {
  if (isWeekend(date)) return false;
  return !holidayKeys.has(toDateKey(date));
}

export function addWorkingDays(
  startDate: Date,
  workingDays: number,
  holidayKeys: Set<string>,
): Date {
  const current = parseDateOnly(startDate);
  if (workingDays <= 0) return current;

  let remaining = workingDays;
  while (remaining > 0) {
    current.setUTCDate(current.getUTCDate() + 1);
    if (isWorkingDay(current, holidayKeys)) {
      remaining -= 1;
    }
  }
  return current;
}

export function countWorkingDaysBetween(
  fromDate: Date,
  toDate: Date,
  holidayKeys: Set<string>,
): number {
  const start = parseDateOnly(fromDate);
  const end = parseDateOnly(toDate);
  if (end <= start) return 0;

  let count = 0;
  const cursor = new Date(start);
  while (cursor < end) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (isWorkingDay(cursor, holidayKeys)) {
      count += 1;
    }
  }
  return count;
}

export function addCalendarDays(date: Date, days: number): Date {
  const d = parseDateOnly(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

export function buildSlotDateTime(slotDate: Date, startTime: string): Date {
  const datePart = toDateKey(parseDateOnly(slotDate));
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(startTime.trim());
  const hh = timeMatch ? timeMatch[1].padStart(2, "0") : "09";
  const mm = timeMatch ? timeMatch[2] : "00";
  return new Date(`${datePart}T${hh}:${mm}:00.000Z`);
}

export function isWithinCancellationCutoff(
  slotDate: Date,
  startTime: string,
  cutoffDays: number,
  now = new Date(),
): boolean {
  const sessionStart = buildSlotDateTime(slotDate, startTime);
  const cutoffMs = Math.max(0, cutoffDays) * 24 * 60 * 60 * 1000;
  return sessionStart.getTime() - now.getTime() < cutoffMs;
}

export function hasSessionPassed(
  slotDate: Date,
  startTime: string,
  now = new Date(),
): boolean {
  const sessionStart = buildSlotDateTime(slotDate, startTime);
  return now.getTime() >= sessionStart.getTime();
}

export function endOfMonthUtc(year: number, monthZeroIndexed: number): Date {
  return new Date(Date.UTC(year, monthZeroIndexed + 1, 0, 23, 59, 59, 999));
}

export function startOfMonthUtc(year: number, monthZeroIndexed: number): Date {
  return new Date(Date.UTC(year, monthZeroIndexed, 1, 0, 0, 0, 0));
}
