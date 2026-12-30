import ExcelJS from "exceljs";
import { downloadBlob } from "@/utils/downloadBlob";
import type { ApiDivision } from "@/types/division-data";

const EXPORT_COLUMNS = [
  { header: "#", key: "rowNum", width: 6, align: "center" as const },
  { header: "Company Name", key: "companyName", width: 28, align: "left" as const },
  { header: "Product Code", key: "productCode", width: 16, align: "center" as const },
  { header: "Status", key: "status", width: 14, align: "center" as const },
  { header: "Registration No", key: "registrationNumber", width: 20, align: "center" as const },
  { header: "Email", key: "email", width: 30, align: "left" as const },
  { header: "Phone", key: "phone", width: 18, align: "center" as const },
  { header: "Owner Name", key: "ownerName", width: 22, align: "left" as const },
  { header: "Address", key: "address", width: 32, align: "left" as const },
  { header: "Country", key: "countryName", width: 18, align: "center" as const },
  { header: "Sub-Divisions Count", key: "subDivisionsCount", width: 20, align: "center" as const },
  { header: "Sub-Divisions", key: "subDivisionsList", width: 36, align: "left" as const },
  { header: "Users Count", key: "usersCount", width: 14, align: "center" as const },
  { header: "Signed Date", key: "signedDate", width: 16, align: "center" as const },
  { header: "Validity Period", key: "agreementValidityPeriod", width: 18, align: "center" as const },
  { header: "Created Date", key: "createdAt", width: 16, align: "center" as const },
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

export async function exportDivisionsToExcel(
  divisions: ApiDivision[],
  sheetTitle = "Division Management",
  filenamePrefix = "Division_Management",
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

  if (divisions.length === 0) {
    ws.addRow({ rowNum: "—", companyName: "No divisions found" });
    ws.mergeCells(2, 1, 2, EXPORT_COLUMNS.length);
    const emptyCell = ws.getCell(2, 1);
    emptyCell.value = `No divisions found under "${sheetTitle}".`;
    emptyCell.alignment = { horizontal: "center", vertical: "middle" };
    emptyCell.font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF64748B" } };
  } else {
    divisions.forEach((d, index) => {
      const rowNum = index + 1;
      const isEven = index % 2 === 0;
      const rowBg = isEven ? "FFFFFFFF" : "FFF8FAFC";

      const subDivsList =
        d.subDivisions && d.subDivisions.length > 0
          ? d.subDivisions
              .map((s) => (s.lobCode ? `${s.lobName} (${s.lobCode})` : s.lobName))
              .join(", ")
          : "—";

      ws.addRow({
        rowNum,
        companyName: safeStr(d.companyName),
        productCode: safeStr(d.productCode),
        status: d.isActive ? "Active" : "Inactive",
        registrationNumber: safeStr(d.registrationNumber),
        email: safeStr(d.email),
        phone: safeStr(d.phone),
        ownerName: safeStr(d.ownerName),
        address: safeStr(d.address),
        countryName: safeStr(d.countryName),
        subDivisionsCount: d.subDivisions?.length ?? 0,
        subDivisionsList: subDivsList,
        usersCount: d.userDivisionScopes?.length ?? 0,
        signedDate: formatExportDate(d.signedDate),
        agreementValidityPeriod: safeStr(d.agreementValidityPeriod),
        createdAt: formatExportDate(d.createdAt),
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

