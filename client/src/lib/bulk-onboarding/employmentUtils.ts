import type { BulkCandidateParsedRow } from "@/api/onboarding-division/bulkCandidates";

export const PROBATION_PERIOD_OPTIONS = [
  { value: "90", label: "3 Months (90 days)" },
  { value: "180", label: "6 Months (180 days)" },
  { value: "270", label: "9 Months (270 days)" },
] as const;

export const CONTRACT_PERIOD_OPTIONS = [
  { value: "6", label: "6 Months", localOnly: true },
  { value: "12", label: "1 Year", localOnly: false },
  { value: "24", label: "2 Years", localOnly: false },
  { value: "36", label: "3 Years", localOnly: false },
  { value: "48", label: "4 Years", localOnly: false },
] as const;

export function parseAgreementValidityYears(
  period?: string | null,
): number | null {
  if (!period?.trim()) return null;
  const years = Number(period.trim());
  if (!Number.isInteger(years) || years < 1 || years > 4) return null;
  return years;
}

export function getContractPeriodOptions(
  employeeType: string,
  agreementValidityPeriod?: string | null,
) {
  const isLocal = employeeType.toLowerCase() === "local";
  const maxYears = parseAgreementValidityYears(agreementValidityPeriod);

  return CONTRACT_PERIOD_OPTIONS.filter((o) => {
    if (o.localOnly && !isLocal) return false;
    if (maxYears == null) return true;

    const months = Number(o.value);
    if (months < 12) return false;
    return months <= maxYears * 12;
  });
}

/**
 * Infers which contract-period bucket (6/12/24/36/48 months) a stored
 * commencementDate/contractEndDate pair was originally derived from. Returns
 * "" when the gap doesn't land in any bucket.
 */
export function inferContractPeriodFromDates(
  commencementDate?: string | null,
  contractEndDate?: string | null,
): string {
  if (!commencementDate || !contractEndDate) return "";
  const start = new Date(commencementDate);
  const end = new Date(contractEndDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return "";

  const monthsDiff =
    (end.getFullYear() - start.getFullYear()) * 12 +
    (end.getMonth() - start.getMonth());

  if (monthsDiff >= 45) return "48";
  if (monthsDiff >= 33) return "36";
  if (monthsDiff >= 21) return "24";
  if (monthsDiff >= 9) return "12";
  if (monthsDiff >= 3) return "6";
  return "";
}

export function calculateContractEndDate(
  commencementDate: string,
  contractPeriod: string,
): string | null {
  if (!commencementDate?.trim() || !contractPeriod?.trim()) return null;
  const commencement = new Date(commencementDate.trim());
  if (Number.isNaN(commencement.getTime())) return null;

  const endDate = new Date(commencement);
  switch (contractPeriod) {
    case "6":
      endDate.setMonth(endDate.getMonth() + 6);
      break;
    case "12":
      endDate.setFullYear(endDate.getFullYear() + 1);
      break;
    case "24":
      endDate.setFullYear(endDate.getFullYear() + 2);
      break;
    case "36":
      endDate.setFullYear(endDate.getFullYear() + 3);
      break;
    case "48":
      endDate.setFullYear(endDate.getFullYear() + 4);
      break;
    default:
      return null;
  }

  return endDate.toISOString().split("T")[0] ?? null;
}

export const PASSPORT_MIN_VALIDITY_MONTHS = 18;

/** Passport must remain valid for at least 18 months from today. */
export function isPassportExpiryValid(expiryDate: string): boolean {
  const expiry = new Date(expiryDate);
  if (Number.isNaN(expiry.getTime())) return false;
  expiry.setHours(0, 0, 0, 0);

  const minExpiry = new Date();
  minExpiry.setMonth(minExpiry.getMonth() + PASSPORT_MIN_VALIDITY_MONTHS);
  minExpiry.setHours(0, 0, 0, 0);

  return expiry >= minExpiry;
}

export function normalizeProbationPeriod(raw: string): string {
  const trimmed = normalizeLookupText(raw);
  if (!trimmed) return "";
  if (["90", "180", "270"].includes(trimmed)) return trimmed;
  const num = Number(trimmed.replace(/[^\d]/g, ""));
  if (num === 90 || num === 180 || num === 270) return String(num);
  const lower = trimmed.toLowerCase();
  if (lower.includes("90") || lower.includes("3 month")) return "90";
  if (lower.includes("180") || lower.includes("6 month")) return "180";
  if (lower.includes("270") || lower.includes("9 month")) return "270";
  return trimmed;
}

function normalizeLookupText(value: string): string {
  return value
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function getEmployeeTypeFromRow(row: BulkCandidateParsedRow): "Local" | "Expat" {
  const et = row.fields.find((f) => f.key === "employeeType")?.value;
  if (et != null && String(et).trim()) {
    return String(et).toLowerCase() === "expat" ? "Expat" : "Local";
  }
  return row.payload.isExpat ? "Expat" : "Local";
}
