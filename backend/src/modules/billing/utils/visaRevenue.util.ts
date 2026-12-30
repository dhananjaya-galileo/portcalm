// Visa Revenue Report headcount rules (billing.service.ts#countVisaRevenue).

export type VisaRevenueYears = 1 | 2 | 3;

export interface VisaRevenueByYear {
  oneYear: number;
  twoYears: number;
  threeYears: number;
}

export interface VisaRevenueCounts {
  residentVisa: VisaRevenueByYear; // first issuance
  rrv: VisaRevenueByYear; // renewal (EXTENSION)
  residentVisaTotal: number; // RV + RRV, 1 to 3 years
  penalty: number; // people charged any penalty in the period
  landingEndorsement: number; // LE billed, entry type LE
  entryVisa: number; // LE billed, entry type ENTRY_VISA or POEA
}

export const emptyVisaRevenueCounts = (): VisaRevenueCounts => ({
  residentVisa: { oneYear: 0, twoYears: 0, threeYears: 0 },
  rrv: { oneYear: 0, twoYears: 0, threeYears: 0 },
  residentVisaTotal: 0,
  penalty: 0,
  landingEndorsement: 0,
  entryVisa: 0,
});

const addByYear = (a: VisaRevenueByYear, b: VisaRevenueByYear): VisaRevenueByYear => ({
  oneYear: a.oneYear + b.oneYear,
  twoYears: a.twoYears + b.twoYears,
  threeYears: a.threeYears + b.threeYears,
});

export const addVisaRevenueCounts = (a: VisaRevenueCounts, b: VisaRevenueCounts): VisaRevenueCounts => ({
  residentVisa: addByYear(a.residentVisa, b.residentVisa),
  rrv: addByYear(a.rrv, b.rrv),
  residentVisaTotal: a.residentVisaTotal + b.residentVisaTotal,
  penalty: a.penalty + b.penalty,
  landingEndorsement: a.landingEndorsement + b.landingEndorsement,
  entryVisa: a.entryVisa + b.entryVisa,
});

export const hasVisaRevenue = (c: VisaRevenueCounts) =>
  c.residentVisaTotal + c.penalty + c.landingEndorsement + c.entryVisa > 0;

const BY_YEAR_KEY: Record<VisaRevenueYears, keyof VisaRevenueByYear> = {
  1: "oneYear",
  2: "twoYears",
  3: "threeYears",
};

export const visaRevenueYearKey = (years: VisaRevenueYears) => BY_YEAR_KEY[years];

/**
 * Whole years of an RV validity period, when it is exactly 1, 2 or 3 years — the only RVs the
 * report counts. The period is stored as text ("1 Year", "2Y", "24 Months"); anything with a
 * remainder ("1Y 6M") or outside 1 to 3 years ("6 Months", "5 Years") gives null.
 */
export function rvValidityYears(period?: string | null): VisaRevenueYears | null {
  if (!period) return null;
  const tokens = [...period.matchAll(/(\d+)\s*([a-z]+)/gi)];
  if (tokens.length !== 1) return null;
  const [, amount, unit] = tokens[0];
  const n = Number(amount);
  const u = unit[0].toUpperCase();
  const years = u === "Y" ? n : u === "M" && n % 12 === 0 ? n / 12 : null;
  return years === 1 || years === 2 || years === 3 ? years : null;
}

/** Entry Visa and POEA arrivals count under EV; LE (or no entry type) counts under LE. */
export function isEntryVisaArrival(entryType?: string | null): boolean {
  return entryType === "ENTRY_VISA" || entryType === "POEA";
}
