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

export function getAllowedContractPeriodValues(
  employeeType: string,
  agreementValidityPeriod?: string | null,
): string[] {
  return getContractPeriodOptions(employeeType, agreementValidityPeriod).map(
    (o) => o.value,
  );
}
