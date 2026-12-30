import { PDFDocument, StandardFonts } from "pdf-lib";
import fs from "fs";

export interface WorkOrderReferencePdfConfig {
  title: string;
  leftHeader: { label: string; value: string }[];
  rightHeader: { label: string; value: string }[];
  columns: string[];
  rows: string[][];
}

export class WorkOrderReferencePdfGenerator {
  async generateBuffer(
    config: WorkOrderReferencePdfConfig,
    logoPath?: string,
  ): Promise<Buffer> {
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([842, 595]); // landscape A4
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const { width: _width, height } = page.getSize();
    let y = height - 40;

    // Optional logo (top-left)
    if (logoPath && fs.existsSync(logoPath)) {
      try {
        const imgBytes = fs.readFileSync(logoPath);
        const img = await pdfDoc.embedPng(imgBytes);
        page.drawImage(img, {
          x: 40,
          y: height - 90,
          width: 70,
          height: 70,
        });
      } catch {
        // ignore logo failures
      }
    }

    // Title
    page.drawText(config.title, {
      x: 210,
      y,
      size: 14,
      font: bold,
    });
    y -= 30;

    const drawHeaderRow = (
      label: string,
      value: string,
      xLabel: number,
      xValue: number,
    ) => {
      page.drawText(`${label} :`, {
        x: xLabel,
        y,
        size: 9,
        font: bold,
      });
      page.drawText(value || "-", {
        x: xValue,
        y,
        size: 9,
        font,
      });
      y -= 14;
    };

    const left = config.leftHeader;
    const right = config.rightHeader;
    const maxRows = Math.max(left.length, right.length);

    // Push header rows below the logo (logo bottom is at height-90, add 10px gap)
    if (logoPath) {
      y = Math.min(y, height - 100);
    }

    for (let i = 0; i < maxRows; i++) {
      const l = left[i];
      const r = right[i];
      if (l) drawHeaderRow(l.label, l.value, 40, 150);
      if (r) drawHeaderRow(r.label, r.value, 430, 520);
    }

    y -= 8;

    // Table header
    const colWidths = this.getColumnWidths(config.columns.length);
    let x = 40;
    config.columns.forEach((label, i) => {
      page.drawText(label, {
        x,
        y,
        size: 9,
        font: bold,
      });
      x += colWidths[i];
    });
    y -= 14;

    // Rows (limit similar to Excel layout)
    const maxRowsTable = Math.min(config.rows.length, 14);
    for (let rowIdx = 0; rowIdx < maxRowsTable; rowIdx++) {
      const row = config.rows[rowIdx] || [];
      x = 40;
      for (let i = 0; i < config.columns.length; i++) {
        const val = row[i] ?? "";
        page.drawText(val || "-", {
          x,
          y,
          size: 9,
          font,
        });
        x += colWidths[i];
      }
      y -= 12;
    }

    // Simple approval blocks
    y -= 20;
    page.drawText("REQUESTED", {
      x: 40,
      y,
      size: 10,
      font: bold,
    });
    page.drawText("REVIEWED", {
      x: 430,
      y,
      size: 10,
      font: bold,
    });
    y -= 14;
    page.drawText("NAME :", { x: 40, y, size: 9, font: bold });
    page.drawText("[Person who generating request]", {
      x: 110,
      y,
      size: 9,
      font,
    });
    page.drawText("REVIEWED BY :", { x: 430, y, size: 9, font: bold });
    page.drawText("GEHAN WIJESINGHE", {
      x: 530,
      y,
      size: 9,
      font,
    });

    y -= 14;
    page.drawText("DATE :", { x: 40, y, size: 9, font: bold });
    page.drawText("[Date or report generation]", {
      x: 110,
      y,
      size: 9,
      font,
    });
    page.drawText("DATE :", { x: 430, y, size: 9, font: bold });
    page.drawText("Reviewed date of request", {
      x: 480,
      y,
      size: 9,
      font,
    });

    y -= 14;
    page.drawText("SIGNATURE :", { x: 40, y, size: 9, font: bold });
    page.drawText(
      "Signature of the person who generate the request",
      { x: 120, y, size: 9, font },
    );
    page.drawText("SIGNATURE :", { x: 430, y, size: 9, font: bold });
    page.drawText("Reviewed person signature", {
      x: 500,
      y,
      size: 9,
      font,
    });

    y -= 28;
    page.drawText("REVIEWED", {
      x: 40,
      y,
      size: 10,
      font: bold,
    });
    page.drawText("APPROVED", {
      x: 430,
      y,
      size: 10,
      font: bold,
    });
    y -= 14;
    page.drawText("Client NAME :", {
      x: 40,
      y,
      size: 9,
      font: bold,
    });
    page.drawText("[Contact Person Name]", {
      x: 130,
      y,
      size: 9,
      font,
    });
    page.drawText("REVIEWED BY :", {
      x: 430,
      y,
      size: 9,
      font: bold,
    });
    page.drawText("YUDESH GUNARATNE", {
      x: 530,
      y,
      size: 9,
      font,
    });

    y -= 14;
    page.drawText("DATE :", { x: 40, y, size: 9, font: bold });
    page.drawText("[Date or report generation]", {
      x: 110,
      y,
      size: 9,
      font,
    });
    page.drawText("DATE :", { x: 430, y, size: 9, font: bold });
    page.drawText("[Date or report generation]", {
      x: 480,
      y,
      size: 9,
      font,
    });

    y -= 14;
    page.drawText("SIGNATURE :", { x: 40, y, size: 9, font: bold });
    page.drawText("As per the Google form request.", {
      x: 120,
      y,
      size: 9,
      font,
    });
    page.drawText("SIGNATURE :", { x: 430, y, size: 9, font: bold });
    page.drawText("Approved person signature", {
      x: 510,
      y,
      size: 9,
      font,
    });

    y -= 28;
    page.drawText("CEO APPROVAL", {
      x: 430,
      y,
      size: 10,
      font: bold,
    });
    y -= 14;
    page.drawText("NAME :", { x: 430, y, size: 9, font: bold });
    page.drawText("GARY LEE SEATON", {
      x: 480,
      y,
      size: 9,
      font,
    });
    y -= 14;
    page.drawText("DATE :", { x: 430, y, size: 9, font: bold });
    page.drawText("[Date or report generation]", {
      x: 480,
      y,
      size: 9,
      font,
    });
    y -= 14;
    page.drawText("SIGNATURE :", {
      x: 430,
      y,
      size: 9,
      font: bold,
    });
    page.drawText("CEO Signature", {
      x: 500,
      y,
      size: 9,
      font,
    });

    const pdfBytes = await pdfDoc.save();
    return Buffer.from(pdfBytes);
  }

  private getColumnWidths(count: number): number[] {
    // Base widths tuned for 6–7 columns
    const base = [30, 130, 180, 120, 90, 120, 80];
    return base.slice(0, count);
  }
}

