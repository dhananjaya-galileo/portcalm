// src/templates/dieRequestPdfGenerator.ts

import PDFDocument from "pdfkit";
import path from "path";
import fs from "fs";
import { DIEApplicantDto, DIERequestPDFData } from "../dtos/die-request.dto";

export class DIERequestPdfGenerator {
  async generatePDFBuffer(data: DIERequestPDFData): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: "A4",
          margin: 50,
        });

        const buffers: Buffer[] = [];
        doc.on("data", buffers.push.bind(buffers));
        doc.on("end", () => resolve(Buffer.concat(buffers)));

        const yellow = data.highlightColor || "#fff200";
        const greyBorder = "#b5b5b5";

        const leftMargin = doc.page.margins.left;
        const rightMargin = doc.page.margins.right;
        const topMargin = doc.page.margins.top;
        const pageWidth = doc.page.width;

        // =====================================================
        // HEADER SECTION (LOGO LEFT + COMPANY DETAILS RIGHT)
        // =====================================================
        try {
          const logoPath = path.join(
            process.cwd(),
            "public",
            "PortCityBpo.png",
          );

          const logoWidth = 110;

          if (fs.existsSync(logoPath)) {
            // LOGO TOP LEFT
            doc.image(logoPath, leftMargin, topMargin, {
              width: logoWidth,
            });
          }

          // COMPANY DETAILS TOP RIGHT
          doc
            .fontSize(9)
            .font("Helvetica")
            .text(
              "Port City BPO (Private) Limited\n(Reg. No. POC000289735)\n2nd Floor, Aitken Spence Tower II,\n315, Vauxhall Street, Colombo 02,\n00200 Sri Lanka.\nwww.portcitybpo.lk",
              leftMargin,
              topMargin,
              {
                width: pageWidth - leftMargin - rightMargin,
                align: "right",
              },
            );
        } catch (error) {
          console.warn("Logo load failed:", error);
        }

        // Start content below header
        let currentY = topMargin + 120;

        // =====================================================
        // DATE OF ISSUE
        // =====================================================
        doc
          .font("Helvetica-Bold")
          .fontSize(10)
          .text("Date of Issue", leftMargin, currentY);

        doc
          .rect(leftMargin, currentY + 12, 120, 14)
          .fill(yellow)
          .stroke();

        doc
          .fillColor("black")
          .font("Helvetica")
          .text(data.dateOfIssue, leftMargin + 2, currentY + 14);

        currentY += 40;

        // =====================================================
        // ADDRESS BLOCK
        // =====================================================
        doc
          .fontSize(10)
          .text("Controller General", leftMargin, currentY)
          .text("Department of Immigration and Emigration")
          .text('"Suhurupaya", Sri Subhuthipura Road,')
          .text("Battaramulla.");

        currentY += 70;

        doc.text("Dear Sir, Madam");

        currentY += 30;

        // =====================================================
        // TITLE (CENTER)
        // =====================================================
        doc
          .font("Helvetica-Bold")
          .fontSize(11)
          .text(
            "Requesting Landing Endorsement for Port City BPO (Pvt) Ltd",
            leftMargin,
            currentY,
            {
              width: pageWidth - leftMargin - rightMargin,
              align: "center",
            },
          );

        currentY += 30;

        // =====================================================
        // BODY PARAGRAPH WITH HIGHLIGHTS
        // =====================================================
        doc.font("Helvetica").fontSize(10);

        doc.text(
          "With reference to the letters issued on ",
          leftMargin,
          currentY,
          {
            continued: true,
          },
        );

        highlightText(doc, data.referenceDate, yellow);

        doc.text(" (Ref. No: ", { continued: true });

        highlightText(doc, data.referenceNumber, yellow);

        doc.text(") by ", { continued: true });

        doc.text(
          `${data.referencePerson}, ${data.referencePersonDesignation} `,
          { continued: true },
        );

        doc.text(
          "of Colombo Port City Economic Commission requesting landing endorsements for ",
          { continued: true },
        );

        highlightText(doc, String(data.numberOfEmployees), yellow);

        doc.text(
          ` employees of ${data.companyName}. Kindly grant your approval for the landing endorsement for below mentioned applicant.`,
          {
            width: pageWidth - leftMargin - rightMargin,
          },
        );

        currentY = doc.y + 25;

        // =====================================================
        // TABLE
        // =====================================================
        drawTable(doc, data.applicants, currentY, yellow, greyBorder);

        currentY = doc.y + 20;

        // =====================================================
        // CLOSING
        // =====================================================
        doc.text(
          "Your cooperation in this regard is highly appreciated.",
          leftMargin,
        );

        currentY = doc.y + 20;

        doc.text("Yours faithfully,", leftMargin);

        doc.font("Helvetica-Bold").text("PORT CITY BPO (PVT) LTD");

        currentY = doc.y + 30;

        doc.font("Helvetica").text(data.signatoryName, leftMargin);
        doc.text(data.signatoryDesignation);

        // =====================================================
        // FOOTER
        // =====================================================
        const footerStartY = doc.page.height - 90;

        doc
          .fontSize(7)
          .fillColor("black")
          .text(
            "A Company registered as an offshore company in Sri Lanka in terms of Part XI of the Companies Act No. 7 of 2007 on the recommendation of the Colombo Port City Economic Commission under section 41 of the Colombo Port City Economic Commission Act No. 11 of 2021",
            leftMargin,
            footerStartY,
            {
              align: "center",
              width: pageWidth - leftMargin - rightMargin,
            },
          );

        const unrestrictedY = doc.y + 8;

        doc.fontSize(8).text("Unrestricted", leftMargin, unrestrictedY, {
          align: "center",
          width: pageWidth - leftMargin - rightMargin,
        });

        doc.end();
      } catch (err) {
        reject(err);
      }
    });
  }
}

// =====================================================
// INLINE HIGHLIGHT FUNCTION
// =====================================================
function highlightText(doc: PDFKit.PDFDocument, text: string, color: string) {
  const width = doc.widthOfString(text) + 4;
  const height = 14;
  const x = doc.x;
  const y = doc.y;

  doc.rect(x, y, width, height).fill(color);
  doc.fillColor("black").text(text, x + 2, y, { continued: true });
}

// =====================================================
// TABLE DRAW FUNCTION
// =====================================================
function drawTable(
  doc: PDFKit.PDFDocument,
  applicants: DIEApplicantDto[],
  startY: number,
  yellow: string,
  borderColor: string,
) {
  const headers = [
    "No.",
    "Name",
    "Designation",
    "Passport No.",
    "Nationality",
    "VISA Type",
    "Duration",
  ];

  const columnWidths = [30, 95, 90, 85, 75, 70, 75];
  const rowHeight = 20;
  const leftMargin = doc.page.margins.left;

  let x = leftMargin;
  let y = startY;

  doc.fontSize(9).font("Helvetica-Bold");

  headers.forEach((header, i) => {
    doc.rect(x, y, columnWidths[i], rowHeight).fill(yellow).stroke(borderColor);
    doc.fillColor("black").text(header, x + 4, y + 6);
    x += columnWidths[i];
  });

  doc.font("Helvetica").fontSize(9);

  for (let i = 0; i < 5; i++) {
    const applicant = applicants[i] || ({} as any);
    x = leftMargin;
    y += rowHeight;

    const row = [
      i + 1,
      applicant.name || "",
      applicant.designation || "",
      applicant.passportNumber || "",
      applicant.nationality || "",
      "Employment",
      applicant.duration || "",
    ];

    row.forEach((cell, col) => {
      doc.rect(x, y, columnWidths[col], rowHeight).stroke(borderColor);
      doc.text(String(cell), x + 4, y + 6, {
        width: columnWidths[col] - 8,
      });
      x += columnWidths[col];
    });
  }

  doc.y = y + rowHeight;
}
