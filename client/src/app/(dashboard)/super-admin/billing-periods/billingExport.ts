/* eslint-disable @typescript-eslint/no-explicit-any */
import * as XLSX from "xlsx";
import ExcelJS from "exceljs";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatBillingMonth } from "@/utils/date-format";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ExportRow {
  no: number;
  epf: string;
  name: string;
  nicOrPassport: string;
  doj?: string;
  leIssuedDate?: string;
  expatOrLocal?: string;
  remark?: string;
  visaDuration?: string;
}

export interface ApprovalSignatureData {
  // Step 1 (GENERATED)
  preparedName?: string;
  preparedDesignation?: string;
  preparedSignature?: string;
  // Step 2 (DIVISION APPROVED)
  clientApprovedName?: string;
  clientApprovedDate?: string;
  clientApprovedSignature?: string;
  // Step 3 (REVIEWED)
  approvedName?: string;
  approvedDesignation?: string;
  approvedSignature?: string;
  // Step 4 (APPROVED)
  seniorMgrName?: string;
  seniorMgrDesignation?: string;
  seniorMgrSignature?: string;
}

export interface ExportParams {
  category: "HRM" | "LEP" | "RVP" | "ONB";
  endDate: string;
  billingMonth?: string;
  clientName: string;
  clientCode: string;
  clientDivision: string;
  date: string;
  rows: ExportRow[];
  /** RVP only: dependents (SPOUSE/CHILDREN/DEPENDENT) rendered as their own "Resident Visa Stamped - Dependent" table. */
  dependentRows?: ExportRow[];
  approvalSignatures?: ApprovalSignatureData;
  /** The report's Local/Expat filter; "" or omitted means both. Only HRM and ONB file names show it. */
  employeeCategory?: "" | "LOCAL" | "EXPAT";
  /** Name of the sub-division in clientDivision, used in the file name. */
  lobName?: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const FILE_NAME_PREFIX: Record<ExportParams["category"], string> = { ONB: "ON", HRM: "HRM", RVP: "RV", LEP: "LE" };

/** e.g. "HRM (L) - Voice Support(000)_07-2026" — no extension. Says "LOB" when the sub-division name is unknown. */
function exportFileName(p: ExportParams): string {
  const [year, month] = (p.billingMonth ?? p.endDate).slice(0, 7).split("-");
  const hasEmployeeSplit = p.category === "HRM" || p.category === "ONB";
  const split = hasEmployeeSplit && p.employeeCategory ? ` (${p.employeeCategory === "EXPAT" ? "E" : "L"})` : "";
  const lobName = p.lobName?.replace(/[\\/:*?"<>|]/g, "-").trim() || "LOB";
  return `${FILE_NAME_PREFIX[p.category]}${split} - ${lobName}(${p.clientDivision || p.clientCode})_${month}-${year}`;
}

export function titleFor(p: ExportParams): string {
  const month = formatBillingMonth(p.endDate.slice(0, 7));
  const labels: Record<string, string> = {
    HRM: `HUMAN RESOURCE MANAGEMENT FEE FOR ${month}`,
    LEP: `VISA FEE FOR ${month}`,
    RVP: `VISA FEE FOR ${month}`,
    ONB: `ONBOARDING FEE FOR ${month}`,
  };
  return labels[p.category] ?? `${p.category} FOR ${month}`;
}

export function columnsFor(category: string): { key: keyof ExportRow; label: string }[] {
  const base = [
    { key: "no" as const,            label: "No"           },
    { key: "epf" as const,           label: "EPF"          },
    { key: "name" as const,          label: "Name"         },
    { key: "nicOrPassport" as const, label: "NIC/Passport" },
  ];
  if (category === "LEP") return [...base, { key: "leIssuedDate" as const, label: "LE Issued Date" }];
  if (category === "RVP") return [...base,
    { key: "doj" as const,          label: "DOJ"           },
    { key: "remark" as const,       label: "Remark"        },
    { key: "visaDuration" as const, label: "Visa Duration" },
  ];
  return [...base,
    { key: "doj" as const,          label: category === "ONB" ? "DOJ/HC" : "DOJ" },
    { key: "expatOrLocal" as const, label: "Expat/Local"  },
  ];
}

const COMPANY = [
  "Port City BPO (Pvt) Ltd.",
  "(Reg. No. PV 00286997)",
  "2nd Floor, Aitken Spence Tower 2,",
  "No 315, Vauxhall Street Colombo 02,",
  "Sri Lanka",
];

// ─── Excel Export (exact cell positions matching template) ───────────────────

function cell(ws: XLSX.WorkSheet, addr: string, value: any, bold = false, sz = 10, align?: string, underline = false) {
  ws[addr] = {
    v: value,
    t: typeof value === "number" ? "n" : "s",
    s: {
      font: { bold, sz, name: "Calibri", underline: underline ? true : undefined },
      alignment: { horizontal: align ?? "left", vertical: "center", wrapText: true },
    },
  };
}

function xlsxBlob(buffer: ArrayBuffer) {
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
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

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/** LE report template: matches the Excel screenshot layout + styling. */
async function exportLEPExcelExact(p: ExportParams) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("LE Fee", {
    pageSetup: { paperSize: 9, orientation: "portrait" },
    properties: { defaultRowHeight: 15 },
    views: [{ showGridLines: true }],
  });

  // Columns A..G (A is gutter)
  ws.columns = [
    { key: "A", width: 3 },
    { key: "B", width: 10 },
    { key: "C", width: 22 },
    { key: "D", width: 36 },
    { key: "E", width: 22 },
    { key: "F", width: 18 },
    { key: "G", width: 26 },
  ];

  // Logo (top-left). Uses the existing Next.js public asset.
  const logo = await tryFetchArrayBuffer("/brand.png");
  if (logo) {
    const imageId = wb.addImage({ base64: arrayBufferToBase64(logo), extension: "png" });
    ws.addImage(imageId, {
      tl: { col: 0.8, row: 0.6 }, // near B2
      ext: { width: 90, height: 70 },
    });
  }

  // Company block (top-right)
  COMPANY.forEach((line, i) => {
    const cell = ws.getCell(`G${2 + i}`);
    cell.value = line;
    cell.font = { name: "Calibri", size: i === 0 ? 11 : 9, bold: i === 0 };
    cell.alignment = { horizontal: "right", vertical: "middle", wrapText: true };
  });

  // Title (merged B8:G8) — bold + underlined + centered
  ws.mergeCells("B8:G8");
  const titleCell = ws.getCell("B8");
  titleCell.value = titleFor(p);
  titleCell.font = { name: "Calibri", size: 13, bold: true, underline: true };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(8).height = 20;

  // Client info (B10:C13) like template
  const clientRows: [string, string][] = [
    ["Client Name", p.clientName],
    ["Client Code", p.clientCode],
    ["Client Division", p.clientDivision],
    ["Date", p.date],
  ];
  clientRows.forEach(([label, val], idx) => {
    const r = 10 + idx;
    ws.getCell(`B${r}`).value = `${label} :`;
    ws.getCell(`B${r}`).font = { name: "Calibri", size: 10 };
    ws.getCell(`C${r}`).value = val;
    ws.getCell(`C${r}`).font = { name: "Calibri", size: 10 };
  });

  // Subtitle (merged B15:G15) — underlined + centered
  ws.mergeCells("B15:G15");
  const sub = ws.getCell("B15");
  sub.value = "Landing Endorsement Issued";
  sub.font = { name: "Calibri", size: 11, bold: true, underline: true };
  sub.alignment = { horizontal: "center", vertical: "middle" };

  // Table header row 17 (B..F) — light blue fill, black text
  const headerRow = 17;
  const headers = ["No", "EPF", "Name", "NIC/Passport", "LE Issued Date"];
  const cols = ["B", "C", "D", "E", "F"];
  const headerFill = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFADD8E6" } };
  const thinBorder = {
    top: { style: "thin" as const },
    left: { style: "thin" as const },
    bottom: { style: "thin" as const },
    right: { style: "thin" as const },
  };

  const renderTableHeader = (row: number) => {
    headers.forEach((h, i) => {
      const c = ws.getCell(`${cols[i]}${row}`);
      c.value = h;
      c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF000000" } };
      c.fill = headerFill;
      c.alignment = { horizontal: "center", vertical: "middle" };
      c.border = thinBorder;
    });
    ws.getRow(row).height = 16;
  };

  const renderTableRows = (startRow: number, rows: ExportRow[]) => {
    rows.forEach((row, idx) => {
      const r = startRow + idx;
      const values = [row.no, row.epf, row.name, row.nicOrPassport, row.leIssuedDate ?? ""];
      values.forEach((v, i) => {
        const c = ws.getCell(`${cols[i]}${r}`);
        c.value = v as any;
        c.font = { name: "Calibri", size: 10 };
        c.alignment = { horizontal: i === 0 ? "center" : "left", vertical: "middle" };
        c.border = thinBorder;
      });
    });
  };

  renderTableHeader(headerRow);
  renderTableRows(headerRow + 1, p.rows);
  let sectionEndRow = headerRow + p.rows.length;

  // Dependent table (mirrors the self table layout under its own sub-heading)
  if (p.dependentRows && p.dependentRows.length > 0) {
    const depSubRow = sectionEndRow + 3;
    ws.mergeCells(`B${depSubRow}:G${depSubRow}`);
    const depSub = ws.getCell(`B${depSubRow}`);
    depSub.value = "Landing Endorsement Issued - Dependent";
    depSub.font = { name: "Calibri", size: 11, bold: true, underline: true };
    depSub.alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(depSubRow).height = 18;

    const depHeaderRow = depSubRow + 2;
    renderTableHeader(depHeaderRow);
    renderTableRows(depHeaderRow + 1, p.dependentRows);
    sectionEndRow = depHeaderRow + p.dependentRows.length;
  }

  // Footer blocks — positioned after some spacing (match screenshot structure)
  const footerTop = sectionEndRow + 6;
  const sig = p.approvalSignatures;

  ws.getCell(`B${footerTop}`).value = "GENERATED";
  ws.getCell(`B${footerTop}`).font = { name: "Calibri", size: 10, bold: true };
  [["Name", sig?.preparedName], ["Designation", sig?.preparedDesignation], ["Signature", ""]].forEach(([label, val], i) => {
    ws.getCell(`B${footerTop + 1 + i}`).value = label as string;
    ws.getCell(`B${footerTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    if (val && label !== "Signature") {
      ws.getCell(`C${footerTop + 1 + i}`).value = val as string;
      ws.getCell(`C${footerTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    }
  });
  if (sig?.preparedSignature) {
    const imgId = wb.addImage({ base64: sig.preparedSignature.replace(/^data:image\/\w+;base64,/, ""), extension: "png" });
    ws.addImage(imgId, { tl: { col: 2, row: footerTop + 4 }, ext: { width: 100, height: 36 } });
  }

  ws.getCell(`F${footerTop}`).value = "DIVISION APPROVED";
  ws.getCell(`F${footerTop}`).font = { name: "Calibri", size: 10, bold: true };
  [["Name :", sig?.clientApprovedName], ["Date :", sig?.clientApprovedDate], ["Signature :", ""]].forEach(([label, val], i) => {
    ws.getCell(`F${footerTop + 1 + i}`).value = label as string;
    ws.getCell(`F${footerTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    if (val && label !== "Signature :") {
      ws.getCell(`G${footerTop + 1 + i}`).value = val as string;
      ws.getCell(`G${footerTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    }
  });
  if (sig?.clientApprovedSignature) {
    const imgId = wb.addImage({ base64: sig.clientApprovedSignature.replace(/^data:image\/\w+;base64,/, ""), extension: "png" });
    ws.addImage(imgId, { tl: { col: 6, row: footerTop + 4 }, ext: { width: 100, height: 36 } });
  }

  const approvedTop = footerTop + 5;
  ws.getCell(`F${approvedTop}`).value = "REVIEWED";
  ws.getCell(`F${approvedTop}`).font = { name: "Calibri", size: 10, bold: true };
  [["Name", sig?.approvedName], ["Designation", sig?.approvedDesignation], ["Signature", ""]].forEach(([label, val], i) => {
    ws.getCell(`F${approvedTop + 1 + i}`).value = label as string;
    ws.getCell(`F${approvedTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    if (val && label !== "Signature") {
      ws.getCell(`G${approvedTop + 1 + i}`).value = val as string;
      ws.getCell(`G${approvedTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    }
  });
  if (sig?.approvedSignature) {
    const imgId = wb.addImage({ base64: sig.approvedSignature.replace(/^data:image\/\w+;base64,/, ""), extension: "png" });
    ws.addImage(imgId, { tl: { col: 6, row: approvedTop + 4 }, ext: { width: 100, height: 36 } });
  }

  if (sig?.seniorMgrName || sig?.seniorMgrDesignation || sig?.seniorMgrSignature) {
    const srTop = approvedTop + 5;
    ws.getCell(`B${srTop}`).value = "APPROVED";
    ws.getCell(`B${srTop}`).font = { name: "Calibri", size: 10, bold: true };
    [["Name", sig?.seniorMgrName], ["Designation", sig?.seniorMgrDesignation], ["Signature", ""]].forEach(([label, val], i) => {
      ws.getCell(`B${srTop + 1 + i}`).value = label as string;
      ws.getCell(`B${srTop + 1 + i}`).font = { name: "Calibri", size: 9 };
      if (val && label !== "Signature") {
        ws.getCell(`C${srTop + 1 + i}`).value = val as string;
        ws.getCell(`C${srTop + 1 + i}`).font = { name: "Calibri", size: 9 };
      }
    });
    if (sig?.seniorMgrSignature) {
      const imgId = wb.addImage({ base64: sig.seniorMgrSignature.replace(/^data:image\/\w+;base64,/, ""), extension: "png" });
      ws.addImage(imgId, { tl: { col: 2, row: srTop + 4 }, ext: { width: 100, height: 36 } });
    }
    ws.getRow(srTop + 3).height = 30;
  }

  // Give some visual space similar to the template
  ws.getRow(15).height = 18;
  ws.getRow(headerRow).height = 16;
  ws.getRow(footerTop + 3).height = 30;
  ws.getRow(approvedTop + 3).height = 30;

  const buf = await wb.xlsx.writeBuffer();
  return buf as ArrayBuffer;
}

/** HRM report template: matches the Excel screenshot layout + styling. */
async function exportHRMExcelExact(p: ExportParams) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("HRM FEE", {
    pageSetup: { paperSize: 9, orientation: "portrait" },
    properties: { defaultRowHeight: 15 },
    views: [{ showGridLines: true }],
  });

  // Columns A..G (A is gutter)
  ws.columns = [
    { key: "A", width: 3 },
    { key: "B", width: 10 }, // No / labels
    { key: "C", width: 10 }, // EPF / ":" column
    { key: "D", width: 28 }, // Name
    { key: "E", width: 18 }, // NIC/Passport
    { key: "F", width: 18 }, // DOJ
    { key: "G", width: 16 }, // Expat/Local + company
  ];

  // Logo
  const logo = await tryFetchArrayBuffer("/brand.png");
  if (logo) {
    const imageId = wb.addImage({ base64: arrayBufferToBase64(logo), extension: "png" });
    ws.addImage(imageId, {
      tl: { col: 0.8, row: 0.6 }, // near B2
      ext: { width: 90, height: 70 },
    });
  }

  // Company block (top-right)
  COMPANY.forEach((line, i) => {
    const c = ws.getCell(`G${2 + i}`);
    c.value = line;
    c.font = { name: "Calibri", size: i === 0 ? 11 : 9, bold: i === 0 };
    c.alignment = { horizontal: "right", vertical: "middle", wrapText: true };
  });

  // Title (merged B8:G8) — underlined + centered
  ws.mergeCells("B8:G8");
  const titleCell = ws.getCell("B8");
  titleCell.value = titleFor(p);
  titleCell.font = { name: "Calibri", size: 13, bold: true, underline: true };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(8).height = 20;

  // Client info: B10 label, C10 ':', D10..G10 value area (dotted underline)
  const dotted = { style: "dotted" as const, color: { argb: "FF000000" } };
  const clientRows: [string, string][] = [
    ["Client Name", p.clientName],
    ["Client Code", p.clientCode],
    ["Client Division", p.clientDivision],
    ["Date", p.date],
  ];
  clientRows.forEach(([label, val], idx) => {
    const r = 10 + idx;
    ws.getCell(`B${r}`).value = label;
    ws.getCell(`B${r}`).font = { name: "Calibri", size: 10 };

    ws.getCell(`C${r}`).value = ":";
    ws.getCell(`C${r}`).font = { name: "Calibri", size: 10 };
    ws.getCell(`C${r}`).alignment = { horizontal: "center", vertical: "middle" };

    ws.mergeCells(`D${r}:G${r}`);
    const vCell = ws.getCell(`D${r}`);
    vCell.value = val;
    vCell.font = { name: "Calibri", size: 10 };
    vCell.alignment = { horizontal: "left", vertical: "middle" };
    // dotted underline across the merged value area
    ["D", "E", "F", "G"].forEach((col) => {
      ws.getCell(`${col}${r}`).border = { bottom: dotted };
    });
  });

  // Table header
  const headerRow = 17;
  const headers = ["No", "EPF", "Name", "NIC/Passport", "DOJ", "Expat/Local"];
  const cols = ["B", "C", "D", "E", "F", "G"];
  const headerFill = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFADD8E6" } };
  const thinBorder = {
    top: { style: "thin" as const },
    left: { style: "thin" as const },
    bottom: { style: "thin" as const },
    right: { style: "thin" as const },
  };
  headers.forEach((h, i) => {
    const c = ws.getCell(`${cols[i]}${headerRow}`);
    c.value = h;
    c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF000000" } };
    c.fill = headerFill;
    c.alignment = { horizontal: "center", vertical: "middle" };
    c.border = thinBorder;
  });
  ws.getRow(headerRow).height = 16;

  // Data rows
  p.rows.forEach((row, idx) => {
    const r = headerRow + 1 + idx;
    const values = [row.no, row.epf, row.name, row.nicOrPassport, row.doj ?? "", row.expatOrLocal ?? ""];
    values.forEach((v, i) => {
      const c = ws.getCell(`${cols[i]}${r}`);
      c.value = v as any;
      c.font = { name: "Calibri", size: 10 };
      c.alignment = { horizontal: i === 0 ? "center" : "left", vertical: "middle" };
      c.border = thinBorder;
    });
  });

  // Breakdown block (center-ish below table) with value cells shaded
  const breakdownTop = headerRow + 1 + p.rows.length + 5;
  ws.mergeCells(`D${breakdownTop}:E${breakdownTop}`);
  const bTitle = ws.getCell(`D${breakdownTop}`);
  bTitle.value = "Breakdown";
  bTitle.font = { name: "Calibri", size: 10, underline: true };
  bTitle.alignment = { horizontal: "center", vertical: "middle" };

  const locals = p.rows.filter((r) => r.expatOrLocal === "Local").length;
  const expats = p.rows.filter((r) => r.expatOrLocal === "Expat").length;
  const shade = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFD9D9D9" } };

  const breakdownRows: Array<[string, number]> = [
    ["Number of Locals", locals],
    ["Number of Expats", expats],
    ["Total", p.rows.length],
  ];
  breakdownRows.forEach(([label, value], i) => {
    const r = breakdownTop + 1 + i;
    const l = ws.getCell(`D${r}`);
    l.value = label;
    l.font = { name: "Calibri", size: 10 };
    l.border = thinBorder;
    l.alignment = { horizontal: "left", vertical: "middle" };

    const v = ws.getCell(`E${r}`);
    v.value = value;
    v.font = { name: "Calibri", size: 10 };
    v.fill = shade;
    v.border = thinBorder;
    v.alignment = { horizontal: "center", vertical: "middle" };
  });

  const footerTop = breakdownTop + breakdownRows.length + 6;
  const sig = p.approvalSignatures;

  ws.getCell(`B${footerTop}`).value = "GENERATED";
  ws.getCell(`B${footerTop}`).font = { name: "Calibri", size: 10, bold: true };
  [["Name", sig?.preparedName], ["Designation", sig?.preparedDesignation], ["Signature", ""]].forEach(([label, val], i) => {
    ws.getCell(`B${footerTop + 1 + i}`).value = label as string;
    ws.getCell(`B${footerTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    if (val && label !== "Signature") {
      ws.getCell(`C${footerTop + 1 + i}`).value = val as string;
      ws.getCell(`C${footerTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    }
  });
  if (sig?.preparedSignature) {
    const imgId = wb.addImage({ base64: sig.preparedSignature.replace(/^data:image\/\w+;base64,/, ""), extension: "png" });
    ws.addImage(imgId, { tl: { col: 2, row: footerTop + 4 }, ext: { width: 100, height: 36 } });
  }

  ws.getCell(`F${footerTop}`).value = "DIVISION APPROVED";
  ws.getCell(`F${footerTop}`).font = { name: "Calibri", size: 10, bold: true };
  [["Name :", sig?.clientApprovedName], ["Date :", sig?.clientApprovedDate], ["Signature :", ""]].forEach(([label, val], i) => {
    ws.getCell(`F${footerTop + 1 + i}`).value = label as string;
    ws.getCell(`F${footerTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    if (val && label !== "Signature :") {
      ws.getCell(`G${footerTop + 1 + i}`).value = val as string;
      ws.getCell(`G${footerTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    }
  });
  if (sig?.clientApprovedSignature) {
    const imgId = wb.addImage({ base64: sig.clientApprovedSignature.replace(/^data:image\/\w+;base64,/, ""), extension: "png" });
    ws.addImage(imgId, { tl: { col: 6, row: footerTop + 4 }, ext: { width: 100, height: 36 } });
  }

  const approvedTop = footerTop + 5;
  ws.getCell(`F${approvedTop}`).value = "REVIEWED";
  ws.getCell(`F${approvedTop}`).font = { name: "Calibri", size: 10, bold: true };
  [["Name", sig?.approvedName], ["Designation", sig?.approvedDesignation], ["Signature", ""]].forEach(([label, val], i) => {
    ws.getCell(`F${approvedTop + 1 + i}`).value = label as string;
    ws.getCell(`F${approvedTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    if (val && label !== "Signature") {
      ws.getCell(`G${approvedTop + 1 + i}`).value = val as string;
      ws.getCell(`G${approvedTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    }
  });
  if (sig?.approvedSignature) {
    const imgId = wb.addImage({ base64: sig.approvedSignature.replace(/^data:image\/\w+;base64,/, ""), extension: "png" });
    ws.addImage(imgId, { tl: { col: 6, row: approvedTop + 4 }, ext: { width: 100, height: 36 } });
  }

  if (sig?.seniorMgrName || sig?.seniorMgrDesignation || sig?.seniorMgrSignature) {
    const srTop = approvedTop + 5;
    ws.getCell(`B${srTop}`).value = "APPROVED";
    ws.getCell(`B${srTop}`).font = { name: "Calibri", size: 10, bold: true };
    [["Name", sig?.seniorMgrName], ["Designation", sig?.seniorMgrDesignation], ["Signature", ""]].forEach(([label, val], i) => {
      ws.getCell(`B${srTop + 1 + i}`).value = label as string;
      ws.getCell(`B${srTop + 1 + i}`).font = { name: "Calibri", size: 9 };
      if (val && label !== "Signature") {
        ws.getCell(`C${srTop + 1 + i}`).value = val as string;
        ws.getCell(`C${srTop + 1 + i}`).font = { name: "Calibri", size: 9 };
      }
    });
    if (sig?.seniorMgrSignature) {
      const imgId = wb.addImage({ base64: sig.seniorMgrSignature.replace(/^data:image\/\w+;base64,/, ""), extension: "png" });
      ws.addImage(imgId, { tl: { col: 2, row: approvedTop + 9 }, ext: { width: 100, height: 36 } });
    }
    // Same signature row height as the other blocks so the image sits on the "Signature" row
    ws.getRow(srTop + 3).height = 30;
  }

  ws.getRow(footerTop + 3).height = 30;
  ws.getRow(approvedTop + 3).height = 30;

  const buf = await wb.xlsx.writeBuffer();
  return buf as ArrayBuffer;
}

/** RVP report template (VISA Fee): matches the Excel screenshot layout + styling. */
async function exportRVPExcelExact(p: ExportParams) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("VISA FEE", {
    pageSetup: { paperSize: 9, orientation: "portrait" },
    properties: { defaultRowHeight: 15 },
    views: [{ showGridLines: true }],
  });

  ws.columns = [
    { key: "A", width: 3 },
    { key: "B", width: 10 }, // No
    { key: "C", width: 10 }, // EPF
    { key: "D", width: 26 }, // Name
    { key: "E", width: 16 }, // NIC/Passport
    { key: "F", width: 13 }, // DOJ
    { key: "G", width: 14 }, // Remark
    { key: "H", width: 14 }, // Visa Duration / Company block column
  ];

  // Logo
  const logo = await tryFetchArrayBuffer("/brand.png");
  if (logo) {
    const imageId = wb.addImage({ base64: arrayBufferToBase64(logo), extension: "png" });
    ws.addImage(imageId, {
      tl: { col: 0.8, row: 0.6 },
      ext: { width: 90, height: 70 },
    });
  }

  // Company block (top-right)
  COMPANY.forEach((line, i) => {
    const c = ws.getCell(`H${2 + i}`);
    c.value = line;
    c.font = { name: "Calibri", size: i === 0 ? 11 : 9, bold: i === 0 };
    c.alignment = { horizontal: "right", vertical: "middle", wrapText: true };
  });

  // Title (merged B8:H8) — underlined + centered
  ws.mergeCells("B8:H8");
  const titleCell = ws.getCell("B8");
  titleCell.value = titleFor(p);
  titleCell.font = { name: "Calibri", size: 13, bold: true, underline: true };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(8).height = 20;

  // Client info rows with dotted underline values
  const dotted = { style: "dotted" as const, color: { argb: "FF000000" } };
  const clientRows: [string, string][] = [
    ["Client Name", p.clientName],
    ["Client Code", p.clientCode],
    ["Client Division", p.clientDivision],
    ["Date", p.date],
  ];

  clientRows.forEach(([label, val], idx) => {
    const r = 10 + idx;
    ws.getCell(`B${r}`).value = label;
    ws.getCell(`B${r}`).font = { name: "Calibri", size: 10 };

    ws.getCell(`C${r}`).value = ":";
    ws.getCell(`C${r}`).font = { name: "Calibri", size: 10 };
    ws.getCell(`C${r}`).alignment = { horizontal: "center", vertical: "middle" };

    ws.mergeCells(`D${r}:H${r}`);
    const vCell = ws.getCell(`D${r}`);
    vCell.value = val;
    vCell.font = { name: "Calibri", size: 10 };
    vCell.alignment = { horizontal: "left", vertical: "middle" };
    ["D", "E", "F", "G", "H"].forEach((col) => {
      ws.getCell(`${col}${r}`).border = { bottom: dotted };
    });
  });

  // Sub-heading (merged B15:H15) — underlined + centered
  ws.mergeCells("B15:H15");
  const sub = ws.getCell("B15");
  sub.value = "Resident Visa Stamped";
  sub.font = { name: "Calibri", size: 11, bold: true, underline: true };
  sub.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(15).height = 18;

  // Table header row (blue)
  const headerRow = 17;
  const headers = ["No", "EPF", "Name", "NIC/Passport", "DOJ", "Remark", "Visa Duration"];
  const cols = ["B", "C", "D", "E", "F", "G", "H"];
  const headerFill = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFADD8E6" } };
  const thinBorder = {
    top: { style: "thin" as const },
    left: { style: "thin" as const },
    bottom: { style: "thin" as const },
    right: { style: "thin" as const },
  };

  const renderTableHeader = (row: number) => {
    headers.forEach((h, i) => {
      const c = ws.getCell(`${cols[i]}${row}`);
      c.value = h;
      c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF000000" } };
      c.fill = headerFill;
      c.alignment = { horizontal: "center", vertical: "middle" };
      c.border = thinBorder;
    });
    ws.getRow(row).height = 16;
  };

  const renderTableRows = (startRow: number, rows: ExportRow[]) => {
    rows.forEach((row, idx) => {
      const r = startRow + idx;
      const values = [row.no, row.epf, row.name, row.nicOrPassport, row.doj ?? "", row.remark ?? "", row.visaDuration ?? ""];
      values.forEach((v, i) => {
        const c = ws.getCell(`${cols[i]}${r}`);
        c.value = v as any;
        c.font = { name: "Calibri", size: 10 };
        c.alignment = { horizontal: i === 0 ? "center" : "left", vertical: "middle" };
        c.border = thinBorder;
      });
    });
  };

  renderTableHeader(headerRow);
  renderTableRows(headerRow + 1, p.rows);
  let sectionEndRow = headerRow + p.rows.length;

  // Dependent table (RVP only) — mirrors the self table layout under its own sub-heading
  if (p.dependentRows && p.dependentRows.length > 0) {
    const depSubRow = sectionEndRow + 3;
    ws.mergeCells(`B${depSubRow}:H${depSubRow}`);
    const depSub = ws.getCell(`B${depSubRow}`);
    depSub.value = "Resident Visa Stamped - Dependent";
    depSub.font = { name: "Calibri", size: 11, bold: true, underline: true };
    depSub.alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(depSubRow).height = 18;

    const depHeaderRow = depSubRow + 2;
    renderTableHeader(depHeaderRow);
    renderTableRows(depHeaderRow + 1, p.dependentRows);
    sectionEndRow = depHeaderRow + p.dependentRows.length;
  }

  // Footer blocks
  const footerTop = sectionEndRow + 6;
  const sig = p.approvalSignatures;

  ws.getCell(`B${footerTop}`).value = "GENERATED";
  ws.getCell(`B${footerTop}`).font = { name: "Calibri", size: 10, bold: true };
  [["Name", sig?.preparedName], ["Designation", sig?.preparedDesignation], ["Signature", ""]].forEach(([label, val], i) => {
    ws.getCell(`B${footerTop + 1 + i}`).value = label as string;
    ws.getCell(`B${footerTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    if (val && label !== "Signature") {
      ws.getCell(`C${footerTop + 1 + i}`).value = val as string;
      ws.getCell(`C${footerTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    }
  });
  if (sig?.preparedSignature) {
    const imgId = wb.addImage({ base64: sig.preparedSignature.replace(/^data:image\/\w+;base64,/, ""), extension: "png" });
    ws.addImage(imgId, { tl: { col: 2, row: footerTop + 4 }, ext: { width: 100, height: 36 } });
  }

  ws.getCell(`G${footerTop}`).value = "DIVISION APPROVED";
  ws.getCell(`G${footerTop}`).font = { name: "Calibri", size: 10, bold: true };
  [["Name :", sig?.clientApprovedName], ["Date :", sig?.clientApprovedDate], ["Signature :", ""]].forEach(([label, val], i) => {
    ws.getCell(`G${footerTop + 1 + i}`).value = label as string;
    ws.getCell(`G${footerTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    if (val && label !== "Signature :") {
      ws.getCell(`H${footerTop + 1 + i}`).value = val as string;
      ws.getCell(`H${footerTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    }
  });
  if (sig?.clientApprovedSignature) {
    const imgId = wb.addImage({ base64: sig.clientApprovedSignature.replace(/^data:image\/\w+;base64,/, ""), extension: "png" });
    ws.addImage(imgId, { tl: { col: 7, row: footerTop + 4 }, ext: { width: 100, height: 36 } });
  }

  const approvedTop = footerTop + 5;
  ws.getCell(`G${approvedTop}`).value = "REVIEWED";
  ws.getCell(`G${approvedTop}`).font = { name: "Calibri", size: 10, bold: true };
  [["Name", sig?.approvedName], ["Designation", sig?.approvedDesignation], ["Signature", ""]].forEach(([label, val], i) => {
    ws.getCell(`G${approvedTop + 1 + i}`).value = label as string;
    ws.getCell(`G${approvedTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    if (val && label !== "Signature") {
      ws.getCell(`H${approvedTop + 1 + i}`).value = val as string;
      ws.getCell(`H${approvedTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    }
  });
  if (sig?.approvedSignature) {
    const imgId = wb.addImage({ base64: sig.approvedSignature.replace(/^data:image\/\w+;base64,/, ""), extension: "png" });
    ws.addImage(imgId, { tl: { col: 7, row: approvedTop + 4 }, ext: { width: 100, height: 36 } });
  }

  if (sig?.seniorMgrName || sig?.seniorMgrDesignation || sig?.seniorMgrSignature) {
    const srTop = approvedTop + 5;
    ws.getCell(`B${srTop}`).value = "APPROVED";
    ws.getCell(`B${srTop}`).font = { name: "Calibri", size: 10, bold: true };
    [["Name", sig?.seniorMgrName], ["Designation", sig?.seniorMgrDesignation], ["Signature", ""]].forEach(([label, val], i) => {
      ws.getCell(`B${srTop + 1 + i}`).value = label as string;
      ws.getCell(`B${srTop + 1 + i}`).font = { name: "Calibri", size: 9 };
      if (val && label !== "Signature") {
        ws.getCell(`C${srTop + 1 + i}`).value = val as string;
        ws.getCell(`C${srTop + 1 + i}`).font = { name: "Calibri", size: 9 };
      }
    });
    if (sig?.seniorMgrSignature) {
      const imgId = wb.addImage({ base64: sig.seniorMgrSignature.replace(/^data:image\/\w+;base64,/, ""), extension: "png" });
      ws.addImage(imgId, { tl: { col: 2, row: srTop + 4 }, ext: { width: 100, height: 36 } });
    }
    ws.getRow(srTop + 3).height = 30;
  }

  ws.getRow(footerTop + 3).height = 30;
  ws.getRow(approvedTop + 3).height = 30;

  const buf = await wb.xlsx.writeBuffer();
  return buf as ArrayBuffer;
}

/** ONB report template: matches the Excel screenshot layout + styling. */
async function exportONBExcelExact(p: ExportParams) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("ONBOARDING FEE", {
    pageSetup: { paperSize: 9, orientation: "portrait" },
    properties: { defaultRowHeight: 15 },
    views: [{ showGridLines: true }],
  });

  // Columns A..G (A is gutter)
  ws.columns = [
    { key: "A", width: 3 },
    { key: "B", width: 10 }, // No / labels
    { key: "C", width: 10 }, // EPF / ":" column
    { key: "D", width: 28 }, // Name
    { key: "E", width: 18 }, // NIC/Passport
    { key: "F", width: 18 }, // DOJ
    { key: "G", width: 16 }, // Expat/Local + company
  ];

  // Logo
  const logo = await tryFetchArrayBuffer("/brand.png");
  if (logo) {
    const imageId = wb.addImage({ base64: arrayBufferToBase64(logo), extension: "png" });
    ws.addImage(imageId, {
      tl: { col: 0.8, row: 0.6 }, // near B2
      ext: { width: 90, height: 70 },
    });
  }

  // Company block (top-right)
  COMPANY.forEach((line, i) => {
    const c = ws.getCell(`G${2 + i}`);
    c.value = line;
    c.font = { name: "Calibri", size: i === 0 ? 11 : 9, bold: i === 0 };
    c.alignment = { horizontal: "right", vertical: "middle", wrapText: true };
  });

  // Title (merged B8:G8) — underlined + centered (month is dynamic via titleFor)
  ws.mergeCells("B8:G8");
  const titleCell = ws.getCell("B8");
  titleCell.value = titleFor(p);
  titleCell.font = { name: "Calibri", size: 13, bold: true, underline: true };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(8).height = 20;

  // Client info: B10 label, C10 ':', D10..G10 value area (dotted underline)
  const dotted = { style: "dotted" as const, color: { argb: "FF000000" } };
  const clientRows: [string, string][] = [
    ["Client Name", p.clientName],
    ["Client Code", p.clientCode],
    ["Client Division", p.clientDivision],
    ["Date", p.date],
  ];
  clientRows.forEach(([label, val], idx) => {
    const r = 10 + idx;
    ws.getCell(`B${r}`).value = label;
    ws.getCell(`B${r}`).font = { name: "Calibri", size: 10 };

    ws.getCell(`C${r}`).value = ":";
    ws.getCell(`C${r}`).font = { name: "Calibri", size: 10 };
    ws.getCell(`C${r}`).alignment = { horizontal: "center", vertical: "middle" };

    ws.mergeCells(`D${r}:G${r}`);
    const vCell = ws.getCell(`D${r}`);
    vCell.value = val;
    vCell.font = { name: "Calibri", size: 10 };
    vCell.alignment = { horizontal: "left", vertical: "middle" };
    ["D", "E", "F", "G"].forEach((col) => {
      ws.getCell(`${col}${r}`).border = { bottom: dotted };
    });
  });

  // Table header
  const headerRow = 17;
  const headers = ["No", "EPF", "Name", "NIC/Passport", "DOJ/HC", "Expat/Local"];
  const cols = ["B", "C", "D", "E", "F", "G"];
  const headerFill = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFADD8E6" } };
  const thinBorder = {
    top: { style: "thin" as const },
    left: { style: "thin" as const },
    bottom: { style: "thin" as const },
    right: { style: "thin" as const },
  };
  headers.forEach((h, i) => {
    const c = ws.getCell(`${cols[i]}${headerRow}`);
    c.value = h;
    c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF000000" } };
    c.fill = headerFill;
    c.alignment = { horizontal: "center", vertical: "middle" };
    c.border = thinBorder;
  });
  ws.getRow(headerRow).height = 16;

  // Data rows
  p.rows.forEach((row, idx) => {
    const r = headerRow + 1 + idx;
    const values = [row.no, row.epf, row.name, row.nicOrPassport, row.doj ?? "", row.expatOrLocal ?? ""];
    values.forEach((v, i) => {
      const c = ws.getCell(`${cols[i]}${r}`);
      c.value = v as any;
      c.font = { name: "Calibri", size: 10 };
      c.alignment = { horizontal: i === 0 ? "center" : "left", vertical: "middle" };
      c.border = thinBorder;
    });
  });

  // Breakdown block (as in screenshot)
  const breakdownTop = headerRow + 1 + p.rows.length + 5;
  ws.mergeCells(`D${breakdownTop}:E${breakdownTop}`);
  const bTitle = ws.getCell(`D${breakdownTop}`);
  bTitle.value = "Breakdown";
  bTitle.font = { name: "Calibri", size: 10, underline: true };
  bTitle.alignment = { horizontal: "center", vertical: "middle" };

  const locals = p.rows.filter((r) => r.expatOrLocal === "Local").length;
  const expats = p.rows.filter((r) => r.expatOrLocal === "Expat").length;
  const shade = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFD9D9D9" } };

  const breakdownRows: Array<[string, number]> = [
    ["Number of Locals", locals],
    ["Number of Expats", expats],
    ["Total", p.rows.length],
  ];
  breakdownRows.forEach(([label, value], i) => {
    const r = breakdownTop + 1 + i;
    const l = ws.getCell(`D${r}`);
    l.value = label;
    l.font = { name: "Calibri", size: 10 };
    l.border = thinBorder;
    l.alignment = { horizontal: "left", vertical: "middle" };

    const v = ws.getCell(`E${r}`);
    v.value = value;
    v.font = { name: "Calibri", size: 10 };
    v.fill = shade;
    v.border = thinBorder;
    v.alignment = { horizontal: "center", vertical: "middle" };
  });

  const footerTop = breakdownTop + breakdownRows.length + 6;
  const sig = p.approvalSignatures;

  // tl.row is 0-indexed in ExcelJS; add 4 so the image lands on the "Signature" label row (sectionTop+3, 1-based)
  const sigRow = (sectionTop: number) => sectionTop + 4;

  ws.getCell(`B${footerTop}`).value = "GENERATED";
  ws.getCell(`B${footerTop}`).font = { name: "Calibri", size: 10, bold: true };
  [["Name", sig?.preparedName], ["Designation", sig?.preparedDesignation], ["Signature", ""]].forEach(([label, val], i) => {
    ws.getCell(`B${footerTop + 1 + i}`).value = label as string;
    ws.getCell(`B${footerTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    if (val && label !== "Signature") {
      ws.getCell(`C${footerTop + 1 + i}`).value = val as string;
      ws.getCell(`C${footerTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    }
  });
  if (sig?.preparedSignature) {
    const imgId = wb.addImage({ base64: sig.preparedSignature.replace(/^data:image\/\w+;base64,/, ""), extension: "png" });
    ws.addImage(imgId, { tl: { col: 2, row: sigRow(footerTop) }, ext: { width: 100, height: 36 } });
  }

  ws.getCell(`F${footerTop}`).value = "DIVISION APPROVED";
  ws.getCell(`F${footerTop}`).font = { name: "Calibri", size: 10, bold: true };
  [["Name :", sig?.clientApprovedName], ["Date :", sig?.clientApprovedDate], ["Signature :", ""]].forEach(([label, val], i) => {
    ws.getCell(`F${footerTop + 1 + i}`).value = label as string;
    ws.getCell(`F${footerTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    if (val && label !== "Signature :") {
      ws.getCell(`G${footerTop + 1 + i}`).value = val as string;
      ws.getCell(`G${footerTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    }
  });
  if (sig?.clientApprovedSignature) {
    const imgId = wb.addImage({ base64: sig.clientApprovedSignature.replace(/^data:image\/\w+;base64,/, ""), extension: "png" });
    ws.addImage(imgId, { tl: { col: 6, row: sigRow(footerTop) }, ext: { width: 100, height: 36 } });
  }

  const approvedTop = footerTop + 5;
  ws.getCell(`F${approvedTop}`).value = "REVIEWED";
  ws.getCell(`F${approvedTop}`).font = { name: "Calibri", size: 10, bold: true };
  [["Name", sig?.approvedName], ["Designation", sig?.approvedDesignation], ["Signature", ""]].forEach(([label, val], i) => {
    ws.getCell(`F${approvedTop + 1 + i}`).value = label as string;
    ws.getCell(`F${approvedTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    if (val && label !== "Signature") {
      ws.getCell(`G${approvedTop + 1 + i}`).value = val as string;
      ws.getCell(`G${approvedTop + 1 + i}`).font = { name: "Calibri", size: 9 };
    }
  });
  if (sig?.approvedSignature) {
    const imgId = wb.addImage({ base64: sig.approvedSignature.replace(/^data:image\/\w+;base64,/, ""), extension: "png" });
    ws.addImage(imgId, { tl: { col: 6, row: sigRow(approvedTop) }, ext: { width: 100, height: 36 } });
  }

  // 4th block — APPROVED
  if (sig?.seniorMgrName || sig?.seniorMgrDesignation || sig?.seniorMgrSignature) {
    const srTop = approvedTop + 5;
    ws.getCell(`B${srTop}`).value = "APPROVED";
    ws.getCell(`B${srTop}`).font = { name: "Calibri", size: 10, bold: true };
    [["Name", sig?.seniorMgrName], ["Designation", sig?.seniorMgrDesignation], ["Signature", ""]].forEach(([label, val], i) => {
      ws.getCell(`B${srTop + 1 + i}`).value = label as string;
      ws.getCell(`B${srTop + 1 + i}`).font = { name: "Calibri", size: 9 };
      if (val && label !== "Signature") {
        ws.getCell(`C${srTop + 1 + i}`).value = val as string;
        ws.getCell(`C${srTop + 1 + i}`).font = { name: "Calibri", size: 9 };
      }
    });
    if (sig?.seniorMgrSignature) {
      const imgId = wb.addImage({ base64: sig.seniorMgrSignature.replace(/^data:image\/\w+;base64,/, ""), extension: "png" });
      ws.addImage(imgId, { tl: { col: 2, row: sigRow(srTop) }, ext: { width: 100, height: 36 } });
    }
    // Same signature row height as the other blocks so the image sits on the "Signature" row
    ws.getRow(srTop + 3).height = 30;
  }

  // Give signature rows enough height to display the image cleanly
  ws.getRow(footerTop + 3).height = 30;
  ws.getRow(approvedTop + 3).height = 30;

  const buf = await wb.xlsx.writeBuffer();
  return buf as ArrayBuffer;
}

const EXACT_EXCEL_BUILDERS: Record<ExportParams["category"], (p: ExportParams) => Promise<ArrayBuffer>> = {
  LEP: exportLEPExcelExact,
  HRM: exportHRMExcelExact,
  ONB: exportONBExcelExact,
  RVP: exportRVPExcelExact,
};

/** The report as a file to bundle, rather than downloading it straight away. */
export async function buildExportFile(p: ExportParams, format: "excel" | "pdf"): Promise<{ blob: Blob; fileName: string }> {
  if (format === "pdf") {
    const doc = await exportPDFWithLogo(p);
    return { blob: doc.output("blob"), fileName: `${exportFileName(p)}.pdf` };
  }
  return { blob: xlsxBlob(await EXACT_EXCEL_BUILDERS[p.category](p)), fileName: `${exportFileName(p)}.xlsx` };
}

export function exportExcel(p: ExportParams) {
  const buildExact = EXACT_EXCEL_BUILDERS[p.category];
  if (buildExact) {
    void buildExact(p).then((buffer) => downloadBlob(xlsxBlob(buffer), `${exportFileName(p)}.xlsx`));
    return;
  }

  const wb = XLSX.utils.book_new();
  const ws: XLSX.WorkSheet = {};

  // ── Company info: G2–G6 (right-aligned) ──────────────────────────────────
  COMPANY.forEach((line, i) => {
    cell(ws, `G${i + 2}`, line, i === 0, i === 0 ? 11 : 9, "right");
  });

  // ── Title: B8 (merged B8:G8, bold, centred) ──────────────────────────────
  cell(ws, "B8", titleFor(p), true, 13, "center");

  // ── Client info: rows 10–13 (RVP adds row 14) ────────────────────────────
  const clientRows: [string, string][] = [
    ["Client Name", p.clientName],
    ["Client Code", p.clientCode],
    ["Client Division", p.clientDivision],
    ["Date", p.date],
  ];
  if (p.category === "RVP") clientRows.push(["Duration of Visa", ""]);

  clientRows.forEach(([label, val], i) => {
    const r = 10 + i;
    cell(ws, `B${r}`, label, false, 10);
    cell(ws, `C${r}`, ":", false, 10, "center");
    cell(ws, `D${r}`, val, false, 10);
  });

  // ── LEP sub-heading: B15 (merged B15:G15) ────────────────────────────────
  let tableHeaderRow = p.category === "RVP" ? 16 : 17;
  if (p.category === "LEP") {
    cell(ws, "B15", "Landing Endorsement Issued", true, 11);
    tableHeaderRow = 17;
  }

  // ── Table header ─────────────────────────────────────────────────────────
  const cols = columnsFor(p.category);
  const colLetters = ["B", "C", "D", "E", "F", "G"];
  cols.forEach((c, i) => {
    const addr = `${colLetters[i]}${tableHeaderRow}`;
    ws[addr] = {
      v: c.label, t: "s",
      s: {
        font: { bold: true, sz: 10, color: { rgb: "FFFFFF" } },
        fill: { fgColor: { rgb: "1E3A5F" } },
        alignment: { horizontal: "center", vertical: "center" },
        border: {
          top: { style: "thin" }, bottom: { style: "thin" },
          left: { style: "thin" }, right: { style: "thin" },
        },
      },
    };
  });

  // ── Data rows ─────────────────────────────────────────────────────────────
  p.rows.forEach((row, idx) => {
    const r = tableHeaderRow + 1 + idx;
    cols.forEach((c, i) => {
      const v = row[c.key] ?? "";
      const addr = `${colLetters[i]}${r}`;
      ws[addr] = {
        v: String(v), t: "s",
        s: {
          font: { sz: 10 },
          fill: { fgColor: { rgb: idx % 2 === 0 ? "F5F7FA" : "FFFFFF" } },
          alignment: { horizontal: i === 0 ? "center" : "left", vertical: "center" },
          border: {
            top: { style: "thin", color: { rgb: "E0E0E0" } },
            bottom: { style: "thin", color: { rgb: "E0E0E0" } },
            left: { style: "thin", color: { rgb: "E0E0E0" } },
            right: { style: "thin", color: { rgb: "E0E0E0" } },
          },
        },
      };
    });
  });

  // ── Breakdown (HRM / ONB): D23:E23, D24–D26, E24–E26 ─────────────────────
  if (p.category === "HRM" || p.category === "ONB") {
    const breakdownRow = tableHeaderRow + 1 + p.rows.length + 2;
    const locals = p.rows.filter((r) => r.expatOrLocal === "Local").length;
    const expats = p.rows.filter((r) => r.expatOrLocal === "Expat").length;

    cell(ws, `D${breakdownRow}`,     "Breakdown",         true, 11, "center");
    cell(ws, `D${breakdownRow + 1}`, "Number of Locals",  false, 10);
    cell(ws, `E${breakdownRow + 1}`, locals,              false, 10, "center");
    cell(ws, `D${breakdownRow + 2}`, "Number of Expats",  false, 10);
    cell(ws, `E${breakdownRow + 2}`, expats,              false, 10, "center");
    cell(ws, `D${breakdownRow + 3}`, "Total",             true,  10);
    cell(ws, `E${breakdownRow + 3}`, p.rows.length,       true,  10, "center");

    ws["!merges"] = [
      { s: { r: 7, c: 1 }, e: { r: 7, c: 6 } },        // B8:G8  title
      { s: { r: breakdownRow - 1, c: 3 }, e: { r: breakdownRow - 1, c: 4 } }, // Breakdown header
    ];
  } else {
    ws["!merges"] = [
      { s: { r: 7, c: 1 }, e: { r: 7, c: 6 } },        // B8:G8  title
    ];
  }

  // ── Column widths ─────────────────────────────────────────────────────────
  ws["!cols"] = [
    { wch: 3 },   // A (unused gutter)
    { wch: 6 },   // B – No
    { wch: 14 },  // C – EPF
    { wch: 28 },  // D – Name
    { wch: 18 },  // E – NIC/Passport
    { wch: 15 },  // F – DOJ / LE Issued Date
    { wch: 14 },  // G – Expat/Local / Company
  ];

  // ── Row heights ───────────────────────────────────────────────────────────
  ws["!rows"] = Array.from({ length: tableHeaderRow + p.rows.length + 6 }, (_, i) => ({
    hpt: i === 7 ? 22 : i === tableHeaderRow - 1 ? 18 : 15,
  }));

  const lastRow = tableHeaderRow + p.rows.length + 6;
  ws["!ref"] = `A1:H${lastRow}`;

  const sheetNames: Record<string, string> = { HRM: "HRM FEE", LEP: "LE Fee", RVP: "Visa Fee", ONB: "ONBOARDING FEE" };
  XLSX.utils.book_append_sheet(wb, ws, sheetNames[p.category] ?? p.category);
  XLSX.writeFile(wb, `${exportFileName(p)}.xlsx`);
}

// ─── PDF Export ───────────────────────────────────────────────────────────────

export function exportPDF(p: ExportParams) {
  void exportPDFWithLogo(p).then((doc) => doc.save(`${exportFileName(p)}.pdf`));
}

async function exportPDFWithLogo(p: ExportParams) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();

  // Logo (top left) — uses public/brand.png
  const logo = await tryFetchArrayBuffer("/brand.png");
  if (logo) {
    const b64 = arrayBufferToBase64(logo);
    // x, y, w, h tuned for header area
    doc.addImage(`data:image/png;base64,${b64}`, "PNG", 12, 10, 18, 18);
  }

  // Company block — top right
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text(COMPANY[0], W - 12, 14, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  COMPANY.slice(1).forEach((l, i) => doc.text(l, W - 12, 19 + i * 4.5, { align: "right" }));

  // Horizontal rule below company
  doc.setDrawColor(220, 220, 220);
  doc.line(12, 40, W - 12, 40);

  // Title
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(20, 40, 100);
  doc.text(titleFor(p), W / 2, 48, { align: "center" });
  doc.setTextColor(0, 0, 0);

  // Client info block
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  const info: [string, string][] = [
    ["Client Name",     p.clientName],
    ["Client Code",     p.clientCode],
    ["Client Division", p.clientDivision],
    ["Date",            p.date],
  ];
  info.forEach(([label, val], i) => {
    const y = 56 + i * 5;
    doc.setFont("helvetica", "bold");
    doc.text(`${label}`, 14, y);
    doc.setFont("helvetica", "normal");
    doc.text(`:  ${val}`, 50, y);
  });

  let startY = 56 + info.length * 5 + 4;

  // LEP / RVP sub-heading
  if (p.category === "LEP" || p.category === "RVP") {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(p.category === "LEP" ? "Landing Endorsement Issued" : "Resident Visa Stamped", 14, startY);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    startY += 6;
  }

  const cols = columnsFor(p.category);

  // Same alignment for header and body so headings sit directly above their values
  const columnStyles: Record<number, { halign: "left" | "center"; cellWidth?: number | "auto" }> = {};
  cols.forEach((c, i) => {
    if (c.key === "no") columnStyles[i] = { halign: "center", cellWidth: 12 };
    else if (c.key === "name") columnStyles[i] = { halign: "left", cellWidth: "auto" };
    else columnStyles[i] = { halign: "center" };
  });

  const renderTable = (tableStartY: number, rows: ExportRow[]) => autoTable(doc, {
    startY: tableStartY,
    head: [cols.map((c) => c.label)],
    body: rows.map((r) => cols.map((c) => String(r[c.key] ?? ""))),
    styles: { fontSize: 8, cellPadding: 2.5, valign: "middle" },
    headStyles: { fillColor: [30, 58, 95], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [245, 247, 250] },
    columnStyles,
    didParseCell: (data) => {
      if (data.section === "head") {
        data.cell.styles.halign = columnStyles[data.column.index]?.halign ?? "center";
      }
    },
    margin: { left: 14, right: 14 },
  });

  // Employee table
  renderTable(startY, p.rows);
  let finalY: number = (doc as any).lastAutoTable?.finalY ?? startY + 20;

  // Dependent table (LEP / RVP) — mirrors the Excel export's "- Dependent" section
  if ((p.category === "LEP" || p.category === "RVP") && p.dependentRows && p.dependentRows.length > 0) {
    let depY = finalY + 8;
    if (depY + 20 > doc.internal.pageSize.getHeight() - 10) {
      doc.addPage();
      depY = 20;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(p.category === "LEP" ? "Landing Endorsement Issued - Dependent" : "Resident Visa Stamped - Dependent", 14, depY);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    renderTable(depY + 6, p.dependentRows);
    finalY = (doc as any).lastAutoTable?.finalY ?? depY + 26;
  }

  // Breakdown for HRM / ONB
  if (p.category === "HRM" || p.category === "ONB") {
    const locals = p.rows.filter((r) => r.expatOrLocal === "Local").length;
    const expats = p.rows.filter((r) => r.expatOrLocal === "Expat").length;
    const bY = finalY + 8;
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setFillColor(240, 244, 255);
    doc.rect(W / 2 - 40, bY - 5, 80, 30, "F");
    doc.setTextColor(20, 40, 100);
    doc.text("Breakdown", W / 2, bY, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setTextColor(0, 0, 0);
    doc.text(`Number of Locals :`, W / 2 - 20, bY + 7);
    doc.text(`${locals}`, W / 2 + 28, bY + 7, { align: "right" });
    doc.text(`Number of Expats :`, W / 2 - 20, bY + 13);
    doc.text(`${expats}`, W / 2 + 28, bY + 13, { align: "right" });
    doc.setFont("helvetica", "bold");
    doc.text(`Total :`, W / 2 - 20, bY + 19);
    doc.text(`${p.rows.length}`, W / 2 + 28, bY + 19, { align: "right" });
  }

  // Signature footer — always rendered, blank if not yet approved
  const sig = p.approvalSignatures ?? {};
  const hasSeniorMgr = !!(sig.seniorMgrName || sig.seniorMgrDesignation || sig.seniorMgrSignature);
  let sigBaseY = (p.category === "HRM" || p.category === "ONB")
    ? finalY + 45
    : finalY + 12;
  // Move the whole signature footer to a new page if it would run off the bottom
  const footerHeight = hasSeniorMgr ? 60 : 25;
  if (sigBaseY + footerHeight > doc.internal.pageSize.getHeight() - 10) {
    doc.addPage();
    sigBaseY = 20;
  }

  const renderSigBlock = (x: number, baseY: number, title: string, name?: string, designation?: string, date?: string, imgData?: string) => {
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.text(title, x, baseY);
    doc.setFont("helvetica", "normal");
    let y = baseY + 6;
    doc.text(`Name: ${name ?? ""}`, x, y); y += 5;
    if (designation !== undefined) { doc.text(`Designation: ${designation ?? ""}`, x, y); y += 5; }
    if (date !== undefined) { doc.text(`Date: ${date ?? ""}`, x, y); y += 5; }
    doc.text("Signature:", x, y);
    if (imgData) {
      doc.addImage(imgData, "PNG", x + 22, y - 3, 40, 12);
    }
  };

  renderSigBlock(14, sigBaseY, "GENERATED", sig.preparedName, sig.preparedDesignation, undefined, sig.preparedSignature);
  renderSigBlock(W / 2 - 30, sigBaseY, "DIVISION APPROVED", sig.clientApprovedName, undefined, sig.clientApprovedDate, sig.clientApprovedSignature);
  renderSigBlock(W - 80, sigBaseY, "REVIEWED", sig.approvedName, sig.approvedDesignation, undefined, sig.approvedSignature);

  if (hasSeniorMgr) {
    renderSigBlock(W - 80, sigBaseY + 35, "APPROVED", sig.seniorMgrName, sig.seniorMgrDesignation, undefined, sig.seniorMgrSignature);
  }

  return doc;
}
