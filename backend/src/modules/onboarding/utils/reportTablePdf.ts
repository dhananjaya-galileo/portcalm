import PDFDocument from "pdfkit";

export interface PdfTable {
  title: string;
  columns: { header: string; width: number }[];
  rows: (string | number)[][];
}

const MARGIN = 30;
const ROW_PAD = 4;
const FONT_SIZE = 7.5;

/**
 * Renders one or more simple tables to a landscape A4 PDF — used for the
 * Client Service report downloads. Column widths are relative weights and
 * are scaled to the page width; long cells wrap and rows grow to fit.
 */
export function generateReportTablesPdf(
  heading: string,
  subheading: string,
  tables: PdfTable[],
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: MARGIN });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width - MARGIN * 2;
    const bottom = () => doc.page.height - MARGIN;

    doc.font("Helvetica-Bold").fontSize(14).text(heading);
    doc.font("Helvetica").fontSize(9).fillColor("#555").text(subheading);
    doc.fillColor("#000").moveDown(0.8);

    tables.forEach((table, tableIndex) => {
      const totalWeight = table.columns.reduce((s, c) => s + c.width, 0);
      const widths = table.columns.map((c) => (c.width / totalWeight) * pageWidth);

      const rowHeight = (cells: string[], bold: boolean) => {
        doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(FONT_SIZE);
        return (
          Math.max(
            ...cells.map((cell, i) =>
              doc.heightOfString(cell, { width: widths[i] - ROW_PAD * 2 }),
            ),
          ) +
          ROW_PAD * 2
        );
      };

      const drawRow = (cells: string[], bold: boolean, fill?: string) => {
        const h = rowHeight(cells, bold);
        let x = MARGIN;
        const y = doc.y;
        if (fill) doc.rect(MARGIN, y, pageWidth, h).fill(fill).fillColor("#000");
        doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(FONT_SIZE);
        cells.forEach((cell, i) => {
          doc.text(cell, x + ROW_PAD, y + ROW_PAD, { width: widths[i] - ROW_PAD * 2 });
          x += widths[i];
        });
        doc
          .moveTo(MARGIN, y + h)
          .lineTo(MARGIN + pageWidth, y + h)
          .lineWidth(0.3)
          .strokeColor("#ccc")
          .stroke();
        doc.x = MARGIN;
        doc.y = y + h;
      };

      const headers = table.columns.map((c) => c.header);

      if (tableIndex > 0) doc.moveDown(1);
      if (doc.y + 60 > bottom()) doc.addPage();
      doc.font("Helvetica-Bold").fontSize(11).text(table.title, MARGIN);
      doc.moveDown(0.3);
      drawRow(headers, true, "#DDEBF7");

      if (table.rows.length === 0) {
        doc.font("Helvetica").fontSize(FONT_SIZE).text("No records.", MARGIN + ROW_PAD, doc.y + ROW_PAD);
        doc.moveDown(0.5);
        return;
      }

      for (const row of table.rows) {
        const cells = row.map((v) => String(v ?? ""));
        if (doc.y + rowHeight(cells, false) > bottom()) {
          doc.addPage();
          drawRow(headers, true, "#DDEBF7");
        }
        drawRow(cells, false);
      }
    });

    doc.end();
  });
}
