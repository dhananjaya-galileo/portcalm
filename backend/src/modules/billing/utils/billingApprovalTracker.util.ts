import { BillingApprovalAction, BillingCategory, BillingReportStatus } from "../../../../prisma/generated/prisma/client";
import { computePayrollDates } from "../../../utils/date";
import { toUTCDateOnly } from "./rvpRemark.util";

export const TRACKED_BILLING_CATEGORIES = [
  BillingCategory.LEP,
  BillingCategory.RVP,
  BillingCategory.ONB,
  BillingCategory.HRM,
] as const;

// LEP, RVP and ONB are billed on a fixed 26th-to-25th window ending in the selected month.
// HRM follows each sub-division's own payroll cycle instead.
const FIXED_WINDOW_CATEGORIES = [BillingCategory.LEP, BillingCategory.RVP, BillingCategory.ONB] as const;
const FIXED_WINDOW_START_DAY = 26;
const FIXED_WINDOW_END_DAY = 25;

type TrackedCategory = (typeof TRACKED_BILLING_CATEGORIES)[number];

interface DateRange {
  startDate: Date;
  endDate: Date;
}

const dateRangeKey = (range: DateRange) => `${toUTCDateOnly(range.startDate)}:${toUTCDateOnly(range.endDate)}`;

export function uniqueDateRanges(ranges: DateRange[]): DateRange[] {
  return [...new Map(ranges.map((range) => [dateRangeKey(range), range])).values()];
}

export function getFixedBillingWindow(month: number, year: number): DateRange {
  return computePayrollDates(month, year, FIXED_WINDOW_START_DAY, FIXED_WINDOW_END_DAY);
}

// The "YYYY-MM" billing month a period is the fixed window of, or null for any other date range.
export function billingMonthOfFixedWindow(period: DateRange): string | null {
  const month = period.endDate.getUTCMonth() + 1;
  const year = period.endDate.getUTCFullYear();
  if (dateRangeKey(period) !== dateRangeKey(getFixedBillingWindow(month, year))) return null;
  return `${year}-${String(month).padStart(2, "0")}`;
}

// A sub-division's payroll cycle row wins because its dates can be edited by hand; the schedule
// on the sub-division covers months whose cycle hasn't been created yet.
export function resolveSubdivisionPayPeriods(
  month: number,
  year: number,
  cycles: { subdivisionCode: string; startDate: Date | null; endDate: Date | null }[],
  schedules: { lobCode: string; cycleStartDay: number | null; cycleEndDay: number | null }[],
): Map<string, DateRange> {
  const payPeriods = new Map<string, DateRange>();
  for (const schedule of schedules) {
    payPeriods.set(schedule.lobCode, computePayrollDates(month, year, schedule.cycleStartDay, schedule.cycleEndDay));
  }
  for (const { subdivisionCode, startDate, endDate } of cycles) {
    if (startDate && endDate) payPeriods.set(subdivisionCode, { startDate, endDate });
  }
  return payPeriods;
}

export function buildTrackerReportScopes(
  fixedWindow: DateRange,
  payPeriods: Map<string, DateRange>,
  periods: (DateRange & { id: string })[],
) {
  const periodIdByRange = new Map<string, string>();
  for (const period of periods) {
    const key = dateRangeKey(period);
    if (!periodIdByRange.has(key)) periodIdByRange.set(key, period.id);
  }

  const hrmSubdivisionsByPeriod = new Map<string, string[]>();
  for (const [subdivisionCode, payPeriod] of payPeriods) {
    const periodId = periodIdByRange.get(dateRangeKey(payPeriod));
    if (!periodId) continue;
    hrmSubdivisionsByPeriod.set(periodId, [...(hrmSubdivisionsByPeriod.get(periodId) ?? []), subdivisionCode]);
  }

  const fixedWindowPeriodId = periodIdByRange.get(dateRangeKey(fixedWindow));
  return [
    ...(fixedWindowPeriodId ? [{ billingPeriodId: fixedWindowPeriodId, billingCategories: FIXED_WINDOW_CATEGORIES }] : []),
    ...[...hrmSubdivisionsByPeriod].map(([billingPeriodId, subdivisionCodes]) => ({
      billingPeriodId,
      billingCategories: [BillingCategory.HRM],
      subdivisionCodes,
    })),
  ];
}

export type SignOffState = "SIGNED_OFF" | "PENDING" | "REJECTED" | "NOT_APPLICABLE";
export type TrackerStatus = "SUBMITTED" | "IN_PROGRESS" | "APPROVED" | "REJECTED";

export interface TrackerReportInput {
  divisionCode: string;
  subdivisionCode: string;
  billingCategory: BillingCategory;
  status: BillingReportStatus;
  // The report's latest flow action only.
  approvals: {
    action: BillingApprovalAction;
    approverName: string | null;
    approverRole: string | null;
    approvedAt: Date;
    notes: string | null;
  }[];
}

interface ReportSignOff {
  state: SignOffState;
  approverName: string | null;
  approverRole: string | null;
  approvedAt: Date | null;
  rejectionReason: string | null;
}

function rollUpStatus(statuses: BillingReportStatus[]): TrackerStatus | null {
  if (statuses.length === 0) return null;
  if (statuses.includes(BillingReportStatus.REJECTED)) return "REJECTED";
  if (statuses.every((s) => s === BillingReportStatus.APPROVED)) return "APPROVED";
  if (statuses.some((s) => s === BillingReportStatus.APPROVED || s === BillingReportStatus.IN_PROGRESS)) return "IN_PROGRESS";
  return "SUBMITTED";
}

// Reads the report status, not stepOrder: past approvals keep the step numbers of older flow
// configurations, and a report only reaches APPROVED once its final step has signed off.
// A rejection at any step marks the report, so the chip shows which report was rejected.
function toReportSignOff(report: TrackerReportInput): ReportSignOff {
  const action = report.approvals[0];
  const actor = { approverName: action?.approverName ?? null, approverRole: action?.approverRole ?? null, approvedAt: action?.approvedAt ?? null };

  if (report.status === BillingReportStatus.APPROVED) return { state: "SIGNED_OFF", ...actor, rejectionReason: null };
  if (report.status === BillingReportStatus.REJECTED) {
    return action?.action === BillingApprovalAction.REJECTED
      ? { state: "REJECTED", ...actor, rejectionReason: action.notes }
      : { state: "REJECTED", approverName: null, approverRole: null, approvedAt: null, rejectionReason: null };
  }
  return { state: "PENDING", approverName: null, approverRole: null, approvedAt: null, rejectionReason: null };
}

function rollUpSignOff(signOffs: ReportSignOff[]) {
  const signedCount = signOffs.filter((s) => s.state === "SIGNED_OFF").length;
  const rejectedCount = signOffs.filter((s) => s.state === "REJECTED").length;
  let state: SignOffState = "PENDING";
  if (signOffs.length === 0) state = "NOT_APPLICABLE";
  else if (rejectedCount > 0) state = "REJECTED";
  else if (signedCount === signOffs.length) state = "SIGNED_OFF";
  return { state, signedCount, rejectedCount, totalCount: signOffs.length };
}

export function filterApprovalTracker(
  rows: ReturnType<typeof buildApprovalTracker>,
  filters: {
    billingCategory?: TrackedCategory;
    divisionCode?: string;
    signOffState?: SignOffState;
    finalStatus?: "APPROVED" | "NOT_APPROVED";
  },
) {
  const { billingCategory, divisionCode, signOffState, finalStatus } = filters;
  const categories = billingCategory ? [billingCategory] : TRACKED_BILLING_CATEGORIES;
  return rows.filter((row) => {
    if (divisionCode && row.divisionCode !== divisionCode) return false;
    if (finalStatus && row.finalStatus !== finalStatus) return false;
    if (billingCategory && row.signOffs[billingCategory].state === "NOT_APPLICABLE") return false;
    if (signOffState && !categories.some((c) => row.signOffs[c].state === signOffState)) return false;
    return true;
  });
}

export function buildApprovalTracker(
  divisions: {
    productCode: string;
    companyName: string | null;
    subDivisions: { lobCode: string; lobName: string | null }[];
  }[],
  reports: TrackerReportInput[],
) {
  const reportsByDivision = new Map<string, TrackerReportInput[]>();
  for (const report of reports) {
    const group = reportsByDivision.get(report.divisionCode);
    if (group) group.push(report);
    else reportsByDivision.set(report.divisionCode, [report]);
  }

  const companyNames = new Map(divisions.map((d) => [d.productCode, d.companyName]));
  const subdivisionsByDivision = new Map(divisions.map((d) => [d.productCode, d.subDivisions]));
  // A deactivated division can still have reports in this period, so it keeps its row.
  const divisionCodes = [...new Set([...companyNames.keys(), ...reportsByDivision.keys()])].sort((a, b) => a.localeCompare(b));

  return divisionCodes.map((divisionCode) => {
    const divisionReports = reportsByDivision.get(divisionCode) ?? [];
    const withSignOff = divisionReports.map((report) => ({ report, signOff: toReportSignOff(report) }));

    const signOffsForCategory = (category: TrackedCategory) =>
      withSignOff.filter(({ report }) => report.billingCategory === category).map(({ signOff }) => signOff);

    // Every active sub-division is listed so missing reports show up; a deactivated one keeps its
    // row while it still has reports in this period.
    const subdivisionNames = new Map((subdivisionsByDivision.get(divisionCode) ?? []).map((s) => [s.lobCode, s.lobName]));
    const subdivisionCodes = [...new Set([...subdivisionNames.keys(), ...divisionReports.map((r) => r.subdivisionCode)])].sort((a, b) =>
      a.localeCompare(b),
    );

    return {
      divisionCode,
      companyName: companyNames.get(divisionCode) ?? null,
      reportGenerated: divisionReports.length > 0,
      status: rollUpStatus(divisionReports.map((r) => r.status)),
      finalStatus:
        divisionReports.length > 0 && divisionReports.every((r) => r.status === BillingReportStatus.APPROVED)
          ? ("APPROVED" as const)
          : ("NOT_APPROVED" as const),
      signOffs: Object.fromEntries(
        TRACKED_BILLING_CATEGORIES.map((category) => [category, rollUpSignOff(signOffsForCategory(category))]),
      ) as Record<TrackedCategory, ReturnType<typeof rollUpSignOff>>,
      subdivisions: subdivisionCodes.map((subdivisionCode) => {
        const rows = withSignOff.filter(({ report }) => report.subdivisionCode === subdivisionCode);
        return {
          subdivisionCode,
          subdivisionName: subdivisionNames.get(subdivisionCode) ?? null,
          reportGenerated: rows.length > 0,
          status: rollUpStatus(rows.map(({ report }) => report.status)),
          signOffs: Object.fromEntries(rows.map(({ report, signOff }) => [report.billingCategory, signOff])) as Partial<
            Record<TrackedCategory, ReportSignOff>
          >,
        };
      }),
    };
  });
}
