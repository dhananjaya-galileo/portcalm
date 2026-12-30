import { RV_BILLING_DATE_FIELDS, RvBillingDateFieldKey, DEFAULT_RV_BILLING_DATE_FIELD } from "../config/rvBillingDateFields.config";

// The RV record an RVP charge was raised for — the current EmployeeVisaImmigration, or one
// of its EmployeePreviousResidenceVisa history rows (the current record's fields get
// overwritten on renewal, so past periods can only be matched via history).
export interface BilledRvRecord {
  source: "CURRENT" | "PREVIOUS";
  residenceVisaApplicationType: string | null;
  residenceVisaValidityPeriod: string | null;
}

function toUTCDateOnly(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

// Single matching rule shared by the RVP billing rule (rules/residentVisa.service.ts) and the
// RVP report, so the report always describes the RV that was actually charged: check the
// current visa first, then its renewal history; first record whose configured RV date falls
// within the period wins.
export function findBilledRvRecord(
  visa: any,
  startDate: Date | string,
  endDate: Date | string,
  rvDateField: RvBillingDateFieldKey = DEFAULT_RV_BILLING_DATE_FIELD,
): BilledRvRecord | null {
  if (!visa) return null;
  const resolveDate = RV_BILLING_DATE_FIELDS[rvDateField] ?? RV_BILLING_DATE_FIELDS[DEFAULT_RV_BILLING_DATE_FIELD];
  const start = toUTCDateOnly(new Date(startDate));
  const end = toUTCDateOnly(new Date(endDate));

  const records: { record: any; source: BilledRvRecord["source"] }[] = [
    { record: visa, source: "CURRENT" },
    ...((visa.previousResidenceVisas ?? []) as any[]).map((record) => ({ record, source: "PREVIOUS" as const })),
  ];

  for (const { record, source } of records) {
    const rvDate: Date | null = resolveDate(record);
    if (!rvDate) continue;
    const rvDateUTC = toUTCDateOnly(new Date(rvDate));
    if (rvDateUTC < start || rvDateUTC > end) continue;
    return {
      source,
      residenceVisaApplicationType: record.residenceVisaApplicationType ?? null,
      residenceVisaValidityPeriod: record.residenceVisaValidityPeriod ?? null,
    };
  }
  return null;
}
