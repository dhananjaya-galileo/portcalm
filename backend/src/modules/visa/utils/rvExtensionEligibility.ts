const DAY_MS = 1000 * 60 * 60 * 24;
const DEFAULT_MIN_PASSPORT_VALIDITY_MONTHS = 18;

/**
 * Why an employee can't request an RV extension yet, or null when they can.
 * Shared by the single eligibility check and the renewal tracker so both agree.
 * windowWeeks = 0 means no RV-expiry restriction.
 * minPassportValidityMonths comes from the configured rule for the visa
 * length (System Config); defaults to 18 months.
 */
export function getRvExtensionIneligibilityReason(input: {
  now: Date;
  contractEndDate: Date | null;
  rvExpiryDate: Date | null;
  passportExpiryDate: Date | null;
  windowWeeks: number;
  minPassportValidityMonths?: number;
}): string | null {
  const { now, contractEndDate, rvExpiryDate, passportExpiryDate, windowWeeks } = input;
  const minMonths = input.minPassportValidityMonths ?? DEFAULT_MIN_PASSPORT_VALIDITY_MONTHS;

  if (!contractEndDate) return "Contract end date not set for this employee";
  if (contractEndDate.getTime() < now.getTime()) {
    return "Contract has already ended for this employee";
  }

  // An extension can be requested only within the last N weeks before the RV
  // expires (expired RVs included).
  if (windowWeeks > 0) {
    if (!rvExpiryDate) return "Residence visa expiry date not found for this employee";
    const daysToRvExpiry = (new Date(rvExpiryDate).getTime() - now.getTime()) / DAY_MS;
    if (daysToRvExpiry > windowWeeks * 7) {
      return `Employee is not applicable for RV extension yet (residence visa expires more than ${windowWeeks} week${windowWeeks === 1 ? "" : "s"} from now)`;
    }
  }

  if (!passportExpiryDate) return "Passport expiry date not found for this employee";
  const minimumPassportValidity = new Date(now);
  minimumPassportValidity.setMonth(minimumPassportValidity.getMonth() + minMonths);
  if (new Date(passportExpiryDate) < minimumPassportValidity) {
    return `Passport validity should be minimum ${minMonths} months at the time of visa renewal request`;
  }

  return null;
}
