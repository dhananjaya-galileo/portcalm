import ExcelJS from "exceljs";
import { downloadBlob } from "@/utils/downloadBlob";
import type { VisaApproverCandidate } from "@/api/visa-approver";

const EXPORT_COLUMNS = [
  { header: "#", key: "rowNum", width: 6, align: "center" as const },
  { header: "Candidate Name", key: "candidateName", width: 28, align: "left" as const },
  { header: "Employee ID", key: "employeeId", width: 16, align: "center" as const },
  { header: "Employee No", key: "employeeNo", width: 16, align: "center" as const },
  { header: "Email", key: "email", width: 30, align: "left" as const },
  { header: "Contact Number", key: "contactNumber", width: 18, align: "center" as const },
  { header: "Type", key: "type", width: 14, align: "center" as const },
  { header: "Nationality", key: "nationality", width: 16, align: "center" as const },
  { header: "Entry Type", key: "entryType", width: 16, align: "center" as const },
  { header: "Position", key: "position", width: 24, align: "left" as const },
  { header: "Division", key: "division", width: 24, align: "left" as const },
  { header: "Sub-Division", key: "subdivision", width: 24, align: "left" as const },
  { header: "Workflow Stage", key: "workflowStage", width: 20, align: "center" as const },
  { header: "Status", key: "status", width: 14, align: "center" as const },
  { header: "Received Date", key: "receivedAt", width: 16, align: "center" as const },
  { header: "Created Date", key: "createdAt", width: 16, align: "center" as const },
  { header: "Updated Date", key: "updatedAt", width: 16, align: "center" as const },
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

export async function exportVisaApproverToExcel(
  candidates: VisaApproverCandidate[],
  sheetTitle = "Visa Approver Total",
  filenamePrefix = "Visa_Approver_Total",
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

  if (candidates.length === 0) {
    ws.addRow({ rowNum: "—", candidateName: "No applications found" });
    ws.mergeCells(2, 1, 2, EXPORT_COLUMNS.length);
    const emptyCell = ws.getCell(2, 1);
    emptyCell.value = `No applications found under "${sheetTitle}".`;
    emptyCell.alignment = { horizontal: "center", vertical: "middle" };
    emptyCell.font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF64748B" } };
  } else {
    candidates.forEach((c, index) => {
      const rowNum = index + 1;
      const isEven = index % 2 === 0;
      const rowBg = isEven ? "FFFFFFFF" : "FFF8FAFC";

      const name = c.candidateName || c.fullName || "—";
      const candidateType = c.candidateType || (c.isExpat ? "Expat" : "Local");
      const position = c.positionAppliedFor || c.designation || "—";

      const divisionDisplay = c.divisionName
        ? c.divisionCode && c.divisionName !== c.divisionCode
          ? `${c.divisionName} (${c.divisionCode})`
          : c.divisionName
        : safeStr(c.divisionCode);

      const subDivisionDisplay = c.subDivisionName
        ? c.subdivisionCode && c.subDivisionName !== c.subdivisionCode
          ? `${c.subDivisionName} (${c.subdivisionCode})`
          : c.subDivisionName
        : safeStr(c.subdivisionCode);

      ws.addRow({
        rowNum,
        candidateName: safeStr(name),
        employeeId: safeStr(c.employeeId),
        employeeNo: safeStr(c.employeeNo),
        email: safeStr(c.email),
        contactNumber: safeStr(c.contactNumber),
        type: candidateType,
        nationality: safeStr(c.nationality),
        entryType: safeStr(c.entryType),
        position: safeStr(position),
        division: divisionDisplay,
        subdivision: subDivisionDisplay,
        workflowStage: safeStr(c.currentWorkflowStage),
        status: safeStr(c.status),
        receivedAt: formatExportDate(c.receivedAt),
        createdAt: formatExportDate(c.createdAt),
        updatedAt: formatExportDate(c.updatedAt),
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

