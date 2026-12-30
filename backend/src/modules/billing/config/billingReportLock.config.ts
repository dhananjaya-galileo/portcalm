import { BillingReportStatus } from "../../../../prisma/generated/prisma/client";

// Once a BillingReport is APPROVED, it — and the BillingTransaction rows that feed it —
// are frozen. Regenerating billing for that period must never move numbers out from
// under a signed-off report. Every other status (DRAFT, SUBMITTED, IN_PROGRESS, REJECTED)
// is still open to being recomputed.
export const LOCKED_REPORT_STATUSES: BillingReportStatus[] = [BillingReportStatus.APPROVED];

export function reportCategoryKey(subdivisionCode: string, billingCategory: string): string {
  return `${subdivisionCode}::${billingCategory}`;
}
