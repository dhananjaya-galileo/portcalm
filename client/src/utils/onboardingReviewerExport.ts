import ExcelJS from "exceljs";
import { downloadBlob } from "@/utils/downloadBlob";
import type { ReviewerCandidatesPaginatedResult } from "@/api/onboarding-team";

export type OnboardingReviewerExportCandidate =
  ReviewerCandidatesPaginatedResult["data"][number];

const EXPORT_COLUMNS = [
  { header: "#", key: "rowNum", width: 6, align: "center" as const },
  { header: "Employee ID", key: "employeeId", width: 16, align: "center" as const },
  { header: "Employee No", key: "employeeNo", width: 16, align: "center" as const },
  { header: "Full Name", key: "fullName", width: 28, align: "left" as const },
  { header: "Name with Initials", key: "nameWithInitials", width: 24, align: "left" as const },
  { header: "Email", key: "email", width: 30, align: "left" as const },
  { header: "Contact Number", key: "contactNumber", width: 18, align: "center" as const },
  { header: "NIC / Passport", key: "nicOrPassport", width: 20, align: "center" as const },
  { header: "Employee Type", key: "employeeType", width: 15, align: "center" as const },
  { header: "Position Applied For", key: "positionAppliedFor", width: 26, align: "left" as const },
  { header: "Designation", key: "designation", width: 24, align: "left" as const },
  { header: "Division", key: "division", width: 24, align: "left" as const },
  { header: "Sub-Division", key: "subdivision", width: 24, align: "left" as const },
  { header: "Employment Type", key: "employmentType", width: 18, align: "center" as const },
  { header: "Work Location", key: "workLocation", width: 18, align: "left" as const },
  { header: "Commencement Date", key: "commencementDate", width: 20, align: "center" as const },
  { header: "Contract End Date", key: "contractEndDate", width: 18, align: "center" as const },
  { header: "Created Date", key: "createdAt", width: 16, align: "center" as const },
  { header: "Updated Date", key: "updatedAt", width: 16, align: "center" as const },
];

const safeStr = (val: unknown): string => {
  if (val == null || val === "") return "—";
  if (typeof val === "object") {
    const o = val as Record<string, unknown>;
    if (o?.title != null) return String(o.title);
    if (o?.name != null) return String(o.name);
    return "—";
  }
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

const formatDesignation = (val: unknown): string => {
  if (!val) return "—";
  if (typeof val === "object") {
    const o = val as Record<string, unknown>;
    return String(o.title || o.name || "—");
  }
  return String(val);
};

export async function exportOnboardingReviewerToExcel(
  candidates: OnboardingReviewerExportCandidate[],
  divisionNames: Record<string, string> = {},
  subdivisionNames: Record<string, string> = {},
  sheetTitle = "Onboarding Reviewer Total",
  filenamePrefix = "Onboarding_Reviewer_Total",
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
    ws.addRow({ rowNum: "—", fullName: "No candidates found" });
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

      const divisionDisplay =
        divisionNames[c.divisionCode] && divisionNames[c.divisionCode] !== c.divisionCode
          ? `${divisionNames[c.divisionCode]} (${c.divisionCode})`
          : safeStr(c.divisionCode);

      const subDivisionDisplay = c.subdivisionCode
        ? subdivisionNames[c.subdivisionCode] &&
          subdivisionNames[c.subdivisionCode] !== c.subdivisionCode
          ? `${subdivisionNames[c.subdivisionCode]} (${c.subdivisionCode})`
          : safeStr(c.subdivisionCode)
        : "—";

      ws.addRow({
        rowNum,
        employeeId: safeStr(c.employeeId),
        employeeNo: safeStr(c.employeeNo),
        fullName: safeStr(c.fullName),
        nameWithInitials: safeStr(c.nameWithInitials),
        email: safeStr(c.email),
        contactNumber: safeStr(c.contactNumber),
        nicOrPassport: safeStr(c.nicOrPassport),
        employeeType: c.isExpat ? "Expat" : "Local",
        positionAppliedFor: safeStr(c.positionAppliedFor),
        designation: formatDesignation(c.designation),
        division: divisionDisplay,
        subdivision: subDivisionDisplay,
        employmentType: safeStr(c.employmentType),
        workLocation: safeStr(c.workLocation),
        commencementDate: formatExportDate(c.commencementDate),
        contractEndDate: formatExportDate(c.contractEndDate),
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

