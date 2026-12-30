// Single source of truth for which visa date fields RV billing is allowed to key off.
// To add a new field: add the physical column to EmployeeVisaImmigration (schema.prisma +
// migration), then add one entry here — nothing else in the billing engine needs to change.
//
// Each resolver also accepts an EmployeePreviousResidenceVisa record (issuedDate /
// visaPaymentDate) so RVP can check renewal history, not just the current visa.
export const RV_BILLING_DATE_FIELDS = {
  RV_ISSUE_DATE: (visa: any) => visa.residenceVisaIssuedDate ?? visa.issuedDate ?? null,
  RV_PAYMENT_DATE: (visa: any) => visa.residenceVisaPaymentDate ?? visa.visaPaymentDate ?? null,
} as const;

export type RvBillingDateFieldKey = keyof typeof RV_BILLING_DATE_FIELDS;
export const RV_BILLING_DATE_FIELD_KEYS = Object.keys(RV_BILLING_DATE_FIELDS) as RvBillingDateFieldKey[];
export const DEFAULT_RV_BILLING_DATE_FIELD: RvBillingDateFieldKey = "RV_PAYMENT_DATE";
