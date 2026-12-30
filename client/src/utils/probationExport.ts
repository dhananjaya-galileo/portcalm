import ExcelJS from "exceljs";
import { downloadBlob } from "@/utils/downloadBlob";

export interface ProbationExportEmployee {
  employeeId: string;
  employeeNo?: string | null;
  name: string;
  email: string;
  department: string;
  probationStartDate: string;
  probationEndDate: string;
  nicOrPassport?: string;
  probationStatus?: string;
  daysRemaining?: number;
}

const EXPORT_COLUMNS = [
  { header: "#", key: "rowNum", width: 6, align: "center" as const },
  { header: "Employee ID", key: "employeeId", width: 16, align: "center" as const },
  { header: "Employee No", key: "employeeNo", width: 16, align: "center" as const },
  { header: "Employee Name", key: "name", width: 28, align: "left" as const },
  { header: "Email", key: "email", width: 30, align: "left" as const },
  { header: "Department", key: "department", width: 24, align: "left" as const },
  { header: "Probation Start Date", key: "probationStartDate", width: 20, align: "center" as const },
  { header: "Probation End Date", key: "probationEndDate", width: 20, align: "center" as const },
  { header: "Status", key: "status", width: 16, align: "center" as const },
  { header: "Days Remaining", key: "daysRemaining", width: 22, align: "center" as const },
];

const safeStr = (val: unknown): string => {
  if (val == null || val === "") return "—";
  return String(val);
};

const formatExportDate = (d: string | null | undefined): string => {
  if (!d) return "—";
  try {
    const parsed = new Date(d);
    if (Number.isNaN(parsed.getTime())) return String(d);
    return parsed.toISOString().split("T")[0];
  } catch {
    return String(d);
  }
};

const formatDepartment = (dept: string): string => {
  if (!dept) return "—";
  return dept.replace(/_/g, " ");
};

const computeProbationInfo = (endDate: string) => {
  if (!endDate) return { status: "—", text: "—" };
  const today = new Date();
  const end = new Date(endDate);
  if (Number.isNaN(end.getTime())) return { status: "—", text: "—" };
  const diffTime = end.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return {
      status: "Expired",
      text: `Expired ${Math.abs(diffDays)} days ago`,
    };
  } else if (diffDays <= 30) {
    return {
      status: "Ending Soon",
      text: `${diffDays} days remaining`,
    };
  } else {
    return {
      status: "Active",
      text: `${diffDays} days remaining`,
    };
  }
};

export async function exportProbationToExcel(
  employees: ProbationExportEmployee[],
  sheetTitle = "Probation Tracking",
  filenamePrefix = "Probation_Tracking",
) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "PortCalm";
  wb.created = new Date();

  const ws = wb.addWorksheet(sheetTitle.slice(0, 31), {
    views: [{ showGridLines: true }],
    properties: { tabColor: { argb: "FF2563EB" } },
  });

  ws.columns = EXPORT_COLUMNS.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width,
  }));

  // Style Header Row
  const headerRow = ws.getRow(1);
  headerRow.height = 30;
  headerRow.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.alignment = { vertical: "middle", horizontal: "center", wrapText: true };

  EXPORT_COLUMNS.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1E3A5F" }, // Navy
    };
    cell.border = {
      top: { style: "thin", color: { argb: "FFCBD5E1" } },
      bottom: { style: "medium", color: { argb: "FF94A3B8" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } },
    };
    if (col.align === "left") {
      cell.alignment = { vertical: "middle", horizontal: "left" };
    }
  });

  if (employees.length === 0) {
    ws.addRow({ rowNum: "—", name: "No employees found" });
    ws.mergeCells(2, 1, 2, EXPORT_COLUMNS.length);
    const emptyCell = ws.getCell(2, 1);
    emptyCell.value = `No employees found under "${sheetTitle}".`;
    emptyCell.alignment = { horizontal: "center", vertical: "middle" };
    emptyCell.font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF64748B" } };
  } else {
    employees.forEach((emp, index) => {
      const rowNum = index + 1;
      const isEven = index % 2 === 0;
      const rowBg = isEven ? "FFFFFFFF" : "FFF8FAFC";

      const info = computeProbationInfo(emp.probationEndDate);

      ws.addRow({
        rowNum,
        employeeId: safeStr(emp.employeeId),
        employeeNo: safeStr(emp.employeeNo),
        name: safeStr(emp.name),
        email: safeStr(emp.email),
        department: formatDepartment(emp.department),
        probationStartDate: formatExportDate(emp.probationStartDate),
        probationEndDate: formatExportDate(emp.probationEndDate),
        status: safeStr(emp.probationStatus || info.status),
        daysRemaining: safeStr(info.text),
      });

      const row = ws.getRow(index + 2);
      row.height = 22;
      row.font = { name: "Calibri", size: 9.5 };

      EXPORT_COLUMNS.forEach((col, colIdx) => {
        const cell = row.getCell(colIdx + 1);
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: rowBg },
        };
        cell.alignment = {
          vertical: "middle",
          horizontal: col.align,
        };
        cell.border = {
          top: { style: "thin", color: { argb: "FFE2E8F0" } },
          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
          left: { style: "thin", color: { argb: "FFE2E8F0" } },
          right: { style: "thin", color: { argb: "FFE2E8F0" } },
        };
      });
    });
  }

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const filename = `${filenamePrefix}_${today}.xlsx`;
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  downloadBlob(blob, filename);
}

