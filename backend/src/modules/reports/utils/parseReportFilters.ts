import type { ReportListQuery } from "./reportList";
import { parseReportListQuery } from "./reportList";

export type ReportScopeFilters = {
  divisionCode?: string;
  subDivisionCode?: string;
};

export type ReportDateRange = {
  from?: string;
  to?: string;
};

export type ParsedReportRequest = ReportListQuery & {
  divisionCode?: string;
  subDivisionCode?: string;
  from?: string;
  to?: string;
  month?: string;
  status?: string;
  employmentStatus?: string;
  division?: string;
  task?: string;
  submittedFrom?: string;
  submittedTo?: string;
  completedFrom?: string;
  completedTo?: string;
  gender?: string;
  nationality?: string;
  joinedStatus?: string;
  contractType?: string;
  recommendedAction?: string;
  minAge?: string;
  maxAge?: string;
};

function pickString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function parseReportRequest(
  query: Record<string, unknown>,
): ParsedReportRequest {
  return {
    ...parseReportListQuery(query),
    divisionCode: pickString(query.divisionCode),
    subDivisionCode: pickString(query.subDivisionCode),
    from: pickString(query.from),
    to: pickString(query.to),
    month: pickString(query.month),
    status: pickString(query.status),
    employmentStatus: pickString(query.employmentStatus),
    division: pickString(query.division),
    task: pickString(query.task),
    submittedFrom: pickString(query.submittedFrom),
    submittedTo: pickString(query.submittedTo),
    completedFrom: pickString(query.completedFrom),
    completedTo: pickString(query.completedTo),
    gender: pickString(query.gender),
    nationality: pickString(query.nationality),
    joinedStatus: pickString(query.joinedStatus),
    contractType: pickString(query.contractType),
    recommendedAction: pickString(query.recommendedAction),
    minAge: pickString(query.minAge),
    maxAge: pickString(query.maxAge),
  };
}

export function toScopeFilters(
  req?: ParsedReportRequest,
): ReportScopeFilters | undefined {
  const divisionCode = req?.divisionCode;
  const subDivisionCode = req?.subDivisionCode;
  if (!divisionCode && !subDivisionCode) return undefined;
  return { divisionCode, subDivisionCode };
}
