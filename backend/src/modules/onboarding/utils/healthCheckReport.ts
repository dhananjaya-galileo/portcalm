/**
 * Health check (HCU) stages for the Client Service "Health Checks" report.
 *
 * Booking flow (see VisaTeamService): Division ER proposes an appointment
 * date + times → Visa Team confirms a slot (hcuAppointmentConfirm /
 * hcuBookedAppointmentTime) or flags the slot as not available → the result
 * is recorded as healthCheckResultStatus (COMPLETED / APPROVED = passed,
 * REJECTED = failed) with healthCheckPassedDate.
 *
 * Stages are flags: TO_BE_CONDUCTED covers every HC not yet done, and the
 * booking stages below it break that total down.
 */
export const HEALTH_CHECK_STAGES = [
  "TO_BE_CONDUCTED",
  "AWAITING_BOOKING",
  "SLOT_NOT_AVAILABLE",
  "BOOKED_FORWARD",
  "OVERDUE",
  "COMPLETED",
  "FAILED",
] as const;

export type HealthCheckStage = (typeof HEALTH_CHECK_STAGES)[number];

export const HEALTH_CHECK_STAGE_LABELS: Record<HealthCheckStage, string> = {
  TO_BE_CONDUCTED: "To Be Conducted",
  AWAITING_BOOKING: "Awaiting Slot Booking",
  SLOT_NOT_AVAILABLE: "Slot Not Available",
  BOOKED_FORWARD: "Booked Forward",
  OVERDUE: "Appointment Passed – Result Pending",
  COMPLETED: "Completed",
  FAILED: "Failed",
};

export const HEALTH_CHECK_TYPES = ["NEW", "RENEWAL", "DEPENDENT"] as const;
export type HealthCheckType = (typeof HEALTH_CHECK_TYPES)[number];

export const HEALTH_CHECK_TYPE_LABELS: Record<HealthCheckType, string> = {
  NEW: "New",
  RENEWAL: "Renewal",
  DEPENDENT: "Dependent",
};

const DAY_MS = 24 * 60 * 60 * 1000;

export interface HealthCheckInput {
  isDependent: boolean;
  /** HCU purpose of the main applicant (ONBOARDING → NEW, RENEWAL → RENEWAL). */
  purpose: "NEW" | "RENEWAL";
  appointmentDate: Date | null;
  bookingConfirmed: boolean;
  /**
   * Row is on the Division ER "LE Arrival & HCU" → "Not Available" tab
   * (Visa Team flagged the proposed slot). Drives SLOT_NOT_AVAILABLE
   * independent of any recorded result so both screens show the same count.
   */
  slotNotAvailable: boolean;
  /**
   * Row is pending on the Visa Team "HCU Booking Confirmation" page (arrival +
   * HC date/time filled by Division ER, slot not yet confirmed). Drives
   * AWAITING_BOOKING so both screens show the same count.
   */
  awaitingSlotConfirm: boolean;
  resultStatus: string | null;
  passedDate: Date | null;
  now: Date;
}

export interface HealthCheckResult {
  stages: HealthCheckStage[];
  type: HealthCheckType;
  /** Date the HC is counted on in daily / monthly views. */
  hcDate: Date | null;
  /** Days past the appointment with no result; null when not overdue. */
  overdueDays: number | null;
}

/** Same default timezone the admin reports use. */
export const REPORT_TIMEZONE = "Asia/Colombo";

const dayKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: REPORT_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Calendar day (YYYY-MM-DD) of a timestamp in the report timezone. */
export function toDayKey(d: Date): string {
  return dayKeyFormatter.format(d);
}

function daysBetween(fromKey: string, toKey: string) {
  return Math.round(
    (Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)) / DAY_MS,
  );
}

export function classifyHealthCheck(input: HealthCheckInput): HealthCheckResult {
  const stages: HealthCheckStage[] = [];
  const todayKey = toDayKey(input.now);

  const failed = input.resultStatus === "REJECTED";
  const completed =
    !failed &&
    (input.resultStatus === "COMPLETED" ||
      input.resultStatus === "APPROVED" ||
      !!input.passedDate);

  let overdueDays: number | null = null;

  // Mirrors the HCU Booking Confirmation "Pending" tab, independent of result.
  if (input.awaitingSlotConfirm) stages.push("AWAITING_BOOKING");
  // Mirrors the Division ER LE Arrival & HCU "Not Available" tab, independent of result.
  if (input.slotNotAvailable) stages.push("SLOT_NOT_AVAILABLE");

  if (failed) stages.push("FAILED");
  else if (completed) stages.push("COMPLETED");
  else {
    stages.push("TO_BE_CONDUCTED");

    if (input.appointmentDate) {
      const apptKey = toDayKey(input.appointmentDate);
      if (apptKey < todayKey) {
        stages.push("OVERDUE");
        overdueDays = daysBetween(apptKey, todayKey);
      } else if (input.bookingConfirmed) {
        stages.push("BOOKED_FORWARD");
      }
    }
  }

  return {
    stages,
    type: input.isDependent ? "DEPENDENT" : input.purpose,
    hcDate: completed || failed ? (input.passedDate ?? input.appointmentDate) : input.appointmentDate,
    overdueDays,
  };
}
