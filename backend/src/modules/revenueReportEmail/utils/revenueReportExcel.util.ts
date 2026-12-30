// Styled Excel for the emailed HR / Visa revenue reports — same layout as the in-app export.
import fs from "fs";
import path from "path";
import ExcelJS from "exceljs";
import {
  REVENUE_REPORT_TITLES,
  type RevenueReportApproval,
  type RevenueReportData,
  type RevenueReportType,
} from "../types/revenueReportEmail.types";
import {
  BLANK_SIGN_LINE,
  HANDED_OVER_LABEL,
  VISA_FIGURE_COUNT,
  VISA_REVENUE_COLUMN_GROUPS,
  buildSignOffs,
  decodeSignature,
  formatRole,
  visaRevenueFigures,
  type SignOff,
} from "./revenueReportLayout.util";

export const LOGO_PATH = path.join(process.cwd(), "public", "PortCityBpo.png");

export function readLogo(): Buffer | null {
  try {
    return fs.readFileSync(LOGO_PATH);
  } catch {
    return null;
  }
}

const SALARY_NUM_FMT = "#,##0.00";
const NAVY = "FF1E3A5F";

export async function buildRevenueReportExcel(
  report: RevenueReportData,
  approvals: RevenueReportApproval[],
  type: RevenueReportType,
): Promise<Buffer> {
  const isVisa = type === "VISA";
  const title = REVENUE_REPORT_TITLES[type];
  // Figure columns start at F
  const figureCol = (i: number) => String.fromCharCode("F".charCodeAt(0) + i);
  const lastCol = isVisa ? figureCol(VISA_FIGURE_COUNT - 1) : "J";
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(title, { views: [{ showGridLines: true }] });

  ws.columns = [
    { width: 3 }, // A gutter
    { width: 16 }, // B Product Code
    { width: 16 }, // C LOB Code
    { width: 28 }, // D Client Name
    { width: 22 }, // E Sub Division Name
    { width: 14 }, // F
    { width: 16 }, // G
    { width: 10 }, // H
    { width: 10 }, // I
    { width: 14 }, // J
    { width: 16 }, // K signature block only
  ];
  if (isVisa) {
    for (let i = 0; i < VISA_FIGURE_COUNT; i++) ws.getColumn(figureCol(i)).width = 12;
  }

  const logo = readLogo();
  if (logo) {
    const imageId = wb.addImage({ buffer: logo as any, extension: "png" });
    ws.addImage(imageId, { tl: { col: 10.2, row: 0.35 }, ext: { width: 95, height: 80 } });
  }

  // Meta block (rows 2–4)
  const meta: Array<[string, string]> = [
    ["Report run date", report.reportMeta.runDate],
    ["Report run at time", report.reportMeta.runTime],
    ["Report period", report.reportMeta.reportPeriod],
  ];
  meta.forEach(([label, val], i) => {
    const r = 2 + i;
    const b = ws.getCell(`B${r}`);
    b.value = label;
    b.font = { name: "Calibri", size: 10, bold: true };
    const c = ws.getCell(`C${r}`);
    c.value = val;
    c.font = { name: "Calibri", size: 10 };
    c.alignment = { horizontal: "left", vertical: "middle" };
  });

  // Title bar
  const titleRow = 6;
  ws.mergeCells(`B${titleRow}:${lastCol}${titleRow}`);
  const titleCell = ws.getCell(`B${titleRow}`);
  titleCell.value = title.toUpperCase();
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
  titleCell.font = { name: "Calibri", size: 12, bold: true, color: { argb: "FFFFFFFF" } };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };

  const headerFill: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
  const headerFont: Partial<ExcelJS.Font> = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
  const borderColor = { argb: "FFBFBFBF" };
  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: "thin", color: borderColor },
    left: { style: "thin", color: borderColor },
    bottom: { style: "thin", color: borderColor },
    right: { style: "thin", color: borderColor },
  };

  const headerTopRow = 8;
  const headerBottomRow = 9;
  const dataStartRow = 10;

  for (const col of ["B", "C", "D", "E"]) ws.mergeCells(`${col}${headerTopRow}:${col}${headerBottomRow}`);

  const topLabels: Array<[string, string]> = [
    [`B${headerTopRow}`, "Product Code\n(Client Code)"],
    [`C${headerTopRow}`, "LOB Code\n(Sub Division Code)"],
    [`D${headerTopRow}`, "Client Name"],
    [`E${headerTopRow}`, "Sub Division Name"],
  ];
  const subHeaders: Array<[string, string]> = [];

  if (isVisa) {
    let i = 0;
    for (const group of VISA_REVENUE_COLUMN_GROUPS) {
      const first = figureCol(i);
      if (group.columns.length > 1) {
        ws.mergeCells(`${first}${headerTopRow}:${figureCol(i + group.columns.length - 1)}${headerTopRow}`);
        group.columns.forEach((c, j) => subHeaders.push([`${figureCol(i + j)}${headerBottomRow}`, c.label ?? ""]));
      } else {
        ws.mergeCells(`${first}${headerTopRow}:${first}${headerBottomRow}`);
      }
      topLabels.push([`${first}${headerTopRow}`, group.label]);
      i += group.columns.length;
    }
  } else {
    ws.mergeCells(`F${headerTopRow}:F${headerBottomRow}`);
    ws.mergeCells(`G${headerTopRow}:H${headerTopRow}`);
    ws.mergeCells(`I${headerTopRow}:J${headerTopRow}`);
    topLabels.push(
      [`F${headerTopRow}`, "Salaries\n(Value $)"],
      [`G${headerTopRow}`, "Onboarding (Headcount)"],
      [`I${headerTopRow}`, "HRM (Headcount)"],
    );
    subHeaders.push(
      [`G${headerBottomRow}`, "Local"],
      [`H${headerBottomRow}`, "Expat"],
      [`I${headerBottomRow}`, "Local"],
      [`J${headerBottomRow}`, "Expat"],
    );
  }

  for (const [addr, val] of [...topLabels, ...subHeaders]) {
    const cell = ws.getCell(addr);
    cell.value = val;
    cell.fill = headerFill;
    cell.font = headerFont;
  }

  const headerCols = [
    "B", "C", "D", "E",
    ...(isVisa ? Array.from({ length: VISA_FIGURE_COUNT }, (_, i) => figureCol(i)) : ["F", "G", "H", "I", "J"]),
  ];
  for (let r = headerTopRow; r <= headerBottomRow; r++) {
    for (const col of headerCols) {
      const cell = ws.getCell(`${col}${r}`);
      cell.border = thinBorder;
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    }
  }

  const altFill: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF5F7FA" } };
  const dash = (v: number) => (v === 0 ? "-" : v);

  report.rows.forEach((row, i) => {
    const r = dataStartRow + i;
    const fill = i % 2 === 0 ? altFill : undefined;
    const set = (addr: string, value: string | number, align: "left" | "center" = "left") => {
      const c = ws.getCell(addr);
      c.value = typeof value === "number" ? dash(value) : value;
      c.font = { name: "Calibri", size: 10 };
      c.alignment = { horizontal: align, vertical: "middle", wrapText: true };
      if (fill) c.fill = fill;
      c.border = thinBorder;
    };
    set(`B${r}`, row.divisionCode);
    set(`C${r}`, row.subdivisionCode);
    set(`D${r}`, row.clientName);
    set(`E${r}`, row.subdivisionName);
    if (isVisa) {
      visaRevenueFigures(row.visa).forEach((value, j) => set(`${figureCol(j)}${r}`, value, "center"));
    } else {
      set(`F${r}`, row.salaries, "center");
      ws.getCell(`F${r}`).numFmt = SALARY_NUM_FMT;
      set(`G${r}`, row.onboarding.local, "center");
      set(`H${r}`, row.onboarding.expat, "center");
      set(`I${r}`, row.hrm.local, "center");
      set(`J${r}`, row.hrm.expat, "center");
    }
  });

  // Totals row
  const totRow = dataStartRow + report.rows.length;
  ws.mergeCells(`B${totRow}:E${totRow}`);
  const totalsFill: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EDF5" } };
  const totalLabelCell = ws.getCell(`B${totRow}`);
  totalLabelCell.value = "Total";
  totalLabelCell.fill = totalsFill;
  totalLabelCell.font = { name: "Calibri", size: 11, bold: true, color: { argb: NAVY } };
  totalLabelCell.alignment = { horizontal: "right", vertical: "middle" };
  totalLabelCell.border = thinBorder;

  const totalsMap: Array<[string, number]> = isVisa
    ? visaRevenueFigures(report.totals.visa).map((value, j) => [`${figureCol(j)}${totRow}`, value])
    : [
        [`F${totRow}`, report.totals.salaries],
        [`G${totRow}`, report.totals.onboarding.local],
        [`H${totRow}`, report.totals.onboarding.expat],
        [`I${totRow}`, report.totals.hrm.local],
        [`J${totRow}`, report.totals.hrm.expat],
      ];
  for (const [addr, val] of totalsMap) {
    const c = ws.getCell(addr);
    c.value = dash(val);
    c.fill = totalsFill;
    c.font = { name: "Calibri", size: 11, bold: true };
    c.alignment = { horizontal: "center", vertical: "middle" };
    c.border = thinBorder;
  }
  if (!isVisa) ws.getCell(`F${totRow}`).numFmt = SALARY_NUM_FMT;

  // Signature section
  const { signers, finance, handedOverDate } = buildSignOffs(approvals, type);
  let sigRow = totRow + 3;

  const writeSignOffRow = (pair: SignOff[]) => {
    pair.forEach(({ heading, approval }, colIdx) => {
      const isLeft = colIdx === 0;
      const labelCol = isLeft ? "B" : "G";
      const valStart = isLeft ? "C" : "H";
      const valEnd = isLeft ? "F" : "K";
      const imgColIdx = isLeft ? 1 : 6;

      ws.mergeCells(`${labelCol}${sigRow}:${valEnd}${sigRow}`);
      const stepCell = ws.getCell(`${labelCol}${sigRow}`);
      stepCell.value = heading;
      stepCell.font = { name: "Calibri", size: 10, bold: true };

      const nameLabelCell = ws.getCell(`${labelCol}${sigRow + 1}`);
      nameLabelCell.value = "Name :";
      nameLabelCell.font = { name: "Calibri", size: 9, bold: true };
      ws.mergeCells(`${valStart}${sigRow + 1}:${valEnd}${sigRow + 1}`);
      const nameValCell = ws.getCell(`${valStart}${sigRow + 1}`);
      nameValCell.value = approval ? approval.approverName ?? "—" : "";
      nameValCell.font = { name: "Calibri", size: 9 };

      const desLabelCell = ws.getCell(`${labelCol}${sigRow + 2}`);
      desLabelCell.value = "Designation :";
      desLabelCell.font = { name: "Calibri", size: 9, bold: true };
      ws.mergeCells(`${valStart}${sigRow + 2}:${valEnd}${sigRow + 2}`);
      const desValCell = ws.getCell(`${valStart}${sigRow + 2}`);
      desValCell.value = approval ? formatRole(approval.approverRole) : "";
      desValCell.font = { name: "Calibri", size: 9, italic: true };

      const signature = approval?.signatureData ? decodeSignature(approval.signatureData) : null;
      if (signature) {
        try {
          const imgId = wb.addImage({ buffer: signature.buffer as any, extension: signature.ext });
          ws.addImage(imgId, { tl: { col: imgColIdx, row: sigRow + 3 }, ext: { width: 130, height: 42 } });
        } catch {
          /* ignore bad image data */
        }
      }

      const sigLabelCell = ws.getCell(`${labelCol}${sigRow + 7}`);
      sigLabelCell.value = approval ? "Signature :" : `Signature : ${BLANK_SIGN_LINE}`;
      sigLabelCell.font = { name: "Calibri", size: 9 };
    });

    [16, 16, 16, 6, 20, 20, 10, 16].forEach((h, i) => (ws.getRow(sigRow + i).height = h));
    sigRow += 10;
  };

  for (let i = 0; i < signers.length; i += 2) writeSignOffRow(signers.slice(i, i + 2));

  ws.mergeCells(`B${sigRow}:D${sigRow}`);
  const handedOverLabel = ws.getCell(`B${sigRow}`);
  handedOverLabel.value = HANDED_OVER_LABEL;
  handedOverLabel.font = { name: "Calibri", size: 10, bold: true };
  const handedOverValue = ws.getCell(`E${sigRow}`);
  handedOverValue.value = handedOverDate;
  handedOverValue.font = { name: "Calibri", size: 10 };
  sigRow += 2;

  writeSignOffRow([finance]);

  return Buffer.from(await wb.xlsx.writeBuffer());
}
