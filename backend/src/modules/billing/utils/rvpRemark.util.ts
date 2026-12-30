// Resident Visa Processing (RVP) billing report: "Remark" and "Visa Duration" columns.
// Mirrors client/src/utils/rvpRemark.ts so the report snapshot saved to the audit log
// (backend/src/modules/billing/services/billing.service.ts#generateReports) matches
// what the live report page renders.

interface SelfVisaForRemark {
  residenceVisaApplicationType?: string | null;
  landingEndorsementIssuedDate?: Date | string | null;
  landingEndorsementReissuedDate?: Date | string | null;
  residenceVisaValidityPeriod?: string | null;
}

const DURATION_UNIT_NAMES: Record<string, [string, string]> = {
  Y: ["Year", "Years"],
  M: ["Month", "Months"],
  D: ["Day", "Days"],
};

// residenceVisaValidityPeriod is stored as tokens like "1Y 6M" — expand to "1 Year 6 Months".
export function formatVisaDuration(period?: string | null): string {
  if (!period) return "—";
  const matches = period.match(/(\d+)\s*([YMD])/gi);
  if (!matches) return period;
  return matches
    .map((token) => {
      const m = token.match(/(\d+)\s*([YMD])/i);
      if (!m) return token;
      const n = Number(m[1]);
      const [singular, plural] = DURATION_UNIT_NAMES[m[2].toUpperCase()];
      return `${n} ${n === 1 ? singular : plural}`;
    })
    .join(" ");
}

export function toUTCDateOnly(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

// The RV record the RVP charge was raised for (current visa or a renewal-history row) —
// resolved server-side by utils/rvBilledRecord.util.ts and attached to the transaction.
interface BilledRvForReport {
  residenceVisaApplicationType: string | null;
  residenceVisaValidityPeriod: string | null;
}

// "Visa Duration": validity period of the billed RV record. Falls back to the current visa
// when no record matched (e.g. a manually created transaction). Left blank when the person
// was charged a balance-period penalty in this period.
export function getVisaDuration(
  billedRv: BilledRvForReport | null | undefined,
  visa: { residenceVisaValidityPeriod?: string | null } | null | undefined,
  penalties?: { penaltyType: string }[] | null,
): string {
  if (penalties?.some((p) => p.penaltyType === "BALANCE_PERIOD")) return "";
  return formatVisaDuration(billedRv ? billedRv.residenceVisaValidityPeriod : visa?.residenceVisaValidityPeriod);
}

interface EntityForReportDoj {
  isExpat?: boolean | null;
  joiningDate?: Date | string | null;
  commencementDate?: Date | string | null;
  groupDateOfJoin?: Date | string | null;
  internalTransfers?: { groupDateOfJoin: Date | string | null }[];
}

interface VisaForReportDoj {
  healthCheckPassedDate?: Date | string | null;
  healthCheckHistories?: { healthCheckPassedDate: Date | string | null }[];
}

// Report "DOJ" column date per billing category:
// - RVP / HRM: joining date, or group date of join for internal transfers.
// - ONB: same as RVP / HRM for locals; health-check-passed date for expats (oldest history
//   record first).
// - Others: commencement date.
// HRM/ONB mirror rules/hrManagementFee.service.ts and rules/onboarding.service.ts.
export function getReportDojDate(
  category: string,
  entity: EntityForReportDoj | null | undefined,
  selfVisa: VisaForReportDoj | undefined,
): Date | string | null | undefined {
  const joinDate = entity?.joiningDate ?? entity?.commencementDate;
  // Internal transfers are billed off their original groupDateOfJoin (oldest transfer record).
  const billedJoinDate = entity?.internalTransfers?.length
    ? entity.internalTransfers[0].groupDateOfJoin ?? entity.groupDateOfJoin ?? joinDate
    : joinDate;
  if (category === "RVP" || category === "HRM") return billedJoinDate;
  if (category === "ONB") {
    return entity?.isExpat
      ? selfVisa?.healthCheckHistories?.[0]?.healthCheckPassedDate ?? selfVisa?.healthCheckPassedDate
      : billedJoinDate;
  }
  return entity?.commencementDate;
}

export function formatReportDate(date: Date | string | null | undefined): string {
  if (!date) return "";
  return new Date(date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

// Visa penalty charged in the transaction's billing period (billing.service.ts#enrichTransactions).
export interface PenaltyForRemark {
  penaltyType: "RV" | "RRV" | "BALANCE_PERIOD";
  penaltyAmount: number;
}

// - "RV Renewal": the billed resident visa (current or previous record) is an extension.
// - "LE + RV": the landing endorsement was issued in the same billing period as the RV.
// - "LE Charged": the landing endorsement was already billed in an earlier period.
// With charged penalties: "<remark> + $ 500 Penalty" ("Visa Renewal + ..." for renewals),
// or "$ 500 Penalty Only" when the only penalty is a balance-period one.
export function getRvpRemark(
  selfVisa: SelfVisaForRemark | undefined,
  periodStart: string | Date,
  periodEnd: string | Date,
  billedRv?: BilledRvForReport | null,
  penalties?: PenaltyForRemark[] | null,
): string {
  if (!selfVisa) return "—";
  const remark = getBaseRvpRemark(selfVisa, periodStart, periodEnd, billedRv);
  if (!penalties?.length) return remark;

  const total = penalties.reduce((sum, p) => sum + p.penaltyAmount, 0);
  const amount = `$ ${total.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  if (penalties.every((p) => p.penaltyType === "BALANCE_PERIOD")) return `${amount} Penalty Only`;
  return `${remark === "RV Renewal" ? "Visa Renewal" : remark} + ${amount} Penalty`;
}

function getBaseRvpRemark(
  selfVisa: SelfVisaForRemark,
  periodStart: string | Date,
  periodEnd: string | Date,
  billedRv?: BilledRvForReport | null,
): string {
  // LE dates aren't kept per renewal-history row, so only the application type follows the billed record.
  const applicationType = billedRv ? billedRv.residenceVisaApplicationType : selfVisa.residenceVisaApplicationType;
  if (applicationType === "EXTENSION") return "RV Renewal";

  const leDateRaw = selfVisa.landingEndorsementReissuedDate ?? selfVisa.landingEndorsementIssuedDate;
  if (!leDateRaw) return "LE Charged";

  const leDate = toUTCDateOnly(new Date(leDateRaw));
  const start = toUTCDateOnly(new Date(periodStart));
  const end = toUTCDateOnly(new Date(periodEnd));

  return leDate >= start && leDate <= end ? "LE + RV" : "LE Charged";
}
