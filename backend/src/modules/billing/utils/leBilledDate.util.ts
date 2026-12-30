function toUTCDateOnly(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

// Single matching rule shared by the LEP billing rule (rules/landingEndorsement.service.ts) and
// the LEP report, so the report shows the LE date that was actually charged: check the current
// visa's landingEndorsementIssuedDate first, then its re-endorsement history (leHistories — the
// current date gets overwritten on re-endorsement); first date within the period wins.
export function findBilledLeDate(visa: any, startDate: Date | string, endDate: Date | string): Date | null {
  if (!visa) return null;
  const start = toUTCDateOnly(new Date(startDate));
  const end = toUTCDateOnly(new Date(endDate));

  const leDates: (Date | null)[] = [
    visa.landingEndorsementIssuedDate,
    ...((visa.leHistories ?? []) as { leIssueDate: Date | null }[]).map((h) => h.leIssueDate),
  ];

  for (const leDate of leDates) {
    if (!leDate) continue;
    const leDateUTC = toUTCDateOnly(new Date(leDate));
    if (leDateUTC >= start && leDateUTC <= end) return new Date(leDate);
  }
  return null;
}
