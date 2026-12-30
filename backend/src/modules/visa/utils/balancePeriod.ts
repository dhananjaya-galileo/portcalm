/**
 * Balance period (SIS clearance) restamping. Pakistani, Bangladeshi and
 * Turkish staff first get a 6-month RV; once DIE receives the SIS clearance
 * from the Defence Ministry the balance period is stamped. Who needs it is
 * chosen when the RV stamp is uploaded (balancePeriodStatus REQUIRED), not
 * worked out from the nationality.
 */

/** Employees who have left: their balance period is no longer followed up. */
export const BALANCE_PERIOD_EXCLUDED_EMPLOYMENT_STATUSES = [
  "RESIGNED",
  "TERMINATED",
  "DISCONTINUED",
] as const;

export function isBalancePeriodEmployeeActive(employee: {
  isDeleted: boolean;
  employmentStatus: string;
  activeCarder?: boolean | null;
}): boolean {
  return (
    !employee.isDeleted &&
    employee.activeCarder === true &&
    !(BALANCE_PERIOD_EXCLUDED_EMPLOYMENT_STATUSES as readonly string[]).includes(employee.employmentStatus)
  );
}

/** Reminders while the balance period is pending, by time left to the 6-month RV expiry. */
export const BALANCE_PERIOD_REMINDERS = [
  { key: "3_MONTHS", label: "3 Months", months: 3 },
  { key: "6_WEEKS", label: "6 Weeks", days: 42 },
  { key: "4_WEEKS", label: "4 Weeks", days: 28 },
] as const;

export type BalancePeriodReminderKey = (typeof BALANCE_PERIOD_REMINDERS)[number]["key"];

/** The Upcoming tab lists RVs expiring within this many months (and overdue ones). */
export const BALANCE_PERIOD_UPCOMING_MONTHS = 3;

/**
 * RV validity as stored in residenceVisaValidityPeriod: "1Y 6M 2D" tokens,
 * the same format the employee edit screen writes.
 */
export function formatValidityPeriod(issued: Date, expiry: Date): string {
  let y = expiry.getUTCFullYear() - issued.getUTCFullYear();
  let m = expiry.getUTCMonth() - issued.getUTCMonth();
  let d = expiry.getUTCDate() - issued.getUTCDate();
  if (d < 0) {
    m -= 1;
    d += new Date(Date.UTC(expiry.getUTCFullYear(), expiry.getUTCMonth(), 0)).getUTCDate();
  }
  if (m < 0) {
    y -= 1;
    m += 12;
  }
  return [y > 0 ? `${y}Y` : "", m > 0 ? `${m}M` : "", d > 0 ? `${d}D` : ""].filter(Boolean).join(" ");
}
