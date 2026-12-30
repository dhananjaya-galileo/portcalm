// Shared RVP billing-report row builders — used by every role's billing-period reports
// page (super-admin, payroll, and the shared BillingPeriodReportsPage component) so the
// "self" and "dependent" row shape/logic can't drift between duplicated page copies.
//
// Employees and dependents are separate BillingTransaction rows (see
// backend/src/modules/billing/services/billingEngine.service.ts) — each already
// eligible for the period independently, so these builders just format rows,
// they don't decide who belongs in the report.
import type { ExportRow } from "@/app/(dashboard)/super-admin/billing-periods/billingExport";
import type { BillingTransaction } from "@/api/super-admin";
import { getRvpRemark, getVisaDuration } from "@/utils/rvpRemark";
import { formatDateDMY, formatDateShort } from "@/utils/date-format";

export type BillingVisaEntry = NonNullable<BillingTransaction["dependent"]>;

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

// Report date display per billing category: HRM/ONB use "DD-MM-YYYY", others "DD Mon YYYY".
export function formatReportDate(category: string, iso: string): string {
  return category === "HRM" || category === "ONB" ? formatDateDMY(iso) : formatDateShort(iso);
}

type BillingEntityRecord = NonNullable<BillingTransaction["employee"]>;

// Report "DOJ" column date per billing category:
// - RVP / HRM: joining date, or group date of join for internal transfers.
// - ONB: same as RVP / HRM for locals; health-check-passed date for expats (oldest history
//   record first).
// - Others: commencement date.
// HRM/ONB mirror the backend HRM/ONB billing rules.
export function getReportDojDate(
  category: string,
  entity: BillingEntityRecord | null | undefined,
  selfVisa: BillingEntityRecord["visaImmigration"][number] | undefined,
): string | null | undefined {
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

export function buildRvpSelfRow(tx: BillingTransaction, no: number, periodStart: string, periodEnd: string, category = "RVP"): ExportRow {
  const entity = tx.candidate ?? tx.employee;
  const selfVisa = entity?.visaImmigration?.find((v) => v.relationWithCandidate === "SELF") ?? entity?.visaImmigration?.[0];
  const leDate = tx.billedLeDate ?? selfVisa?.landingEndorsementReissuedDate ?? selfVisa?.landingEndorsementIssuedDate;
  const dojDate = getReportDojDate(category, entity, selfVisa);
  return {
    no, epf: entity?.employeeNo ?? "", name: entity?.fullName ?? "",
    nicOrPassport: entity?.nicOrPassport ?? "",
    doj: dojDate ? formatReportDate(category, dojDate) : "",
    leIssuedDate: leDate ? formatDate(leDate) : "",
    expatOrLocal: entity?.isExpat ? "Expat" : "Local",
    remark: getRvpRemark(selfVisa, periodStart, periodEnd, tx.billedRv, tx.penalties),
    visaDuration: getVisaDuration(tx.billedRv, selfVisa, tx.penalties),
  };
}

// Dependents (SPOUSE/CHILDREN/DEPENDENT) have their own visa-stamp record but no EPF/DOJ of their own —
// the RVP report template labels those columns "Dependent" rather than leaving them blank.
export function buildRvpDependentRow(tx: BillingTransaction, visa: BillingVisaEntry, no: number, periodStart: string, periodEnd: string): ExportRow {
  const leDate = tx.billedLeDate ?? visa.landingEndorsementReissuedDate ?? visa.landingEndorsementIssuedDate;
  return {
    no, epf: "Dependent", name: visa.passportFullName ?? "",
    nicOrPassport: visa.passportNumber ?? "",
    doj: "Dependent",
    leIssuedDate: leDate ? formatDate(leDate) : "",
    remark: getRvpRemark(visa, periodStart, periodEnd, tx.billedRv, tx.penalties),
    visaDuration: getVisaDuration(tx.billedRv, visa, tx.penalties),
  };
}

// Formats an already-fetched, already-filtered list of employee (SELF) transactions.
export function buildEmployeeRows(transactions: BillingTransaction[], periodStart: string, periodEnd: string, category = "RVP"): ExportRow[] {
  return transactions.map((tx, idx) => buildRvpSelfRow(tx, idx + 1, periodStart, periodEnd, category));
}

// Formats an already-fetched, already-filtered list of dependent transactions
// (each tx.dependent is guaranteed set — these came from an isDependent:true fetch).
export function buildDependentRows(transactions: BillingTransaction[], periodStart: string, periodEnd: string): ExportRow[] {
  return transactions
    .filter((tx) => tx.dependent)
    .map((tx, idx) => buildRvpDependentRow(tx, tx.dependent!, idx + 1, periodStart, periodEnd));
}
