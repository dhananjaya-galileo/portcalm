// PDF for the emailed HR / Visa revenue reports — A3 landscape, same layout as the in-app export.
import PDFDocument from "pdfkit";
import {
  REVENUE_REPORT_TITLES,
  type RevenueReportApproval,
  type RevenueReportData,
  type RevenueReportType,
} from "../types/revenueReportEmail.types";
import {
  BLANK_SIGN_LINE,
  HANDED_OVER_LABEL,
  VISA_REVENUE_COLUMN_GROUPS,
  buildSignOffs,
  decodeSignature,
  formatRole,
  formatSalary,
  visaRevenueFigures,
  type SignOff,
} from "./revenueReportLayout.util";

const MM = 72 / 25.4; // points per mm
const MARGIN = 14 * MM;
const NAVY = "#1E3A5F";
const ALT_ROW = "#F5F7FA";
const TOTAL_ROW = "#E8EDF5";
const BORDER = "#BFBFBF";
const FONT_SIZE = 7.5;
const CELL_PAD = 2.5 * MM;

interface HeaderCell {
  text: string;
  col: number; // first column index
  colSpan: number;
  row: 0 | 1;
  rowSpan: 1 | 2;
}

const TEXT_COLUMN_LABELS = [
  "Product Code\n(Client Code)",
  "LOB Code\n(Sub Division Code)",
  "Client Name",
  "Sub Division Name",
];

function headerCells(isVisa: boolean): HeaderCell[] {
  const cells: HeaderCell[] = TEXT_COLUMN_LABELS.map((text, col) => ({ text, col, colSpan: 1, row: 0, rowSpan: 2 }));
  let col = 4;
  const groups = isVisa
    ? VISA_REVENUE_COLUMN_GROUPS.map((g) => ({ label: g.label, subs: g.columns.length > 1 ? g.columns.map((c) => c.label ?? "") : [] }))
    : [
        { label: "Salaries\n(Value $)", subs: [] as string[] },
        { label: "Onboarding (Headcount)", subs: ["Local", "Expat"] },
        { label: "HRM (Headcount)", subs: ["Local", "Expat"] },
      ];
  for (const g of groups) {
    if (g.subs.length > 0) {
      cells.push({ text: g.label, col, colSpan: g.subs.length, row: 0, rowSpan: 1 });
      g.subs.forEach((s, j) => cells.push({ text: s, col: col + j, colSpan: 1, row: 1, rowSpan: 1 }));
      col += g.subs.length;
    } else {
      cells.push({ text: g.label, col, colSpan: 1, row: 0, rowSpan: 2 });
      col += 1;
    }
  }
  return cells;
}

export function buildRevenueReportPdf(
  report: RevenueReportData,
  approvals: RevenueReportApproval[],
  type: RevenueReportType,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const isVisa = type === "VISA";
    const doc = new PDFDocument({ size: "A3", layout: "landscape", margin: MARGIN, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const W = doc.page.width;
    const pageH = doc.page.height;
    const tableW = W - MARGIN * 2;

    // ─ Title + meta
    doc.font("Helvetica-Bold").fontSize(13).fillColor(NAVY)
      .text(REVENUE_REPORT_TITLES[type].toUpperCase(), 0, 14 * MM - 10, { width: W, align: "center" });
    doc.fillColor("black").fontSize(8);
    [
      ["Report run date", report.reportMeta.runDate],
      ["Report run at time", report.reportMeta.runTime],
      ["Report period", report.reportMeta.reportPeriod],
    ].forEach(([label, val], i) => {
      const y = (22 + i * 5) * MM - 6;
      doc.font("Helvetica-Bold").text(label, MARGIN, y, { lineBreak: false });
      doc.font("Helvetica").text(`:  ${val}`, 60 * MM, y, { lineBreak: false });
    });

    // ─ Column widths: text columns get more room than figure columns
    const figureCount = isVisa ? visaRevenueFigures(report.totals.visa).length : 5;
    const weights = [1.3, 1.5, 2.4, 2.0, ...Array(figureCount).fill(1)];
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    const colW = weights.map((w) => (w / totalWeight) * tableW);
    const colX = colW.map((_, i) => MARGIN + colW.slice(0, i).reduce((a, b) => a + b, 0));
    const spanW = (col: number, span: number) => colW.slice(col, col + span).reduce((a, b) => a + b, 0);

    const textHeight = (text: string, width: number, bold = false) => {
      doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(FONT_SIZE);
      return doc.heightOfString(text, { width: width - CELL_PAD * 2 });
    };

    const drawCell = (
      text: string,
      x: number,
      y: number,
      w: number,
      h: number,
      opts: { fill?: string; color?: string; bold?: boolean; align?: "left" | "center" | "right"; border?: string },
    ) => {
      if (opts.fill) doc.rect(x, y, w, h).fill(opts.fill);
      doc.rect(x, y, w, h).lineWidth(0.5).strokeColor(opts.border ?? BORDER).stroke();
      doc.font(opts.bold ? "Helvetica-Bold" : "Helvetica").fontSize(FONT_SIZE).fillColor(opts.color ?? "black");
      const th = doc.heightOfString(text, { width: w - CELL_PAD * 2 });
      doc.text(text, x + CELL_PAD, y + (h - th) / 2, { width: w - CELL_PAD * 2, align: opts.align ?? "center" });
      doc.fillColor("black");
    };

    // ─ Table header (redrawn on each new page)
    const cells = headerCells(isVisa);
    const headerRowH = Math.max(
      ...cells.filter((c) => c.rowSpan === 1).map((c) => textHeight(c.text, spanW(c.col, c.colSpan), true) + CELL_PAD * 2),
      ...cells.filter((c) => c.rowSpan === 2).map((c) => (textHeight(c.text, spanW(c.col, c.colSpan), true) + CELL_PAD * 2) / 2),
    );
    const drawHeader = (y: number) => {
      for (const c of cells) {
        drawCell(c.text, colX[c.col], y + c.row * headerRowH, spanW(c.col, c.colSpan), headerRowH * c.rowSpan, {
          fill: NAVY, color: "white", bold: true, border: "white",
        });
      }
      return y + headerRowH * 2;
    };

    let y = drawHeader(40 * MM);

    const bodyRows: { values: string[]; total?: boolean }[] = [
      ...report.rows.map((row) => ({
        values: [
          row.divisionCode,
          row.subdivisionCode,
          row.clientName,
          row.subdivisionName,
          ...(isVisa
            ? visaRevenueFigures(row.visa).map((n) => (n ? String(n) : "-"))
            : [formatSalary(row.salaries), ...[row.onboarding.local, row.onboarding.expat, row.hrm.local, row.hrm.expat].map((n) => (n ? String(n) : "-"))]),
        ],
      })),
      {
        total: true,
        values: [
          "Total",
          ...(isVisa
            ? visaRevenueFigures(report.totals.visa).map((n) => (n ? String(n) : "-"))
            : [
                formatSalary(report.totals.salaries),
                ...[report.totals.onboarding.local, report.totals.onboarding.expat, report.totals.hrm.local, report.totals.hrm.expat].map((n) =>
                  n ? String(n) : "-",
                ),
              ]),
        ],
      },
    ];

    bodyRows.forEach((row, i) => {
      // A totals row's label spans the 4 text columns
      const layout = row.total
        ? [{ col: 0, span: 4 }, ...row.values.slice(1).map((_, j) => ({ col: 4 + j, span: 1 }))]
        : row.values.map((_, j) => ({ col: j, span: 1 }));
      const h = Math.max(...layout.map((l, j) => textHeight(row.values[j], spanW(l.col, l.span), row.total))) + CELL_PAD * 2;
      if (y + h > pageH - MARGIN) {
        doc.addPage();
        y = drawHeader(MARGIN);
      }
      const fill = row.total ? TOTAL_ROW : i % 2 === 1 ? ALT_ROW : undefined;
      layout.forEach((l, j) =>
        drawCell(row.values[j], colX[l.col], y, spanW(l.col, l.span), h, {
          fill,
          bold: row.total,
          align: row.total && j === 0 ? "right" : l.col < 4 ? "left" : "center",
        }),
      );
      y += h;
    });

    // ─ Signature blocks, two per row
    const blockH = 44 * MM;
    const sigColW = tableW / 2;
    const { signers, finance, handedOverDate } = buildSignOffs(approvals, type);
    let sigY = y + 12 * MM;

    const startNewPageIfNeeded = (height: number) => {
      if (sigY + height <= pageH - 10 * MM) return;
      doc.addPage();
      sigY = MARGIN;
    };

    const label = (text: string, x: number, yy: number, bold: boolean) =>
      doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(FONT_SIZE).fillColor("black").text(text, x, yy, { lineBreak: false });

    const drawSignOff = ({ heading, approval }: SignOff, x: number) => {
      let yy = sigY;
      label(heading, x, yy, true);
      yy += 6 * MM;
      label("Name:", x, yy, true);
      label(approval ? approval.approverName ?? "—" : "", x + 14 * MM, yy, false);
      yy += 5 * MM;
      label("Designation:", x, yy, true);
      label(approval ? formatRole(approval.approverRole) : "", x + 24 * MM, yy, false);
      yy += 8 * MM;
      const signature = approval?.signatureData ? decodeSignature(approval.signatureData) : null;
      if (signature) {
        try {
          doc.image(signature.buffer, x, yy, { fit: [55 * MM, 18 * MM] });
        } catch {
          /* ignore bad image data */
        }
      }
      yy += 20 * MM;
      label(`Signature: ${BLANK_SIGN_LINE}`, x, yy, false);
    };

    for (let i = 0; i < signers.length; i += 2) {
      startNewPageIfNeeded(blockH);
      signers.slice(i, i + 2).forEach((s, colIdx) => drawSignOff(s, MARGIN + colIdx * sigColW));
      sigY += blockH;
    }

    startNewPageIfNeeded(10 * MM);
    label(HANDED_OVER_LABEL, MARGIN, sigY, true);
    label(handedOverDate, 56 * MM, sigY, false);
    sigY += 10 * MM;

    startNewPageIfNeeded(blockH);
    drawSignOff(finance, MARGIN);

    doc.end();
  });
}
