// Dates use server local time, like the other cron jobs and report schedules.

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const toMonthKey = (year: number, monthIndex: number) => `${year}-${String(monthIndex + 1).padStart(2, "0")}`;

// "YYYY-MM" of the month before `now` — the month a report sent on `now` covers
export function previousMonthKey(now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return toMonthKey(d.getFullYear(), d.getMonth());
}

// "2026-10" → "October 2026"
export function monthLabel(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

// The cut-off date and time in the month of `now`
export function cutoffInMonth(now: Date, cutoffDay: number, sendTime: string): Date {
  const [hours, minutes] = sendTime.split(":").map(Number);
  return new Date(now.getFullYear(), now.getMonth(), cutoffDay, hours, minutes, 0, 0);
}

// The next cut-off at or after `now`
export function nextCutoff(now: Date, cutoffDay: number, sendTime: string): Date {
  const thisMonth = cutoffInMonth(now, cutoffDay, sendTime);
  if (thisMonth >= now) return thisMonth;
  return cutoffInMonth(new Date(now.getFullYear(), now.getMonth() + 1, 1), cutoffDay, sendTime);
}
