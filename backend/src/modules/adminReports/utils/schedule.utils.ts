/**
 * Computes the next run datetime for a report schedule.
 */
export function calculateNextRunAt(
  frequency: string,
  scheduledTime: string,
  scheduledDay?: number | null,
  cronExpression?: string | null,
  after: Date = new Date(),
): Date {
  const [hours, minutes] = scheduledTime.split(":").map(Number);

  switch (frequency) {
    case "DAILY":
      return nextDaily(after, hours, minutes);
    case "WEEKLY":
      return nextWeekly(after, hours, minutes, scheduledDay ?? 1);
    case "MONTHLY":
      return nextMonthly(after, hours, minutes, scheduledDay ?? 1);
    case "CUSTOM":
      if (cronExpression) {
        return nextCronRun(cronExpression, after);
      }
      return nextDaily(after, hours, minutes);
    default:
      return nextDaily(after, hours, minutes);
  }
}

function nextDaily(after: Date, hours: number, minutes: number): Date {
  const next = new Date(after);
  next.setSeconds(0, 0);
  next.setHours(hours, minutes, 0, 0);
  if (next <= after) {
    next.setDate(next.getDate() + 1);
  }
  return next;
}

function nextWeekly(
  after: Date,
  hours: number,
  minutes: number,
  targetDay: number,
): Date {
  const next = new Date(after);
  next.setSeconds(0, 0);
  next.setHours(hours, minutes, 0, 0);
  const currentDay = next.getDay();
  let daysUntil = (targetDay - currentDay + 7) % 7;
  if (daysUntil === 0 && next <= after) {
    daysUntil = 7;
  }
  next.setDate(next.getDate() + daysUntil);
  return next;
}

function nextMonthly(
  after: Date,
  hours: number,
  minutes: number,
  targetDate: number,
): Date {
  const next = new Date(after);
  next.setSeconds(0, 0);
  next.setHours(hours, minutes, 0, 0);

  const clampDay = (year: number, month: number, day: number) => {
    const lastDay = new Date(year, month + 1, 0).getDate();
    return Math.min(day, lastDay);
  };

  next.setDate(clampDay(next.getFullYear(), next.getMonth(), targetDate));
  if (next <= after) {
    const month = next.getMonth() + 1;
    const year = next.getFullYear() + Math.floor(month / 12);
    const normalizedMonth = month % 12;
    next.setFullYear(year, normalizedMonth, 1);
    next.setDate(
      clampDay(next.getFullYear(), next.getMonth(), targetDate),
    );
    next.setHours(hours, minutes, 0, 0);
  }
  return next;
}

function nextCronRun(expression: string, after: Date): Date {
  const parts = expression.trim().split(/\s+/);
  if (parts.length < 5) {
    return nextDaily(after, 9, 0);
  }

  const cursor = new Date(after);
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);

  const maxIterations = 366 * 24 * 60;
  for (let i = 0; i < maxIterations; i++) {
    if (cronMatches(cursor, parts)) {
      return cursor;
    }
    cursor.setMinutes(cursor.getMinutes() + 1);
  }

  return nextDaily(after, 9, 0);
}

function cronMatches(date: Date, parts: string[]): boolean {
  const [minute, hour, dayOfMonth, month, dayOfWeek] = parts;
  return (
    fieldMatches(minute, date.getMinutes(), 0, 59) &&
    fieldMatches(hour, date.getHours(), 0, 23) &&
    fieldMatches(dayOfMonth, date.getDate(), 1, 31) &&
    fieldMatches(month, date.getMonth() + 1, 1, 12) &&
    fieldMatches(dayOfWeek, date.getDay(), 0, 6)
  );
}

function fieldMatches(field: string, value: number, min: number, _max: number): boolean {
  if (field === "*") return true;

  return field.split(",").some((part) => {
    if (part.includes("/")) {
      const [base, stepStr] = part.split("/");
      const step = parseInt(stepStr, 10);
      const start = base === "*" ? min : parseInt(base, 10);
      return value >= start && (value - start) % step === 0;
    }
    if (part.includes("-")) {
      const [startStr, endStr] = part.split("-");
      const start = parseInt(startStr, 10);
      const end = parseInt(endStr, 10);
      return value >= start && value <= end;
    }
    return parseInt(part, 10) === value;
  });
}
