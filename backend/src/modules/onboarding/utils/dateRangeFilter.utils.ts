export function endOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(23, 59, 59, 999);
  return next;
}

export function isWithinDateRange(
  value: Date | string | null | undefined,
  fromDate?: string,
  toDate?: string,
): boolean {
  if (!fromDate && !toDate) return true;
  if (!value) return false;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;

  if (fromDate) {
    const from = new Date(fromDate);
    if (!Number.isNaN(from.getTime()) && date < from) return false;
  }

  if (toDate) {
    const to = endOfDay(new Date(toDate));
    if (!Number.isNaN(to.getTime()) && date > to) return false;
  }

  return true;
}
