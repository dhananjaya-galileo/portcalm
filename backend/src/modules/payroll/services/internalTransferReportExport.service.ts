import ExcelJS from "exceljs";

export interface InternalTransferReportRow {
  id: string;
  source: "TRANSFER_REQUEST" | "TRANSFER_HISTORY";
  status: "Completed" | "In Progress";
  // Employee Details
  employeeNo: string;
  fullName: string;
  nicOrPassport: string;
  employmentStatus: string;
  // Current Employment Details
  currentDivision: string;
  currentClientLob: string;
  currentSubdivision: string;
  currentDepartment: string;
  currentDesignation: string;
  currentReportingManager: string;
  // New Employment Details
  newDivision: string;
  newClientLob: string;
  newSubdivision: string;
  newDepartment: string;
  newDesignation: string;
  newReportingManager: string;
  // Transfer Details
  effectiveDate: string;
  requestDate: string;
  reason: string;
  transferType: string;
}

const COLUMNS: {
  key: keyof InternalTransferReportRow;
  header: string;
  group: "EMPLOYEE" | "CURRENT" | "NEW" | "TRANSFER";
  width: number;
}[] = [
  { key: "employeeNo", header: "Employee ID", group: "EMPLOYEE", width: 16 },
  { key: "fullName", header: "Full Name", group: "EMPLOYEE", width: 26 },
  { key: "nicOrPassport", header: "NIC / Passport No", group: "EMPLOYEE", width: 20 },
  { key: "employmentStatus", header: "Employment Status", group: "EMPLOYEE", width: 18 },

  { key: "currentDivision", header: "Current Division", group: "CURRENT", width: 24 },
  { key: "currentClientLob", header: "Current Client / LOB", group: "CURRENT", width: 20 },
  { key: "currentSubdivision", header: "Current Subdivision", group: "CURRENT", width: 18 },
  { key: "currentDepartment", header: "Current Department", group: "CURRENT", width: 22 },
  { key: "currentDesignation", header: "Current Designation", group: "CURRENT", width: 22 },
  { key: "currentReportingManager", header: "Current Reporting Manager / Supervisor", group: "CURRENT", width: 30 },

  { key: "newDivision", header: "Transferred Division", group: "NEW", width: 24 },
  { key: "newClientLob", header: "Transferred Client / LOB", group: "NEW", width: 20 },
  { key: "newSubdivision", header: "Transferred Subdivision", group: "NEW", width: 20 },
  { key: "newDepartment", header: "Transferred Department", group: "NEW", width: 22 },
  { key: "newDesignation", header: "Transferred Designation", group: "NEW", width: 22 },
  { key: "newReportingManager", header: "Transferred Reporting Manager / Supervisor", group: "NEW", width: 32 },

  { key: "effectiveDate", header: "Transfer Effective Date", group: "TRANSFER", width: 22 },
  { key: "requestDate", header: "Request Date", group: "TRANSFER", width: 16 },
  { key: "reason", header: "Reason for Transfer", group: "TRANSFER", width: 32 },
  { key: "transferType", header: "Transfer Type", group: "TRANSFER", width: 16 },
];

const GROUP_STYLES: Record<
  "EMPLOYEE" | "CURRENT" | "NEW" | "TRANSFER",
  { label: string; startCol: number; endCol: number; groupFill: string; headerFill: string }
> = {
  EMPLOYEE: {
    label: "Employee Details",
    startCol: 1,
    endCol: 4,
    groupFill: "FF1E293B",
    headerFill: "FFD9E1F2",
  },
  CURRENT: {
    label: "Current Employment Details",
    startCol: 5,
    endCol: 10,
    groupFill: "FF334155",
    headerFill: "FFFCE4D6",
  },
  NEW: {
    label: "New Employment Details",
    startCol: 11,
    endCol: 16,
    groupFill: "FF0F766E",
    headerFill: "FFE2EFDA",
  },
  TRANSFER: {
    label: "Transfer Details",
    startCol: 17,
    endCol: 20,
    groupFill: "FF1D4ED8",
    headerFill: "FFB4C6E7",
  },
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin" },
  left: { style: "thin" },
  bottom: { style: "thin" },
  right: { style: "thin" },
};

export async function generateInternalTransfersExcel(
  rows: InternalTransferReportRow[],
  sheetName = "Internal Transfers",
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sonar HR";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sheetName);
  sheet.columns = COLUMNS.map((col) => ({ key: col.key, width: col.width }));

  // Row 1: Category group headers
  const groupRow = sheet.getRow(1);
  groupRow.height = 24;
  for (const grp of Object.values(GROUP_STYLES)) {
    sheet.mergeCells(1, grp.startCol, 1, grp.endCol);
    for (let c = grp.startCol; c <= grp.endCol; c++) {
      const cell = groupRow.getCell(c);
      if (c === grp.startCol) cell.value = grp.label;
      cell.font = { bold: true, size: 11, color: { argb: "FFFFFFFF" } };
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: grp.groupFill } };
      cell.border = THIN_BORDER;
    }
  }

  // Row 2: Column headers
  const headerRow = sheet.getRow(2);
  headerRow.height = 28;
  COLUMNS.forEach((col, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.value = col.header;
    cell.font = { bold: true, size: 10 };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: GROUP_STYLES[col.group].headerFill },
    };
    cell.border = THIN_BORDER;
  });

  // Data rows
  rows.forEach((row) => {
    const sheetRow = sheet.addRow(COLUMNS.map((col) => row[col.key] || "—"));
    sheetRow.font = { size: 10 };
    sheetRow.alignment = { vertical: "top", wrapText: true };
    sheetRow.eachCell((cell) => {
      cell.border = THIN_BORDER;
    });
  });

  sheet.views = [{ state: "frozen", ySplit: 2 }];

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
