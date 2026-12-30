import PDFDocument from "pdfkit";
import path from "path";
import fs from "fs";
import { DailyArrivalLetterPdfData } from "../dtos/daily-arrival-letter.dto";

export class DailyArrivalLetterPdfGenerator {
  private isValidBase64Image(str?: string | null): boolean {
    if (!str) return false;
    try {
      if (str.startsWith("data:image/")) {
        const base64Data = str.split(",")[1];
        if (!base64Data) return false;
        return Buffer.from(base64Data, "base64").toString("base64") === base64Data;
      }
      return Buffer.from(str, "base64").toString("base64") === str;
    } catch {
      return false;
    }
  }

  private processSignatureImage(signatureImage?: string | null): Buffer | null {
    if (!signatureImage || !this.isValidBase64Image(signatureImage)) {
      return null;
    }
    try {
      let base64Data: string;
      if (signatureImage.startsWith("data:image/")) {
        base64Data = signatureImage.split(",")[1];
      } else {
        base64Data = signatureImage;
      }
      return Buffer.from(base64Data, "base64");
    } catch {
      return null;
    }
  }

  async generatePDFBuffer(data: DailyArrivalLetterPdfData): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      try {
        // Layout mirrors the client's official sample ("Daily Arrival Letter - 12.10.2026.pdf"):
        // Times body text, superscript date ordinals, sans-serif table, signature sitting on the dotted line.
        const leftMargin = 63.75;
        const rightMargin = 37;

        const doc = new PDFDocument({
          size: "A4",
          margins: { top: 30, bottom: 30, left: leftMargin, right: rightMargin },
          bufferPages: true,
        });

        const buffers: Buffer[] = [];
        doc.on("data", buffers.push.bind(buffers));
        doc.on("end", () => resolve(Buffer.concat(buffers)));

        const pageWidth = doc.page.width;
        const pageHeight = doc.page.height;
        const contentWidth = pageWidth - leftMargin - rightMargin;

        const BODY = "Times-Roman";
        const BODY_BOLD = "Times-Bold";
        const BODY_SIZE = 11;
        const LINE_GAP = 1.5;
        const PARA_GAP = 8;
        const SUP_RATIO = 0.62;

        const TABLE_FONT = "Helvetica";
        const TABLE_FONT_BOLD = "Helvetica-Bold";
        const TABLE_SIZE = 8;
        const borderColor = "#000000";
        const padding = 3;

        // Page 1 carries the letterhead footer text + ribbon; keep content above it.
        const PAGE1_MAX_Y = 745;
        const NEXT_PAGE_MAX_Y = pageHeight - 50;
        const NEXT_PAGE_TOP = 100;

        type Seg = { text: string; font?: string; size?: number; sup?: boolean };

        // "12th October 2026" -> 12 + superscript "th" + " October 2026"
        const dateSegs = (s: string, font = BODY, size = BODY_SIZE): Seg[] => {
          const m = /^(\d{1,2})(st|nd|rd|th)(\s.*)$/.exec(s || "");
          if (!m) return [{ text: s, font, size }];
          return [
            { text: m[1], font, size },
            { text: m[2], font, size, sup: true },
            { text: m[3], font, size },
          ];
        };

        const segSize = (s: Seg) => (s.sup ? (s.size ?? BODY_SIZE) * SUP_RATIO : s.size ?? BODY_SIZE);

        const segWidth = (s: Seg) => {
          doc.font(s.font ?? BODY).fontSize(segSize(s));
          return doc.widthOfString(s.text);
        };

        // Single-line run drawn at explicit positions (dates, heading). PDFKit's default "top"
        // baseline makes a smaller fragment drawn at the same y render as superscript.
        const drawLine = (
          segs: Seg[],
          y: number,
          opts: { align?: "left" | "center"; underline?: boolean } = {},
        ) => {
          const total = segs.reduce((w, s) => w + segWidth(s), 0);
          let x = opts.align === "center" ? leftMargin + (contentWidth - total) / 2 : leftMargin;
          const startX = x;
          let lineHeight = 0;
          segs.forEach((s) => {
            doc.font(s.font ?? BODY).fontSize(segSize(s));
            doc.text(s.text, x, y, { lineBreak: false });
            x += doc.widthOfString(s.text);
            if (!s.sup) lineHeight = Math.max(lineHeight, doc.currentLineHeight());
          });
          if (opts.underline) {
            const base = segs.find((s) => !s.sup) ?? segs[0];
            doc.font(base.font ?? BODY).fontSize(base.size ?? BODY_SIZE);
            const underlineY = y + doc.currentLineHeight() * 0.88;
            doc
              .save()
              .lineWidth(0.6)
              .moveTo(startX, underlineY)
              .lineTo(startX + total, underlineY)
              .stroke("#000000")
              .restore();
          }
          return y + lineHeight;
        };

        // Wrapping paragraph made of styled runs (bold company name, superscript ordinal).
        const drawParagraph = (segs: Seg[], y: number, align: "left" | "justify" = "justify") => {
          segs.forEach((s, i) => {
            doc.font(s.font ?? BODY).fontSize(segSize(s));
            const opts = {
              width: contentWidth,
              align,
              lineGap: LINE_GAP,
              continued: i < segs.length - 1,
            };
            if (i === 0) doc.text(s.text, leftMargin, y, opts);
            else doc.text(s.text, opts);
          });
          doc.font(BODY).fontSize(BODY_SIZE);
          return doc.y;
        };

        const para = (text: string, y: number, align: "left" | "justify" = "justify") =>
          drawParagraph([{ text }], y, align);

        // =====================================================
        // PAGE 1: LETTERHEAD BACKGROUND
        // =====================================================
        const letterheadBgPath = path.join(process.cwd(), "public", "PortCityLetterheadBg.jpg");
        if (fs.existsSync(letterheadBgPath)) {
          doc.image(letterheadBgPath, 0, 0, { width: pageWidth, height: pageHeight });
        } else {
          // Fallback simple header if background image missing
          try {
            const logoPath = path.join(process.cwd(), "public", "PortCityBpo.png");
            if (fs.existsSync(logoPath)) {
              doc.image(logoPath, leftMargin, 40, { width: 100 });
            }
          } catch {
            // ignore
          }

          doc
            .fontSize(8.5)
            .font("Helvetica")
            .text(
              "Port City BPO (Private) Limited\n(Reg. No. PC00289735)\n2nd Floor, Aitken Spence Tower II,\n315, Vauxhall Street, Colombo 02,\n00200 Sri Lanka.\nwww.portcitybpo.lk",
              leftMargin,
              40,
              {
                width: contentWidth,
                align: "right",
              },
            );
        }

        doc.fillColor("black");

        // Start content below letterhead header
        let currentY = 164;

        // Date of issue
        currentY = drawLine(dateSegs(data.letterDate), currentY) + 15;

        // Address block
        const address =
          data.controllerGeneralAddress ||
          "The Controller General\nDepartment of Immigration and Emigration\nSuhurupaya,\nBattaramulla.";
        doc.font(BODY).fontSize(BODY_SIZE).text(address, leftMargin, currentY, { lineGap: 0.5 });
        currentY = doc.y + 15;

        doc.font(BODY).fontSize(BODY_SIZE).text("Dear Sir,", leftMargin, currentY);
        currentY = doc.y + 28;

        // Heading / Subject (bold, underlined, centred)
        currentY =
          drawLine(
            [{ text: "Arrival of Foreign Employees – ", font: BODY_BOLD }, ...dateSegs(data.arrivalDate, BODY_BOLD)],
            currentY,
            { align: "center", underline: true },
          ) + 28;

        // Paragraph 1
        currentY =
          drawParagraph(
            [
              { text: "Port City BPO (Private) Limited", font: BODY_BOLD },
              { text: " is pleased to inform you of the arrival of our foreign employees on " },
              ...dateSegs(data.arrivalDate),
              { text: "." },
            ],
            currentY,
          ) + PARA_GAP;

        currentY =
          para(
            "We have obtained the necessary Landing Endorsements for these employees from your department, having submitted all required documentation, including the recommendations from the Port City Economic Commission. As part of our standard onboarding and visa application process, we have also obtained police clearance certificates for each of the arriving employees.",
            currentY,
          ) + PARA_GAP;

        currentY =
          para(
            "Our company assumes full responsibility for the professional activities and employment of these individuals for the specific roles they will undertake at Port City BPO (Private) Limited. We affirm our commitment to ensuring their compliance with all applicable Sri Lankan laws and regulations throughout their assignment.",
            currentY,
          ) + PARA_GAP;

        currentY =
          para(
            "Each employee will be carrying the following documents for presentation upon arrival at the Bandaranaike International Airport:",
            currentY,
          ) + PARA_GAP;

        // Numbered list with hanging indent
        const numberX = leftMargin + 17;
        const itemX = leftMargin + 35;
        [
          "Valid Landing Endorsement / Resident Visa",
          "Employment Contract with Port City BPO (Private) Limited",
          "Port City Economic Commission Recommendation Letter",
        ].forEach((item, i) => {
          doc.font(BODY).fontSize(BODY_SIZE);
          doc.text(`${i + 1}.`, numberX, currentY, { lineBreak: false });
          doc.text(item, itemX, currentY, { width: contentWidth - (itemX - leftMargin) });
          currentY = doc.y + 1;
        });
        currentY += PARA_GAP + 4;

        currentY =
          para(
            "The details of the arriving staff and their flight information are provided below for your kind reference:",
            currentY,
          ) + PARA_GAP + 4;

        // =====================================================
        // TABLE
        // =====================================================
        // Proportions from the official docx, scaled to the text width so the table aligns with the paragraphs.
        const baseColWidths = [22.5, 84.15, 57.75, 53.3, 160.15, 69.65, 54.85];
        const baseTotal = baseColWidths.reduce((a, b) => a + b, 0);
        const colWidths = baseColWidths.map((w) => (w * contentWidth) / baseTotal);
        const headers = [
          "No",
          "Full Name (as per passport)",
          "Passport Number",
          "Nationality",
          "Designation",
          "Flight Number (Arrival)",
          "Arrival time in Sri Lanka",
        ];

        const headerBgColor = "#d9e2f3";
        doc.lineWidth(0.5);

        const drawTableHeader = (yPos: number) => {
          doc.font(TABLE_FONT_BOLD).fontSize(TABLE_SIZE);
          let headerHeight = 0;
          headers.forEach((h, i) => {
            headerHeight = Math.max(
              headerHeight,
              doc.heightOfString(h, { width: colWidths[i] - padding * 2 }) + padding * 2,
            );
          });

          let x = leftMargin;
          headers.forEach((h, i) => {
            doc.rect(x, yPos, colWidths[i], headerHeight).fillAndStroke(headerBgColor, borderColor);
            doc.fillColor("black").font(TABLE_FONT_BOLD).fontSize(TABLE_SIZE);
            doc.text(h, x + padding, yPos + padding, {
              width: colWidths[i] - padding * 2,
              align: "left",
            });
            x += colWidths[i];
          });
          doc.fillColor("black");
          return yPos + headerHeight;
        };

        let maxPageY = PAGE1_MAX_Y;

        // Ensure the header + at least one row fit on the current page
        if (currentY + 50 > maxPageY) {
          doc.addPage();
          currentY = NEXT_PAGE_TOP;
          maxPageY = NEXT_PAGE_MAX_Y;
        }

        currentY = drawTableHeader(currentY);

        for (const [index, applicant] of data.applicants.entries()) {
          const values = [
            String(index + 1),
            applicant.fullName,
            applicant.passportNumber,
            applicant.nationality,
            applicant.designation,
            applicant.flightNumber,
            applicant.arrivalTime,
          ];

          doc.font(TABLE_FONT).fontSize(TABLE_SIZE);
          let rowHeight = 14;
          values.forEach((val, i) => {
            const h = doc.heightOfString(val || "-", {
              width: colWidths[i] - padding * 2,
            });
            if (h + padding * 2 > rowHeight) {
              rowHeight = h + padding * 2;
            }
          });

          if (currentY + rowHeight > maxPageY) {
            doc.addPage();
            currentY = NEXT_PAGE_TOP;
            maxPageY = NEXT_PAGE_MAX_Y;
            currentY = drawTableHeader(currentY);
            doc.font(TABLE_FONT).fontSize(TABLE_SIZE);
          }

          let x = leftMargin;
          values.forEach((val, i) => {
            doc.rect(x, currentY, colWidths[i], rowHeight).stroke(borderColor);
            doc.text(val || "-", x + padding, currentY + padding, {
              width: colWidths[i] - padding * 2,
              align: "left",
            });
            x += colWidths[i];
          });

          currentY += rowHeight;
        }

        // =====================================================
        // CLOSING SECTION
        // If on Page 1, always break to Page 2 (as in official client letters).
        // If already on Page 2 or later, only break if remaining height is tight.
        // =====================================================
        if (doc.bufferedPageRange().count === 1) {
          doc.addPage();
          currentY = NEXT_PAGE_TOP;
        } else if (currentY + 260 > NEXT_PAGE_MAX_Y) {
          doc.addPage();
          currentY = NEXT_PAGE_TOP;
        } else {
          currentY += 20;
        }

        currentY =
          para(
            "We kindly request your customary assistance to ensure a smooth and efficient arrival and immigration process for our employees.",
            currentY,
            "left",
          ) + PARA_GAP;

        const hrHotline = data.hrHotline || "077-0727152";
        const gmName = data.gmName || "Mr. Yudesh Gunaratne";
        const gmTitle = data.gmTitle || "General Manager - Operations";
        const gmPhone = data.gmPhone || "077-1939733";
        const visaOps =
          data.visaOpsContact ||
          "Mr. Gehan Wijesinghe, Assistant Manager - Visa Operations, at 077-0666856";

        currentY =
          para(
            `Should you require any further information or clarification, please do not hesitate to contact our HR Hotline at ${hrHotline}, ${gmName}, ${gmTitle}, at ${gmPhone}, or ${visaOps}.`,
            currentY,
            "left",
          ) + PARA_GAP;

        currentY = para("Thank you for your cooperation.", currentY, "left") + PARA_GAP + 8;

        currentY = para("Yours faithfully,", currentY, "left");
        currentY = para("PORT CITY BPO (PRIVATE) LIMITED", currentY, "left");

        // Signature sits on the dotted line (image bottom overlaps the dots), as in the signed sample.
        const dottedLineY = currentY + 46;

        const sigBuffer =
          data.signatureBuffer || this.processSignatureImage(data.signatureUrl);
        const signatureImgToUse: Buffer | null = sigBuffer || null;

        if (signatureImgToUse) {
          try {
            const img = (doc as any).openImage(signatureImgToUse);
            const scale = Math.min(180 / img.width, 42 / img.height);
            const imgHeight = img.height * scale;
            doc.image(img, leftMargin - 8, dottedLineY + 9 - imgHeight, {
              width: img.width * scale,
              height: imgHeight,
            });
          } catch {
            // unreadable signature image: leave the signing space blank
          }
        }

        doc.font(BODY).fontSize(BODY_SIZE).text("…………………………………………", leftMargin, dottedLineY, {
          lineBreak: false,
        });
        currentY = dottedLineY + doc.currentLineHeight() + 1;

        // Signatory name & designation are affixed only at approval, together with the signature.
        // Until then the signing block stays blank (dotted line only).
        if (signatureImgToUse) {
          currentY = para(gmName.replace(/^(Mr|Mrs|Ms|Miss|Dr)\.?\s+/i, ""), currentY, "left");
          currentY = para(`(${gmTitle})`, currentY, "left");
        } else {
          doc.font(BODY).fontSize(BODY_SIZE);
          currentY += (doc.currentLineHeight() + LINE_GAP) * 2;
        }
        currentY += 14;

        const ccText =
          data.ccLine ||
          "Chief Immigration Officer, Bandaranaike International Airport, Katunayake.";
        const ccLine = /^cc\s*:/i.test(ccText) ? ccText : `Cc: ${ccText}`;
        para(ccLine, currentY, "left");

        doc.end();
      } catch (err) {
        reject(err);
      }
    });
  }
}
