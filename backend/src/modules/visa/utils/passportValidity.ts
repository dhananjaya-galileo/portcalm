export type PassportValidityRules = Record<1 | 2 | 3 | 4, number>;

/**
 * Length of a residence visa in whole years (1-4): from its validity period
 * ("1Y", "2Y 0M", "24M"...), else from its issue and expiry dates.
 * Null when it cannot be told.
 */
export function visaPeriodYears(vi: {
  residenceVisaValidityPeriod?: string | null;
  residenceVisaIssuedDate?: Date | null;
  residenceVisaExpiryDate?: Date | null;
} | null | undefined): 1 | 2 | 3 | 4 | null {
  if (!vi) return null;
  let months: number | null = null;

  const tokens = [...(vi.residenceVisaValidityPeriod ?? "").matchAll(/(\d+)\s*([a-z]+)/gi)];
  if (tokens.length) {
    months = tokens.reduce((sum, [, amount, unit]) => {
      const u = unit[0].toUpperCase();
      return sum + (u === "Y" ? Number(amount) * 12 : u === "M" ? Number(amount) : 0);
    }, 0);
  } else if (vi.residenceVisaIssuedDate && vi.residenceVisaExpiryDate) {
    const s = new Date(vi.residenceVisaIssuedDate);
    const e = new Date(vi.residenceVisaExpiryDate);
    months = (e.getFullYear() - s.getFullYear()) * 12 + (e.getMonth() - s.getMonth());
  }
  if (!months || months <= 0) return null;

  const years = Math.round(months / 12);
  if (years < 1) return 1;
  return (years > 4 ? 4 : years) as 1 | 2 | 3 | 4;
}

/**
 * Minimum passport validity (months) for a visa of the given length.
 * Unknown length uses the 1-year rule (the previous fixed 18-month check).
 */
export function requiredPassportValidityMonths(
  rules: PassportValidityRules,
  years: 1 | 2 | 3 | 4 | null,
): number {
  return rules[years ?? 1];
}

/**
 * Why the passport does not cover a renewal of the given length, or null when
 * it does. Required validity = rule for the REQUESTED years (years x 12 + 6 by
 * default), counted from `now`.
 */
export function passportValidityShortfallReason(
  passportExpiry: Date | null | undefined,
  now: Date,
  rules: PassportValidityRules,
  years: 1 | 2 | 3 | 4,
): string | null {
  if (!passportExpiry) return "Passport expiry date not found for this employee";
  const months = requiredPassportValidityMonths(rules, years);
  const minimum = new Date(now);
  minimum.setMonth(minimum.getMonth() + months);
  if (new Date(passportExpiry) < minimum) {
    return `Passport must be valid for ${months} months for a ${years}-year renewal`;
  }
  return null;
}

/** Last day the passport still has the required validity left. */
export function passportValidityDeadline(passportExpiry: Date, requiredMonths: number): Date {
  const d = new Date(passportExpiry);
  d.setMonth(d.getMonth() - requiredMonths);
  return d;
}
