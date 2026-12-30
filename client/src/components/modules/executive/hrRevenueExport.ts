/* eslint-disable @typescript-eslint/no-explicit-any */
import ExcelJS from "exceljs";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { HRRevenueReport, VisaRevenueCounts } from "@/api/executives";
import type { BillingApprovalRecord } from "@/api/super-admin";
import { approverDesignation } from "@/utils/billingApprover";
import { formatDateShort } from "@/utils/date-format";

export type ApproverInfo = Pick<
  BillingApprovalRecord,
  "stepOrder" | "action" | "approverName" | "approverRole" | "signatureData" | "approvedAt" | "isVersionApproval"
>;

export type RevenueReportType = "HR" | "VISA";

export const REVENUE_REPORT_TITLES: Record<RevenueReportType, string> = {
  HR: "HR Revenue Report",
  VISA: "Visa Revenue Report",
};

// ─── Visa columns ─────────────────────────────────────────────────────────────

interface VisaRevenueColumnGroup {
  label: string;
  // Sub-headers; a group with one unnamed column spans both header rows
  columns: { label?: string; value: (v: VisaRevenueCounts) => number }[];
}

// Visa Revenue Report figure columns in template order, shared by the page and both exports
export const VISA_REVENUE_COLUMN_GROUPS: VisaRevenueColumnGroup[] = [
  {
    label: "Resident Visa (Headcount)",
    columns: [
      { label: "1 Year", value: (v) => v.residentVisa.oneYear },
      { label: "2 Years", value: (v) => v.residentVisa.twoYears },
      { label: "3 Years", value: (v) => v.residentVisa.threeYears },
    ],
  },
  {
    label: "RRV (Headcount)",
    columns: [
      { label: "1 Year", value: (v) => v.rrv.oneYear },
      { label: "2 Years", value: (v) => v.rrv.twoYears },
      { label: "3 Years", value: (v) => v.rrv.threeYears },
    ],
  },
  { label: "Penalty (Headcount)", columns: [{ value: (v) => v.penalty }] },
  { label: "Total Resident Visa (RV + RRV)", columns: [{ value: (v) => v.residentVisaTotal }] },
  { label: "LE (Headcount)", columns: [{ value: (v) => v.landingEndorsement }] },
  { label: "EV (Headcount)", columns: [{ value: (v) => v.entryVisa }] },
];

export const visaRevenueFigures = (v: VisaRevenueCounts) =>
  VISA_REVENUE_COLUMN_GROUPS.flatMap((g) => g.columns.map((c) => c.value(v)));

export const VISA_REVENUE_SUB_HEADERS = VISA_REVENUE_COLUMN_GROUPS.flatMap((g) =>
  g.columns.length > 1 ? g.columns.map((c) => c.label ?? "") : [],
);

const revenueFileName =(type: RevenueReportType, period: string, ext: string) =>
  `${REVENUE_REPORT_TITLES[type].replace(/\s+/g, "_")}_${period.replace(/\s+/g, "_")}.${ext}`;

function formatRole(role: string | null): string {
  if (!role) return "—";
  const designation = approverDesignation(role);
  if (designation && designation !== role) return designation;
  return role.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

// ─── Sign-off blocks ──────────────────────────────────────────────────────────

const FINANCE_ROLES = ["FINANCE_TEAM", "FINANCE_HEAD"];
export const HANDED_OVER_LABEL = "Date handed over to Finance :";
export const FINANCE_ACCEPTED_HEADING = "Finance department (Accepted by)";

const PREPARED_BY_HEADINGS: Record<RevenueReportType, string> = {
  HR: "Prepared by (Salaries / HRM / Onboarding)",
  VISA: "Prepared by (Visa)",
};

interface SignOff {
  heading: string;
  // Left out for a block still waiting to be signed, which prints blank
  approval?: ApproverInfo;
}

const BLANK_SIGN_LINE = "…..................................";

// The latest approval of each step: a rejection is not a sign-off, and a step approved
// again after a rejection signs once. Finance comes apart because the template puts the
// handover date before it, and that date is when the step before Finance approved.
// Both always print, as the template has them; blank until Finance accepts.
function buildSignOffs(approvals: ApproverInfo[] = [], type: RevenueReportType) {
  const latestByStep = new Map<number, ApproverInfo>();
  for (const a of approvals) {
    if (a.action === "APPROVED" && !a.isVersionApproval) latestByStep.set(a.stepOrder, a);
  }
  const approved = [...latestByStep.values()].sort((a, b) => a.stepOrder - b.stepOrder);
  const financeApproval = approved.find((a) => FINANCE_ROLES.includes(a.approverRole ?? ""));
  const signers: SignOff[] = approved
    .filter((a) => a !== financeApproval)
    .map((approval) => ({
      heading: approval.stepOrder === 1 ? PREPARED_BY_HEADINGS[type] : "Reviewed by",
      approval,
    }));
  const lastSignerApproval = signers[signers.length - 1]?.approval;

  return {
    signers,
    finance: { heading: FINANCE_ACCEPTED_HEADING, approval: financeApproval } as SignOff,
    handedOverDate:
      financeApproval && lastSignerApproval ? formatDateShort(lastSignerApproval.approvedAt) : BLANK_SIGN_LINE,
  };
}

// ─── Excel Export ─────────────────────────────────────────────────────────────

function downloadBuffer(buffer: ArrayBuffer, filename: string) {
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function tryFetchArrayBuffer(url: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

const SALARY_NUM_FMT = "#,##0.00";

const formatSalary = (value: number) =>
  value === 0 ? "-" : value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Styled excel export for the HR and Visa revenue reports
export async function exportHRRevenueExcelStyled(
  report: HRRevenueReport,
  approvals?: ApproverInfo[],
  type: RevenueReportType = "HR",
) {
  const isVisa = type === "VISA";
  const title = REVENUE_REPORT_TITLES[type];
  // Figure columns start at F
  const figureCol = (i: number) => String.fromCharCode("F".charCodeAt(0) + i);
  const visaFigureCount = VISA_REVENUE_COLUMN_GROUPS.reduce((n, g) => n + g.columns.length, 0);
  const lastCol = isVisa ? figureCol(visaFigureCount - 1) : "J";
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(title, {
    views: [{ showGridLines: true }],
  });

  // Column widths A..K
  ws.columns = [
    { width: 3 }, // A gutter
    { width: 16 }, // B Product Code
    { width: 16 }, // C LOB Code
    { width: 28 }, // D Client Name
    { width: 22 }, // E Sub Division Name
    { width: 14 }, // F Salaries / Resident Visa
    { width: 16 }, // G Onboarding Local / Landing Endorsements (matches col B for signature label alignment)
    { width: 10 }, // H Onboarding Expat
    { width: 10 }, // I HRM Local
    { width: 14 }, // J HRM Expat
    { width: 16 }, // K signature block only
  ];
  if (isVisa) {
    for (let i = 0; i < visaFigureCount; i++) ws.getColumn(figureCol(i)).width = 12;
  }

  // Logo (top-left)
  const logo = await tryFetchArrayBuffer("/brand.png");
  if (logo) {
    const imageId = wb.addImage({
      base64: arrayBufferToBase64(logo),
      extension: "png",
    });
    ws.addImage(imageId, {
      // Move to top-right so it doesn't overlap the left header/table area.
      tl: { col: 10.2, row: 0.35 },
      ext: { width: 95, height: 80 },
    });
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
  titleCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1E3A5F" },
  };
  titleCell.font = {
    name: "Calibri",
    size: 12,
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };

  // Header/table styling
  const headerFill = {
    type: "pattern" as const,
    pattern: "solid" as const,
    fgColor: { argb: "FF1E3A5F" },
  };
  const headerFont = {
    name: "Calibri",
    size: 10,
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  const borderColor = { argb: "FFBFBFBF" };
  const thinBorder = {
    top: { style: "thin" as const, color: borderColor },
    left: { style: "thin" as const, color: borderColor },
    bottom: { style: "thin" as const, color: borderColor },
    right: { style: "thin" as const, color: borderColor },
  };

  const headerTopRow = 8;
  const headerBottomRow = 9;
  const dataStartRow = 10;

  // Merge structure
  ws.mergeCells(`B${headerTopRow}:B${headerBottomRow}`);
  ws.mergeCells(`C${headerTopRow}:C${headerBottomRow}`);
  ws.mergeCells(`D${headerTopRow}:D${headerBottomRow}`);
  ws.mergeCells(`E${headerTopRow}:E${headerBottomRow}`);

  const topLabels: Array<[string, string]> = [
    [`B${headerTopRow}`, "Product Code\n(Client Code)"],
    [`C${headerTopRow}`, "LOB Code\n(Sub Division Code)"],
    [`D${headerTopRow}`, "Client Name"],
    [`E${headerTopRow}`, "Sub Division Name"],
  ];
  // Sub-headers (Local/Expat, or the visa years)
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
  topLabels.forEach(([addr, val]) => {
    const cell = ws.getCell(addr);
    cell.value = val;
    cell.fill = headerFill;
    cell.font = headerFont;
    cell.alignment = {
      horizontal: "center",
      vertical: "middle",
      wrapText: true,
    };
    cell.border = thinBorder;
  });

  subHeaders.forEach(([addr, val]) => {
    const cell = ws.getCell(addr);
    cell.value = val;
    cell.fill = headerFill;
    cell.font = headerFont;
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = thinBorder;
  });

  // Borders for the header range
  const headerCols = [
    "B", "C", "D", "E",
    ...(isVisa ? Array.from({ length: visaFigureCount }, (_, i) => figureCol(i)) : ["F", "G", "H", "I", "J"]),
  ];
  for (let r = headerTopRow; r <= headerBottomRow; r++) {
    for (const col of headerCols) {
      const cell = ws.getCell(`${col}${r}`);
      cell.border = thinBorder;
      cell.alignment = {
        horizontal: "center",
        vertical: "middle",
        wrapText: true,
      };
    }
  }

  const altFill = {
    type: "pattern" as const,
    pattern: "solid" as const,
    fgColor: { argb: "FFF5F7FA" },
  };
  const dash = (v: number) => (v === 0 ? "-" : v);

  // Data rows
  report.rows.forEach((row, i) => {
    const r = dataStartRow + i;
    const fill = i % 2 === 0 ? altFill : undefined;
    const set = (
      addr: string,
      value: any,
      align: "left" | "center" = "left",
    ) => {
      const c = ws.getCell(addr);
      c.value = typeof value === "number" ? dash(value) : value;
      c.font = { name: "Calibri", size: 10 };
      c.alignment = { horizontal: align, vertical: "middle", wrapText: true };
      if (fill) c.fill = fill;
      c.border = thinBorder;
    };
    set(`B${r}`, row.divisionCode, "left");
    set(`C${r}`, row.subdivisionCode, "left");
    set(`D${r}`, row.clientName, "left");
    set(`E${r}`, row.subdivisionName, "left");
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
  const totalsFill = {
    type: "pattern" as const,
    pattern: "solid" as const,
    fgColor: { argb: "FFE8EDF5" },
  };
  const totalLabelCell = ws.getCell(`B${totRow}`);
  totalLabelCell.value = "Total";
  totalLabelCell.fill = totalsFill;
  totalLabelCell.font = {
    name: "Calibri",
    size: 11,
    bold: true,
    color: { argb: "FF1E3A5F" },
  };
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
  totalsMap.forEach(([addr, val]) => {
    const c = ws.getCell(addr);
    c.value = dash(val);
    c.fill = totalsFill;
    c.font = { name: "Calibri", size: 11, bold: true };
    c.alignment = { horizontal: "center", vertical: "middle" };
    c.border = thinBorder;
  });
  if (!isVisa) ws.getCell(`F${totRow}`).numFmt = SALARY_NUM_FMT;

  // Signature section
  const { signers, finance, handedOverDate } = buildSignOffs(approvals, type);
  let sigRow = totRow + 3;

  const writeSignOffRow = (pair: SignOff[]) => {
    for (let colIdx = 0; colIdx < pair.length; colIdx++) {
      const { heading, approval } = pair[colIdx];
      const isLeft = colIdx === 0;
      // Both sections use a single label column of equal width (B=16, G=16)
      const labelCol  = isLeft ? "B" : "G";
      const valStart  = isLeft ? "C" : "H";
      const valEnd    = isLeft ? "F" : "K";
      const imgColIdx = isLeft ? 1 : 6; // 0-based: B=1, G=6

      // Section title — full section width
      ws.mergeCells(`${labelCol}${sigRow}:${valEnd}${sigRow}`);
      const stepCell = ws.getCell(`${labelCol}${sigRow}`);
      stepCell.value = heading;
      stepCell.font = { name: "Calibri", size: 10, bold: true };
      stepCell.alignment = { horizontal: "left", vertical: "middle" };

      // Name row
      const nameLabelCell = ws.getCell(`${labelCol}${sigRow + 1}`);
      nameLabelCell.value = "Name :";
      nameLabelCell.font = { name: "Calibri", size: 9, bold: true };
      nameLabelCell.alignment = { horizontal: "left", vertical: "middle" };

      ws.mergeCells(`${valStart}${sigRow + 1}:${valEnd}${sigRow + 1}`);
      const nameValCell = ws.getCell(`${valStart}${sigRow + 1}`);
      nameValCell.value = approval ? approval.approverName ?? "—" : "";
      nameValCell.font = { name: "Calibri", size: 9 };
      nameValCell.alignment = { horizontal: "left", vertical: "middle", wrapText: true };

      // Designation row
      const desLabelCell = ws.getCell(`${labelCol}${sigRow + 2}`);
      desLabelCell.value = "Designation :";
      desLabelCell.font = { name: "Calibri", size: 9, bold: true };
      desLabelCell.alignment = { horizontal: "left", vertical: "middle" };

      ws.mergeCells(`${valStart}${sigRow + 2}:${valEnd}${sigRow + 2}`);
      const desValCell = ws.getCell(`${valStart}${sigRow + 2}`);
      desValCell.value = approval ? formatRole(approval.approverRole) : "";
      desValCell.font = { name: "Calibri", size: 9, italic: true };
      desValCell.alignment = { horizontal: "left", vertical: "middle", wrapText: true };

      if (approval?.signatureData) {
        try {
          const base64 = approval.signatureData.replace(/^data:image\/\w+;base64,/, "");
          const ext = approval.signatureData.includes("image/png") ? "png" : "jpeg";
          const imgId = wb.addImage({ base64, extension: ext as "png" | "jpeg" });
          ws.addImage(imgId, {
            tl: { col: imgColIdx, row: sigRow + 3 },
            ext: { width: 130, height: 42 },
          });
        } catch { /* ignore bad image data */ }
      }

      const sigLabelCell = ws.getCell(`${labelCol}${sigRow + 7}`);
      sigLabelCell.value = approval ? "Signature :" : `Signature : ${BLANK_SIGN_LINE}`;
      sigLabelCell.font = { name: "Calibri", size: 9 };
      sigLabelCell.alignment = { horizontal: "left", vertical: "middle" };
    }

    // Row heights for the entire signature block
    ws.getRow(sigRow).height = 16;
    ws.getRow(sigRow + 1).height = 16;
    ws.getRow(sigRow + 2).height = 16;
    ws.getRow(sigRow + 3).height = 6;   // spacer before image
    ws.getRow(sigRow + 4).height = 20;
    ws.getRow(sigRow + 5).height = 20;
    ws.getRow(sigRow + 6).height = 10;  // gap after image
    ws.getRow(sigRow + 7).height = 16;

    sigRow += 10;
  };

  for (let i = 0; i < signers.length; i += 2) writeSignOffRow(signers.slice(i, i + 2));

  if (handedOverDate) {
    ws.mergeCells(`B${sigRow}:D${sigRow}`);
    const handedOverLabel = ws.getCell(`B${sigRow}`);
    handedOverLabel.value = HANDED_OVER_LABEL;
    handedOverLabel.font = { name: "Calibri", size: 10, bold: true };
    handedOverLabel.alignment = { horizontal: "left", vertical: "middle" };
    const handedOverValue = ws.getCell(`E${sigRow}`);
    handedOverValue.value = handedOverDate;
    handedOverValue.font = { name: "Calibri", size: 10 };
    handedOverValue.alignment = { horizontal: "left", vertical: "middle" };
    sigRow += 2;
  }

  if (finance) writeSignOffRow([finance]);

  const buf = await wb.xlsx.writeBuffer();
  downloadBuffer(
    buf as ArrayBuffer,
    revenueFileName(type, report.reportMeta.reportPeriod, "xlsx"),
  );
}

// ─── PDF Export ───────────────────────────────────────────────────────────────

export function exportHRRevenuePDF(
  report: HRRevenueReport,
  approvals?: ApproverInfo[],
  type: RevenueReportType = "HR",
) {
  const isVisa = type === "VISA";
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a3" });
  const W = doc.internal.pageSize.getWidth();

  // Title
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 58, 95);
  doc.text(REVENUE_REPORT_TITLES[type].toUpperCase(), W / 2, 14, { align: "center" });
  doc.setTextColor(0, 0, 0);

  // Meta block
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  const meta = [
    ["Report run date", report.reportMeta.runDate],
    ["Report run at time", report.reportMeta.runTime],
    ["Report period", report.reportMeta.reportPeriod],
  ];
  meta.forEach(([label, val], i) => {
    doc.setFont("helvetica", "bold");
    doc.text(`${label}`, 14, 22 + i * 5);
    doc.setFont("helvetica", "normal");
    doc.text(`:  ${val}`, 60, 22 + i * 5);
  });

  // Table
  autoTable(doc, {
    startY: 40,
    head: [
      [
        { content: "Product Code\n(Client Code)", rowSpan: 2 },
        { content: "LOB Code\n(Sub Division Code)", rowSpan: 2 },
        { content: "Client Name", rowSpan: 2 },
        { content: "Sub Division Name", rowSpan: 2 },
        ...(isVisa
          ? VISA_REVENUE_COLUMN_GROUPS.map((g) =>
              g.columns.length > 1 ? { content: g.label, colSpan: g.columns.length } : { content: g.label, rowSpan: 2 },
            )
          : [
              { content: "Salaries\n(Value $)", rowSpan: 2 },
              { content: "Onboarding (Headcount)", colSpan: 2 },
              { content: "HRM (Headcount)", colSpan: 2 },
            ]),
      ],
      isVisa ? VISA_REVENUE_SUB_HEADERS : ["Local", "Expat", "Local", "Expat"],
    ],
    body: [
      ...report.rows.map((row) => [
        row.divisionCode,
        row.subdivisionCode,
        row.clientName,
        row.subdivisionName,
        ...(isVisa
          ? visaRevenueFigures(row.visa).map((n) => n || "-")
          : [
              formatSalary(row.salaries),
              row.onboarding.local || "-",
              row.onboarding.expat || "-",
              row.hrm.local || "-",
              row.hrm.expat || "-",
            ]),
      ]),
      // Totals row
      [
        {
          content: "Total",
          colSpan: 4,
          styles: { fontStyle: "bold", halign: "right" },
        },
        ...(isVisa
          ? visaRevenueFigures(report.totals.visa).map((n) => n || "-")
          : [
              formatSalary(report.totals.salaries),
              report.totals.onboarding.local || "-",
              report.totals.onboarding.expat || "-",
              report.totals.hrm.local || "-",
              report.totals.hrm.expat || "-",
            ]),
      ],
    ],
    styles: { fontSize: 7.5, cellPadding: 2.5, valign: "middle" },
    headStyles: {
      fillColor: [30, 58, 95],
      textColor: 255,
      fontStyle: "bold",
      halign: "center",
      valign: "middle",
    },
    alternateRowStyles: { fillColor: [245, 247, 250] },
    bodyStyles: { halign: "center" },
    columnStyles: {
      0: { halign: "left" },
      1: { halign: "left" },
      2: { halign: "left" },
      3: { halign: "left" },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY: number = (doc as any).lastAutoTable?.finalY ?? 40;

  // Signature block — 2 columns per row to match the Excel layout
  doc.setFontSize(7.5);
  const pageH = doc.internal.pageSize.getHeight();
  const colW = (W - 28) / 2;
  const blockH = 44; // fixed row height per approval pair
  const { signers, finance, handedOverDate } = buildSignOffs(approvals, type);
  let sigY = finalY + 12;

  const startNewPageIfNeeded = (height: number) => {
    if (sigY + height <= pageH - 10) return;
    doc.addPage();
    doc.setFontSize(7.5);
    sigY = 14;
  };

  const drawSignOff = ({ heading, approval }: SignOff, x: number) => {
    let y = sigY;

    doc.setFont("helvetica", "bold");
    doc.text(heading, x, y);
    y += 6;

    doc.setFont("helvetica", "bold");
    doc.text("Name:", x, y);
    doc.setFont("helvetica", "normal");
    doc.text(approval ? approval.approverName ?? "—" : "", x + 14, y);
    y += 5;

    doc.setFont("helvetica", "bold");
    doc.text("Designation:", x, y);
    doc.setFont("helvetica", "normal");
    doc.text(approval ? formatRole(approval.approverRole) : "", x + 24, y);
    y += 8;

    if (approval?.signatureData) {
      try {
        const fmt = approval.signatureData.includes("image/png") ? "PNG" : "JPEG";
        doc.addImage(approval.signatureData, fmt, x, y, 55, 18);
      } catch { /* ignore bad image data */ }
    }

    // Fixed advance so "Signature:" is always at the same y within each row
    y += 20;
    doc.setFont("helvetica", "normal");
    doc.text(`Signature: ${BLANK_SIGN_LINE}`, x, y);
  };

  for (let i = 0; i < signers.length; i += 2) {
    startNewPageIfNeeded(blockH);
    signers.slice(i, i + 2).forEach((signOff, colIdx) => drawSignOff(signOff, 14 + colIdx * colW));
    sigY += blockH;
  }

  if (handedOverDate) {
    startNewPageIfNeeded(10);
    doc.setFont("helvetica", "bold");
    doc.text(HANDED_OVER_LABEL, 14, sigY);
    doc.setFont("helvetica", "normal");
    doc.text(handedOverDate, 56, sigY);
    sigY += 10;
  }

  if (finance) {
    startNewPageIfNeeded(blockH);
    drawSignOff(finance, 14);
  }

  doc.save(revenueFileName(type, report.reportMeta.reportPeriod, "pdf"));
}
