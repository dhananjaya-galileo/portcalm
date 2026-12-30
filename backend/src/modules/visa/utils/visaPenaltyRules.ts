/**
 * Visa overstay penalty rules (Gazette 2337/10, 21 June 2023).
 *
 * Overdue days are counted from the visa expiry to the date the passport was
 * submitted to DIE:
 *   0–7 days   → no penalty (visa fee only)
 *   8–14 days  → USD 250
 *   > 14 days  → USD 500
 *
 * RV (first issuance): the person is on a Landing Endorsement, valid for 30
 * days from arrival, so that is the expiry.
 * RRV (renewal): the expiry is the current RV's expiry date.
 * BALANCE_PERIOD (SIS restamping): the expiry is the 6-month RV's expiry date,
 * counted to the balance-period DIE submission date.
 *
 * Waivers are only suggested, never applied here:
 *   - VISA_TEAM_DELAY: the division handed the passport to the Visa Team on or
 *     before expiry, so the late DIE submission is on the Visa Team. For
 *     BALANCE_PERIOD this is the balance-period passport submission date.
 */

import { REPORT_TIMEZONE } from "../../onboarding/utils/healthCheckReport";

export const LE_VALIDITY_DAYS = 30;
export const PENALTY_GRACE_DAYS = 7;
export const PENALTY_TIER_1_MAX_DAYS = 14;
export const PENALTY_TIER_1_AMOUNT = 250;
export const PENALTY_TIER_2_AMOUNT = 500;

export type VisaPenaltyTypeValue = "RV" | "RRV" | "BALANCE_PERIOD";
export type VisaPenaltyWaiverReasonValue = "VISA_TEAM_DELAY";

export interface VisaPenaltyInput {
  penaltyType: VisaPenaltyTypeValue;
  arrivalDate: Date | null;
  passportAcknowledgementDate: Date | null;
  passportDieSubmissionDate: Date;
  /** RRV: expiry of the RV being renewed. BALANCE_PERIOD: the 6-month RV's expiry. */
  currentRvExpiryDate: Date | null;
}

export interface VisaPenaltyResult {
  visaExpiryDate: Date;
  overdueDays: number;
  penaltyAmount: number;
  suggestedWaiverReason: VisaPenaltyWaiverReasonValue | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const dayKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: REPORT_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Calendar date in Sri Lanka time with the time dropped, so day counts ignore
 * time of day and a document uploaded just after midnight counts on that day.
 * Returned as UTC midnight of that date.
 */
function toDay(date: Date): number {
  return Date.parse(`${dayKeyFormatter.format(date)}T00:00:00Z`);
}

/** The Sri Lanka calendar day of a date, as UTC midnight of that date. */
export function colomboDay(date: Date): Date {
  return new Date(toDay(date));
}

/** Whether two dates fall on the same calendar day in Sri Lanka. */
export function isSameDay(a: Date, b: Date): boolean {
  return toDay(a) === toDay(b);
}

function addDays(date: Date, days: number): Date {
  return new Date(toDay(date) + days * DAY_MS);
}

/**
 * The person's arrival date from the Division ER booking details: an
 * employee's is on Employee.arrivalDateTime, a dependant's on their own visa
 * immigration arrivalDateTime.
 */
export function recordArrivalDate(
  vi: { relationWithCandidate: string | null; arrivalDateTime: Date | null },
  employeeArrivalDateTime: Date | null,
): Date | null {
  return vi.relationWithCandidate === "SELF" ? employeeArrivalDateTime : vi.arrivalDateTime;
}

/**
 * The date the person had to be submitted to DIE by: arrival + 30 days for
 * RV, the expiring RV's expiry for RRV, the 6-month RV's expiry for
 * BALANCE_PERIOD. Null if the needed date is missing.
 */
export function penaltyDeadline(
  penaltyType: VisaPenaltyTypeValue,
  arrivalDate: Date | null,
  visaExpiryDate: Date | null,
): Date | null {
  if (penaltyType === "RV") return arrivalDate ? addDays(arrivalDate, LE_VALIDITY_DAYS) : null;
  return visaExpiryDate ? new Date(toDay(visaExpiryDate)) : null;
}

export function penaltyAmountForOverdueDays(overdueDays: number): number {
  if (overdueDays <= PENALTY_GRACE_DAYS) return 0;
  if (overdueDays <= PENALTY_TIER_1_MAX_DAYS) return PENALTY_TIER_1_AMOUNT;
  return PENALTY_TIER_2_AMOUNT;
}

/** Returns null when a date needed for this penalty type is missing. */
export function evaluateVisaPenalty(input: VisaPenaltyInput): VisaPenaltyResult | null {
  let visaExpiryDate: Date;
  if (input.penaltyType === "RV") {
    if (!input.arrivalDate) return null;
    visaExpiryDate = addDays(input.arrivalDate, LE_VALIDITY_DAYS);
  } else {
    if (!input.currentRvExpiryDate) return null;
    visaExpiryDate = new Date(toDay(input.currentRvExpiryDate));
  }

  const expiryDay = toDay(visaExpiryDate);
  const overdueDays = Math.max(
    0,
    Math.round((toDay(input.passportDieSubmissionDate) - expiryDay) / DAY_MS),
  );
  const penaltyAmount = penaltyAmountForOverdueDays(overdueDays);

  let suggestedWaiverReason: VisaPenaltyWaiverReasonValue | null = null;
  if (
    penaltyAmount > 0 &&
    input.passportAcknowledgementDate &&
    toDay(input.passportAcknowledgementDate) <= expiryDay
  ) {
    suggestedWaiverReason = "VISA_TEAM_DELAY";
  }

  return { visaExpiryDate, overdueDays, penaltyAmount, suggestedWaiverReason };
}
