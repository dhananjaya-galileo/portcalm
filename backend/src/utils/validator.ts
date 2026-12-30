export function isValidProbationDays(value: string): boolean {
  const days = Number(value);
  return Number.isFinite(days) && days >= 0 && days <= 365;
}

export function isContractEndDateWithinMax(
  commencementDate: Date,
  contractEndDate: Date,
  maxMonths = 48,
): boolean {
  const maxDate = new Date(commencementDate);
  maxDate.setMonth(maxDate.getMonth() + maxMonths);
  return contractEndDate <= maxDate;
}
