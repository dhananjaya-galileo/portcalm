import { toDayKey } from "./healthCheckReport";

/**
 * Date / month / year counting for dashboard stat cards, derived from data that is
 * already stored with timestamps (no snapshot table).
 *
 * Day keys are "YYYY-MM-DD" in the report timezone, so a month is the key's first
 * 7 chars and a year its first 4 — string comparison orders them correctly.
 *
 * Counting rules agreed with the client:
 *  - an item waiting over several days counts on each of those days;
 *  - in month / year views each item counts once per period, however many
 *    times it entered the state (so a year is NOT the sum of its months).
 */

/** Inclusive range of day keys an item spent in a state. */
export type DayInterval = { start: string; end: string };

export const toMonthKey = (dayKey: string) => dayKey.slice(0, 7);
export const toYearKey = (dayKey: string) => dayKey.slice(0, 4);

export function toInterval(start: Date, end: Date): DayInterval {
  const s = toDayKey(start);
  const e = toDayKey(end);
  return s <= e ? { start: s, end: e } : { start: s, end: s };
}

/** True when any interval touches the period [from, to] (keys of equal length). */
function touches(
  intervals: DayInterval[],
  from: string,
  to: string,
  cut: (k: string) => string,
) {
  return intervals.some((i) => cut(i.start) <= to && cut(i.end) >= from);
}

const sameKey = (k: string) => k;

/** Items (one interval list per item) in the state on the given day. */
export function countOnDay(items: DayInterval[][], dayKey: string) {
  return items.filter((iv) => touches(iv, dayKey, dayKey, sameKey)).length;
}

/** Ids of the items in the state on the given day — the records behind
 *  `countOnDay` for the same intervals. */
export function idsOnDay(
  items: Array<{ id: string; intervals: DayInterval[] }>,
  dayKey: string,
) {
  return items
    .filter((item) => touches(item.intervals, dayKey, dayKey, sameKey))
    .map((item) => item.id);
}

/** Items in the state at any point of the month — each item once. */
export function countInMonth(items: DayInterval[][], monthKey: string) {
  return items.filter((iv) => touches(iv, monthKey, monthKey, toMonthKey))
    .length;
}

/** Items in the state at any point of the year — each item once. */
export function countInYear(items: DayInterval[][], yearKey: string) {
  return items.filter((iv) => touches(iv, yearKey, yearKey, toYearKey)).length;
}

/** "YYYY-01" … "YYYY-12", stopping at the current month for the current year. */
export function monthKeysOfYear(year: string, todayKey: string): string[] {
  const keys: string[] = [];
  for (let m = 1; m <= 12; m++) {
    const key = `${year}-${String(m).padStart(2, "0")}`;
    if (key > toMonthKey(todayKey)) break;
    keys.push(key);
  }
  return keys;
}

/** Every year from the earliest key up to the current year. */
export function yearKeysSince(earliestDayKey: string | null, todayKey: string) {
  const last = Number(toYearKey(todayKey));
  const first = earliestDayKey ? Number(toYearKey(earliestDayKey)) : last;
  const keys: string[] = [];
  for (let y = Math.min(first, last); y <= last; y++) keys.push(String(y));
  return keys;
}

/* ------------------------------------------------------------------ */
/* Workflow-position intervals, built from a form's ApprovalTransaction */
/* history (oldest first). Every move writes a PENDING row at the step  */
/* the form lands on, so PENDING rows record where a form was, when.    */
/* ------------------------------------------------------------------ */

export type HistoryTx = {
  stepOrder: number;
  role: string;
  action: string;
  actedAt: Date;
};

export type FormPosition = { currentStepOrder: number; status: string };

const FORM_ENDED_ACTIONS = new Set(["CANCELLED", "REJECTED"]);
const FINISHED_STATUSES = new Set(["APPROVED", "REJECTED", "CANCELLED"]);

const isAtStepNow = (form: FormPosition, step: number) =>
  form.currentStepOrder === step && !FINISHED_STATUSES.has(form.status);

/** Closes a still-open window: today when the form is at the step right now,
 *  otherwise at its last recorded transaction. */
function closeOpenWindow(
  intervals: DayInterval[],
  openedAt: Date,
  txs: HistoryTx[],
  form: FormPosition,
  step: number,
) {
  const end = isAtStepNow(form, step)
    ? new Date()
    : txs.length
      ? txs[txs.length - 1].actedAt
      : openedAt;
  intervals.push(toInterval(openedAt, end));
}

/**
 * Windows where the form sat at `step` waiting for that step's holder — from the
 * PENDING row that put it there until it moved to another step, was approved at
 * this step, or was withdrawn / rejected.
 */
export function buildAtStepIntervals(
  txs: HistoryTx[],
  step: number,
  form: FormPosition,
): DayInterval[] {
  const intervals: DayInterval[] = [];
  let openedAt: Date | null = null;

  for (const tx of txs) {
    if (tx.action === "PENDING") {
      if (tx.stepOrder === step) {
        openedAt ??= tx.actedAt;
      } else if (openedAt) {
        intervals.push(toInterval(openedAt, tx.actedAt));
        openedAt = null;
      }
      continue;
    }
    const leaves =
      (tx.stepOrder === step && tx.action === "APPROVED") ||
      FORM_ENDED_ACTIONS.has(tx.action);
    if (openedAt && leaves) {
      intervals.push(toInterval(openedAt, tx.actedAt));
      openedAt = null;
    }
  }

  // Arrived without a PENDING row (e.g. restored after withdrawal): trust it only
  // when the form is at the step right now.
  if (!openedAt && isAtStepNow(form, step)) {
    openedAt = txs.length ? txs[txs.length - 1].actedAt : null;
  }
  if (openedAt) closeOpenWindow(intervals, openedAt, txs, form, step);
  return intervals;
}

/**
 * Windows where the form was sent back to `step` for correction: opened by a
 * RETURNED from any other role that put the form at `step` (the PENDING row
 * written with the return), closed when the step's holder re-submits (APPROVED
 * at the step), the form moves to another step, or it is withdrawn / rejected.
 */
export function buildReturnedToStepIntervals(
  txs: HistoryTx[],
  step: number,
  stepRole: string,
  form: FormPosition,
): DayInterval[] {
  const intervals: DayInterval[] = [];
  let openedAt: Date | null = null;
  let pendingReturn: HistoryTx | null = null;

  for (const tx of txs) {
    if (tx.action === "RETURNED" && tx.role !== stepRole) {
      pendingReturn = tx;
      continue;
    }
    if (tx.action === "PENDING") {
      if (tx.stepOrder === step) {
        if (pendingReturn) openedAt ??= pendingReturn.actedAt;
      } else if (openedAt) {
        intervals.push(toInterval(openedAt, tx.actedAt));
        openedAt = null;
      }
      pendingReturn = null;
      continue;
    }
    pendingReturn = null;
    const resolves =
      (tx.stepOrder === step && tx.action === "APPROVED") ||
      FORM_ENDED_ACTIONS.has(tx.action);
    if (openedAt && resolves) {
      intervals.push(toInterval(openedAt, tx.actedAt));
      openedAt = null;
    }
  }

  // A return path that wrote no PENDING row: trust it only if the form is at the
  // step right now.
  if (!openedAt && pendingReturn && form.currentStepOrder === step) {
    openedAt = pendingReturn.actedAt;
  }
  if (openedAt) closeOpenWindow(intervals, openedAt, txs, form, step);
  return intervals;
}

/** One single-day interval per matching transaction — for "actions taken on a
 *  day" counts (an item acted on several times in a period still counts once). */
export function eventDays<T extends HistoryTx>(
  txs: T[],
  match: (tx: T) => boolean,
): DayInterval[] {
  return txs.filter(match).map((tx) => toInterval(tx.actedAt, tx.actedAt));
}

/**
 * Day / month / year figures for a set of metrics. Each metric is one interval
 * list per item (a candidate / form); an item counts once per day, month or year
 * it touches. Months of `yearKey` and all years are returned newest first.
 */
export function buildPeriodStats<K extends string>(
  metrics: Record<K, DayInterval[][]>,
  dayKey: string,
  yearKey: string,
  todayKey: string,
) {
  const keys = Object.keys(metrics) as K[];
  const countAll = (
    count: (items: DayInterval[][], key: string) => number,
    key: string,
  ) =>
    Object.fromEntries(keys.map((k) => [k, count(metrics[k], key)])) as Record<
      K,
      number
    >;

  let earliest: string | null = null;
  for (const k of keys) {
    for (const item of metrics[k]) {
      for (const i of item) if (!earliest || i.start < earliest) earliest = i.start;
    }
  }

  return {
    day: { date: dayKey, ...countAll(countOnDay, dayKey) },
    year: yearKey,
    months: monthKeysOfYear(yearKey, todayKey)
      .reverse()
      .map((month) => ({ month, ...countAll(countInMonth, month) })),
    years: yearKeysSince(earliest, todayKey)
      .reverse()
      .map((year) => ({ year, ...countAll(countInYear, year) })),
  };
}
