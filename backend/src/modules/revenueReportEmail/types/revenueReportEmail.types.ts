import type { VisaRevenueCounts } from "../../billing/utils/visaRevenue.util";

export type RevenueReportType = "HR" | "VISA";

export const REVENUE_REPORT_TITLES: Record<RevenueReportType, string> = {
  HR: "HR Revenue Report",
  VISA: "Visa Revenue Report",
};

// Shape returned by BillingService.getRevenueReport
export interface RevenueReportRow {
  divisionCode: string;
  subdivisionCode: string;
  clientName: string;
  subdivisionName: string;
  salaries: number;
  onboarding: { local: number; expat: number };
  hrm: { local: number; expat: number };
  visa: VisaRevenueCounts;
}

export interface RevenueReportData {
  reportMeta: { runDate: string; runTime: string; reportPeriod: string };
  rows: RevenueReportRow[];
  totals: Omit<RevenueReportRow, "divisionCode" | "subdivisionCode" | "clientName" | "subdivisionName">;
}

export interface RevenueReportApproval {
  stepOrder: number;
  action: string;
  approverName: string | null;
  approverRole: string | null;
  signatureData: string | null;
  approvedAt: Date;
  isVersionApproval: boolean;
}

export interface RevenueReportAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

export type ReportRecipient = {
  userId: string;
  name: string | null;
  email: string;
};
