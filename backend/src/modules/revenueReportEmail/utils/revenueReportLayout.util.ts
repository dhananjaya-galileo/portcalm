// Layout shared by the emailed Excel and PDF revenue reports. Mirrors the in-app export
// (client/src/components/modules/executive/hrRevenueExport.ts) so emailed files match downloads.
import { ROLES } from "../../../constants/roles.data";
import type { VisaRevenueCounts } from "../../billing/utils/visaRevenue.util";
import {
  REVENUE_REPORT_TITLES,
  type RevenueReportApproval,
  type RevenueReportType,
} from "../types/revenueReportEmail.types";

interface VisaRevenueColumnGroup {
  label: string;
  // Sub-headers; a group with one unnamed column spans both header rows
  columns: { label?: string; value: (v: VisaRevenueCounts) => number }[];
}

export const VISA_REVENUE_COLUMN_GROUPS: VisaRevenueColumnGroup[] = [
  {
    label: "Resident Visa (Headcount)",
    columns: [
      { label: "1 Year", value: (v) => v.residentVisa.oneYear },
      { label: "2 Years", value: (v) => v.residentVisa.twoYears },
      { label: "3 Years", value: (v) => v.residentVisa.threeYears },
    ],
  },
  {
    label: "RRV (Headcount)",
    columns: [
      { label: "1 Year", value: (v) => v.rrv.oneYear },
      { label: "2 Years", value: (v) => v.rrv.twoYears },
      { label: "3 Years", value: (v) => v.rrv.threeYears },
    ],
  },
  { label: "Penalty (Headcount)", columns: [{ value: (v) => v.penalty }] },
  { label: "Total Resident Visa (RV + RRV)", columns: [{ value: (v) => v.residentVisaTotal }] },
  { label: "LE (Headcount)", columns: [{ value: (v) => v.landingEndorsement }] },
  { label: "EV (Headcount)", columns: [{ value: (v) => v.entryVisa }] },
];

export const visaRevenueFigures = (v: VisaRevenueCounts) =>
  VISA_REVENUE_COLUMN_GROUPS.flatMap((g) => g.columns.map((c) => c.value(v)));

export const VISA_FIGURE_COUNT = VISA_REVENUE_COLUMN_GROUPS.reduce((n, g) => n + g.columns.length, 0);

export const revenueFileName = (type: RevenueReportType, period: string, ext: string) =>
  `${REVENUE_REPORT_TITLES[type].replace(/\s+/g, "_")}_${period.replace(/[^\w-]+/g, "_")}.${ext}`;

export const formatSalary = (value: number) =>
  value === 0 ? "-" : value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Designations shown in sign-off blocks; GHRM approves on behalf of SM HR and GM
const DESIGNATION_OVERRIDES: Record<string, string> = {
  SENIOR_MANAGER_HR: "Senior Manager – HR",
  GENERAL_HR_MANAGER: "General Manager – HR",
  GM: "General Manager",
};

export function formatRole(role: string | null): string {
  if (!role) return "—";
  const designation = DESIGNATION_OVERRIDES[role] ?? ROLES.find((r) => r.name === role)?.displayName;
  if (designation) return designation;
  return role.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const formatDateShort = (date: Date) =>
  `${String(date.getDate()).padStart(2, "0")} ${MONTH_ABBR[date.getMonth()]} ${date.getFullYear()}`;

// ─── Sign-off blocks ──────────────────────────────────────────────────────────

const FINANCE_ROLES = ["FINANCE_TEAM", "FINANCE_HEAD"];
export const HANDED_OVER_LABEL = "Date handed over to Finance :";
export const FINANCE_ACCEPTED_HEADING = "Finance department (Accepted by)";
export const BLANK_SIGN_LINE = "…..................................";

const PREPARED_BY_HEADINGS: Record<RevenueReportType, string> = {
  HR: "Prepared by (Salaries / HRM / Onboarding)",
  VISA: "Prepared by (Visa)",
};

export interface SignOff {
  heading: string;
  // Left out for a block still waiting to be signed, which prints blank
  approval?: RevenueReportApproval;
}

// The latest approval of each step: a rejection is not a sign-off, and a step approved again
// after a rejection signs once. Finance prints last, after the handover date (when the step
// before Finance approved); both always print, blank until Finance accepts.
export function buildSignOffs(approvals: RevenueReportApproval[], type: RevenueReportType) {
  const latestByStep = new Map<number, RevenueReportApproval>();
  for (const a of approvals) {
    if (a.action === "APPROVED" && !a.isVersionApproval) latestByStep.set(a.stepOrder, a);
  }
  const approved = [...latestByStep.values()].sort((a, b) => a.stepOrder - b.stepOrder);
  const financeApproval = approved.find((a) => FINANCE_ROLES.includes(a.approverRole ?? ""));
  const signers: SignOff[] = approved
    .filter((a) => a !== financeApproval)
    .map((approval) => ({
      heading: approval.stepOrder === 1 ? PREPARED_BY_HEADINGS[type] : "Reviewed by",
      approval,
    }));
  const lastSignerApproval = signers[signers.length - 1]?.approval;

  return {
    signers,
    finance: { heading: FINANCE_ACCEPTED_HEADING, approval: financeApproval } as SignOff,
    handedOverDate:
      financeApproval && lastSignerApproval ? formatDateShort(new Date(lastSignerApproval.approvedAt)) : BLANK_SIGN_LINE,
  };
}

// Decodes a "data:image/png;base64,..." signature
export function decodeSignature(signatureData: string): { buffer: Buffer; ext: "png" | "jpeg" } | null {
  const match = signatureData.match(/^data:image\/(\w+);base64,(.+)$/);
  const base64 = match ? match[2] : signatureData;
  const ext = match?.[1] === "png" || (!match && signatureData.startsWith("iVBOR")) ? "png" : "jpeg";
  try {
    const buffer = Buffer.from(base64, "base64");
    return buffer.length > 0 ? { buffer, ext } : null;
  } catch {
    return null;
  }
}
