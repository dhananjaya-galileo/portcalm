import type { ReportKey } from "@/components/modules/hrbp/reports/reportCatalog";
import type { ReportsRouteKey } from "@/components/modules/reports/reportsRoleConfig";
import {
  runHrMasterCandidateExport,
  runHrMasterEmployeeExport,
} from "./runHrMasterExport";

const EMPLOYEE_MASTER_REPORT_KEYS: ReportKey[] = [
  "total",
  "division",
  "approved",
  "divisionApproved",
];

const CANDIDATE_MASTER_REPORT_KEYS: ReportKey[] = [
  "divisionOfferLetterIssued",
  "divisionOfferLetterAccepted",
];

export function supportsMasterReportExport(reportKey: ReportKey) {
  return (
    EMPLOYEE_MASTER_REPORT_KEYS.includes(reportKey) ||
    CANDIDATE_MASTER_REPORT_KEYS.includes(reportKey)
  );
}

type ReportExportContext = {
  routeKey: ReportsRouteKey;
  reportKey: ReportKey;
  fromDate: string;
  toDate: string;
  search: string;
  divisionFilter: string;
  subDivisionFilter: string;
  loadAllRows: () => Promise<Array<Record<string, unknown>>>;
};

export async function runReportMasterExcelExport({
  routeKey,
  reportKey,
  fromDate,
  toDate,
  search,
  divisionFilter,
  subDivisionFilter,
  loadAllRows,
}: ReportExportContext) {
  const scope = routeKey === "hrbp-head" ? "hrbp-head" : "hrbp";
  const divisionCode =
    divisionFilter === "all" ? undefined : divisionFilter;
  const subDivisionCode =
    subDivisionFilter === "all" ? undefined : subDivisionFilter;
  const dateParams = {
    fromDate: fromDate.trim() || undefined,
    toDate: toDate.trim() || undefined,
  };

  if (EMPLOYEE_MASTER_REPORT_KEYS.includes(reportKey)) {
    const rows = await loadAllRows();
    const employeeNos = rows
      .map((row) => row.employeeNo)
      .filter((value): value is string => typeof value === "string" && Boolean(value));

    await runHrMasterEmployeeExport(
      scope,
      {
        search: search.trim() || undefined,
        divisionCode,
        subDivisionCode,
        ...(reportKey === "approved" || reportKey === "divisionApproved"
          ? {
              employeeNos: employeeNos.length ? employeeNos : undefined,
            }
          : dateParams),
      },
      `${reportKey}_report_${new Date().toISOString().slice(0, 10)}.xlsx`,
    );
    return;
  }

  if (CANDIDATE_MASTER_REPORT_KEYS.includes(reportKey)) {
    const rows = await loadAllRows();
    const employeeNos = rows
      .map((row) => row.employeeNo)
      .filter((value): value is string => typeof value === "string" && Boolean(value));

    await runHrMasterCandidateExport(
      scope,
      {
        divisionCode,
        subDivisionCode,
        employeeNos: employeeNos.length ? employeeNos : undefined,
        sheetName:
          reportKey === "divisionOfferLetterIssued"
            ? "Offer Letter Issued"
            : "Offer Letter Accepted",
        filenamePrefix: `${reportKey}_report`,
      },
      `${reportKey}_report_${new Date().toISOString().slice(0, 10)}.xlsx`,
    );
  }
}
