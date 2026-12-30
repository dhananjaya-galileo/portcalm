// backend/src/modules/adminReports/services/reportExport.service.ts

import ExcelJS from "exceljs";
import {
  ADMIN_REPORT_DEFINITIONS,
  AdminReportFilters,
  AdminReportKey,
} from "../types/adminReports.types";
import { adminAnalyticsService } from "./adminAnalytics.service";

const REPORT_COLUMNS: Record<
  AdminReportKey,
  Array<{ header: string; key: string; width?: number }>
> = {
  [AdminReportKey.TOTAL_USERS]: [
    { header: "Name", key: "name", width: 25 },
    { header: "Email", key: "email", width: 30 },
    { header: "Role", key: "role", width: 20 },
    { header: "Status", key: "status", width: 12 },
    { header: "NIC/Passport", key: "nicOrPassport", width: 20 },
    { header: "Type", key: "employeeType", width: 10 },
    { header: "Last Login", key: "lastLoginAt", width: 22 },
    { header: "Created At", key: "createdAt", width: 22 },
  ],
  [AdminReportKey.ACTIVE_USERS]: [
    { header: "Name", key: "name", width: 25 },
    { header: "Email", key: "email", width: 30 },
    { header: "Role", key: "role", width: 20 },
    { header: "Status", key: "status", width: 12 },
    { header: "NIC/Passport", key: "nicOrPassport", width: 20 },
    { header: "Type", key: "employeeType", width: 10 },
    { header: "Last Login", key: "lastLoginAt", width: 22 },
    { header: "Created At", key: "createdAt", width: 22 },
  ],
  [AdminReportKey.INACTIVE_USERS]: [
    { header: "Name", key: "name", width: 25 },
    { header: "Email", key: "email", width: 30 },
    { header: "Role", key: "role", width: 20 },
    { header: "Status", key: "status", width: 12 },
    { header: "NIC/Passport", key: "nicOrPassport", width: 20 },
    { header: "Type", key: "employeeType", width: 10 },
    { header: "Last Login", key: "lastLoginAt", width: 22 },
    { header: "Created At", key: "createdAt", width: 22 },
  ],
  [AdminReportKey.NEW_USERS]: [
    { header: "Date", key: "date", width: 15 },
    { header: "New Users", key: "newUsers", width: 12 },
  ],
  [AdminReportKey.UNIQUE_USERS]: [
    { header: "Date", key: "date", width: 15 },
    { header: "Unique Users", key: "uniqueUsers", width: 15 },
  ],
  [AdminReportKey.DELETED_USERS]: [
    { header: "Name", key: "name", width: 25 },
    { header: "Email", key: "email", width: 30 },
    { header: "Role", key: "role", width: 20 },
    { header: "Status", key: "status", width: 12 },
    { header: "NIC/Passport", key: "nicOrPassport", width: 20 },
    { header: "Type", key: "employeeType", width: 10 },
    { header: "Last Login", key: "lastLoginAt", width: 22 },
    { header: "Created At", key: "createdAt", width: 22 },
  ],
  [AdminReportKey.UNLINKED_USERS]: [
    { header: "Name", key: "name", width: 25 },
    { header: "Email", key: "email", width: 30 },
    { header: "Role", key: "role", width: 20 },
    { header: "Status", key: "status", width: 12 },
    { header: "Last Login", key: "lastLoginAt", width: 22 },
    { header: "Created At", key: "createdAt", width: 22 },
  ],
  [AdminReportKey.TOTAL_EMPLOYEES]: [
    { header: "Employee No", key: "employeeNo", width: 15 },
    { header: "Full Name", key: "fullName", width: 25 },
    { header: "Email", key: "email", width: 30 },
    { header: "NIC/Passport", key: "nicOrPassport", width: 20 },
    { header: "Division", key: "divisionCode", width: 15 },
    { header: "Subdivision", key: "subdivisionCode", width: 15 },
    { header: "Department", key: "department", width: 20 },
    { header: "Status", key: "employmentStatus", width: 15 },
    { header: "Type", key: "employeeType", width: 10 },
    { header: "Created At", key: "createdAt", width: 22 },
  ],
  [AdminReportKey.NEW_EMPLOYEES]: [
    { header: "Date", key: "date", width: 15 },
    { header: "New Employees", key: "newEmployees", width: 15 },
  ],
  [AdminReportKey.TOTAL_CANDIDATES]: [
    { header: "Employee No", key: "employeeNo", width: 15 },
    { header: "Full Name", key: "fullName", width: 25 },
    { header: "Email", key: "email", width: 30 },
    { header: "NIC/Passport", key: "nicOrPassport", width: 20 },
    { header: "Division", key: "divisionCode", width: 15 },
    { header: "Subdivision", key: "subdivisionCode", width: 15 },
    { header: "Department", key: "department", width: 20 },
    { header: "Type", key: "employeeType", width: 10 },
    { header: "Created At", key: "createdAt", width: 22 },
  ],
  [AdminReportKey.DATE_WISE]: [
    { header: "Date", key: "date", width: 15 },
    { header: "New Users", key: "newUsers", width: 12 },
    { header: "New Employees", key: "newEmployees", width: 15 },
  ],
  [AdminReportKey.DEPARTMENT_WISE]: [
    { header: "Department", key: "departmentName", width: 30 },
    { header: "Employee Count", key: "employeeCount", width: 15 },
  ],
  [AdminReportKey.DIVISION_WISE]: [
    { header: "Division Code", key: "divisionCode", width: 16 },
    { header: "Division Name", key: "divisionName", width: 30 },
    { header: "Employee Count", key: "employeeCount", width: 15 },
  ],
  [AdminReportKey.SUBDIVISION_WISE]: [
    { header: "Division Code", key: "divisionCode", width: 16 },
    { header: "Division Name", key: "divisionName", width: 28 },
    { header: "Subdivision Code", key: "subdivisionCode", width: 18 },
    { header: "Subdivision Name", key: "subdivisionName", width: 24 },
    { header: "Employee Count", key: "employeeCount", width: 15 },
  ],
  [AdminReportKey.LOGIN_ACTIVITY]: [
    { header: "Name", key: "name", width: 25 },
    { header: "Email", key: "email", width: 30 },
    { header: "Role", key: "role", width: 20 },
    { header: "Status", key: "status", width: 12 },
    { header: "Last Login", key: "lastLoginAt", width: 22 },
    { header: "Account Created", key: "accountCreatedAt", width: 22 },
  ],
  // Fallback/"all categories" column set — actual Monthly Report exports pick
  // a narrower, category-specific set via getMonthlyReportColumns() below,
  // mirroring what the UI shows for whichever stat card is selected.
  [AdminReportKey.MONTHLY_REPORT]: [
    { header: "Emp ID", key: "employeeId", width: 14 },
    { header: "Emp No", key: "employeeNo", width: 14 },
    { header: "Name", key: "name", width: 25 },
    { header: "Email", key: "email", width: 30 },
    { header: "Division", key: "divisionName", width: 22 },
    { header: "Subdivision", key: "subdivisionName", width: 22 },
    { header: "Status", key: "status", width: 12 },
    { header: "Created At", key: "createdAt", width: 22 },
  ],
};

// Active Employees: EmpID, Emp No, Full Name, Email, Division, Subdivision —
// no Category, Division/Subdivision Code, NIC/Passport, or Local/Expat type.
const MONTHLY_REPORT_ACTIVE_EMPLOYEE_COLUMNS: Array<{ header: string; key: string; width?: number }> = [
  { header: "Emp ID", key: "employeeId", width: 14 },
  { header: "Emp No", key: "employeeNo", width: 14 },
  { header: "Full Name", key: "name", width: 25 },
  { header: "Email", key: "email", width: 30 },
  { header: "Division", key: "divisionName", width: 22 },
  { header: "Subdivision", key: "subdivisionName", width: 22 },
];

// One row per subdivision — ER/Head name+email side by side.
const MONTHLY_REPORT_DIVISION_ER_HEAD_COLUMNS: Array<{ header: string; key: string; width?: number }> = [
  { header: "Subdivision", key: "name", width: 25 },
  { header: "Division Code", key: "divisionCode", width: 15 },
  { header: "Subdivision Code", key: "subdivisionCode", width: 16 },
  { header: "Coverage", key: "role", width: 14 },
  { header: "ER Name", key: "erName", width: 25 },
  { header: "ER Email", key: "erEmail", width: 30 },
  { header: "Head Name", key: "headName", width: 25 },
  { header: "Head Email", key: "headEmail", width: 30 },
  { header: "Status", key: "status", width: 12 },
  { header: "Created At", key: "createdAt", width: 22 },
];

const MONTHLY_REPORT_SYSTEM_USER_COLUMNS: Array<{ header: string; key: string; width?: number }> = [
  { header: "Name", key: "name", width: 25 },
  { header: "Email", key: "email", width: 30 },
  { header: "Role", key: "role", width: 18 },
  { header: "Status", key: "status", width: 12 },
  { header: "Group", key: "groupName", width: 20 },
  { header: "Grouped Accounts", key: "groupedAccounts", width: 45 },
  { header: "Created At", key: "createdAt", width: 22 },
];

/** Mirrors the UI's getColumnsForCategory(), so an export matches whatever stat card was selected. */
function getMonthlyReportColumns(
  filters: AdminReportFilters,
): Array<{ header: string; key: string; width?: number }> {
  switch (filters.monthlyCategory) {
    case "ACTIVE_EMPLOYEE":
      return MONTHLY_REPORT_ACTIVE_EMPLOYEE_COLUMNS;
    case "DIVISION_ER_HEAD":
      return MONTHLY_REPORT_DIVISION_ER_HEAD_COLUMNS;
    case "SYSTEM_USER":
      return MONTHLY_REPORT_SYSTEM_USER_COLUMNS;
    default:
      return REPORT_COLUMNS[AdminReportKey.MONTHLY_REPORT];
  }
}

// "All Accounts" export (no monthlyCategory filter) — one sheet per bucket
// instead of a single sheet mixing all three categories together.
const MONTHLY_REPORT_CATEGORY_SHEETS: Array<{
  category: "Active Employee" | "Division ER/Head" | "System User";
  label: string;
  columns: Array<{ header: string; key: string; width?: number }>;
}> = [
    { category: "Active Employee", label: "Active Employees", columns: MONTHLY_REPORT_ACTIVE_EMPLOYEE_COLUMNS },
    {
      category: "Division ER/Head",
      // Excel sheet names cap at 31 chars — kept short to avoid mid-word truncation.
      label: "Subdivision ER-Head Coverage",
      columns: MONTHLY_REPORT_DIVISION_ER_HEAD_COLUMNS,
    },
    { category: "System User", label: "System User Accounts", columns: MONTHLY_REPORT_SYSTEM_USER_COLUMNS },
  ];

function getReportLabel(key: AdminReportKey): string {
  return ADMIN_REPORT_DEFINITIONS.find((r) => r.key === key)?.label ?? key;
}

function sanitizeSheetName(name: string): string {
  return name.replace(/[*?:/\\[\]]/g, "-").slice(0, 31);
}

function writeSheet(
  workbook: ExcelJS.Workbook,
  sheetName: string,
  columns: Array<{ header: string; key: string; width?: number }>,
  rows: Record<string, unknown>[],
): void {
  const sheet = workbook.addWorksheet(sanitizeSheetName(sheetName));
  sheet.columns = columns.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width ?? 15,
  }));

  // Grouped Accounts is written as newline-separated entries — wrap so each
  // account shows on its own line instead of one long run-on cell.
  if (columns.some((c) => c.key === "groupedAccounts")) {
    sheet.getColumn("groupedAccounts").alignment = { wrapText: true, vertical: "top" };
  }

  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE3F2FD" },
  };

  for (const row of rows) {
    const values = columns.map((col) => {
      const val = row[col.key];
      if (val === null || val === undefined) return "";
      return val;
    });
    sheet.addRow(values);
  }
}

export class ReportExportService {
  async generateWorkbook(
    reportKeys: AdminReportKey[],
    filters: AdminReportFilters,
  ): Promise<{ buffer: Buffer; rowCount: number; filename: string }> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Sonar Admin Reports";
    workbook.created = new Date();

    let totalRows = 0;

    for (const reportKey of reportKeys) {
      const rows = await adminAnalyticsService.getAllReportDataForExport(
        reportKey,
        filters,
      );
      totalRows += rows.length;

      if (reportKey === AdminReportKey.MONTHLY_REPORT && !filters.monthlyCategory) {
        // "Monthly Report — All Accounts": split into one sheet per bucket
        // instead of a single sheet mixing all three categories together.
        for (const { category, label, columns } of MONTHLY_REPORT_CATEGORY_SHEETS) {
          const categoryRows = rows.filter((row) => row.category === category);
          writeSheet(workbook, label, columns, categoryRows);
        }
        continue;
      }

      const sheetName = getReportLabel(reportKey);
      const columns =
        reportKey === AdminReportKey.MONTHLY_REPORT
          ? getMonthlyReportColumns(filters)
          : REPORT_COLUMNS[reportKey];

      writeSheet(workbook, sheetName, columns, rows);
    }

    const summarySheet = workbook.addWorksheet("Summary");
    summarySheet.columns = [
      { header: "Field", key: "field", width: 25 },
      { header: "Value", key: "value", width: 40 },
    ];
    summarySheet.getRow(1).font = { bold: true };
    summarySheet.addRow({ field: "Generated At", value: new Date().toISOString() });
    summarySheet.addRow({ field: "Reports Included", value: reportKeys.join(", ") });
    if (filters.fromDate) summarySheet.addRow({ field: "From Date", value: filters.fromDate });
    if (filters.toDate) summarySheet.addRow({ field: "To Date", value: filters.toDate });
    if (filters.divisionCode)
      summarySheet.addRow({ field: "Division", value: filters.divisionCode });
    if (filters.subdivisionCode)
      summarySheet.addRow({ field: "Subdivision", value: filters.subdivisionCode });
    if (filters.departmentId)
      summarySheet.addRow({ field: "Department ID", value: filters.departmentId });
    if (filters.employeeType)
      summarySheet.addRow({ field: "Employee Type", value: filters.employeeType });
    if (filters.status) summarySheet.addRow({ field: "Status", value: filters.status });
    summarySheet.addRow({ field: "Total Data Rows", value: totalRows });

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const dateStr = new Date().toISOString().slice(0, 10);
    const filename =
      reportKeys.length === 1
        ? `${reportKeys[0].toLowerCase()}_${dateStr}.xlsx`
        : `admin_reports_${dateStr}.xlsx`;

    return { buffer, rowCount: totalRows, filename };
  }
}

export const reportExportService = new ReportExportService();
