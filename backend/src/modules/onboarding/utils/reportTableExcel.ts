import ExcelJS from "exceljs";
import type { PdfTable } from "./reportTablePdf";

const HEADER_FILL = "FFDDEBF7";

/**
 * Writes the same table definitions the PDF export uses to an Excel
 * workbook — one worksheet per table — so a report defines its tables once
 * and gets both download formats.
 */
export async function generateReportTablesExcel(tables: PdfTable[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sonar HR";
  workbook.created = new Date();

  for (const table of tables) {
    // Excel sheet names: max 31 chars, no []:*?/\
    const sheet = workbook.addWorksheet(table.title.replace(/[[\]:*?/\\]/g, "-").slice(0, 31));
    sheet.columns = table.columns.map((c) => ({
      header: c.header,
      width: Math.max(10, Math.round(c.width * 9)),
    }));

    const header = sheet.getRow(1);
    header.font = { bold: true, size: 10 };
    header.alignment = { vertical: "middle", wrapText: true };
    header.height = 28;
    header.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
      cell.border = {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "thin" },
        right: { style: "thin" },
      };
    });

    table.rows.forEach((row) => sheet.addRow(row));
  }

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
