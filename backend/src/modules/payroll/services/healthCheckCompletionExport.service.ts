import ExcelJS from "exceljs";

const LIGHT_BLUE = "FFB4C6E7";

const HEALTH_CHECK_COMPLETION_COLUMNS = [
  { header: "Subdivision", key: "subdivision" },
  { header: "Employee No", key: "employeeNo" },
  { header: "Full Name", key: "fullName" },
  { header: "NIC/Passport", key: "nicOrPassport" },
  { header: "Health Check Completion Date", key: "appointmentDate" }
] as const;

export type HealthCheckCompletionRow = Record<
  (typeof HEALTH_CHECK_COMPLETION_COLUMNS)[number]["key"],
  string
>;

export async function generateHealthCheckCompletionExcel(
  rows: HealthCheckCompletionRow[],
  sheetName = "Health Check Completion",
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sonar HR";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sheetName);
  sheet.columns = HEALTH_CHECK_COMPLETION_COLUMNS.map((col) => ({
    header: col.header,
    key: col.key,
    width: Math.min(Math.max(col.header.length + 2, 14), 40),
  }));

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, size: 10 };
  headerRow.alignment = { vertical: "middle", wrapText: true };
  HEALTH_CHECK_COMPLETION_COLUMNS.forEach((_col, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: LIGHT_BLUE } };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });
  headerRow.height = 24;

  rows.forEach((row) => {
    const sheetRow = sheet.addRow(
      HEALTH_CHECK_COMPLETION_COLUMNS.map((col) => row[col.key] ?? ""),
    );
    sheetRow.font = { size: 10 };
    sheetRow.alignment = { vertical: "top", wrapText: true };
  });

  sheet.views = [{ state: "frozen", ySplit: 1 }];

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
