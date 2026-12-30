import PDFDocument from "pdfkit";
import { PCECRequestPDFData } from "../dtos/pcec-request.dto";

export class PCECRequestPdfGenerator {
  /* ===================================================== */
  /* Base64 Signature Utilities (Same as Contract PDF)     */
  /* ===================================================== */

  private isValidBase64Image(str?: string): boolean {
    if (!str) return false;

    try {
      if (str.startsWith("data:image/")) {
        const base64Data = str.split(",")[1];
        if (!base64Data) return false;
        return (
          Buffer.from(base64Data, "base64").toString("base64") === base64Data
        );
      }

      return Buffer.from(str, "base64").toString("base64") === str;
    } catch {
      return false;
    }
  }

  private async processSignatureImage(
    signatureImage?: string,
  ): Promise<Buffer | null> {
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

  /* ===================================================== */
  /* MAIN PDF GENERATOR                                   */
  /* ===================================================== */

  async generatePDFBuffer(
    data: PCECRequestPDFData,
    logoPath?: string,
  ): Promise<Buffer> {
    return new Promise(async (resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: "A4",
          margin: 50,
        });

        const buffers: Buffer[] = [];
        doc.on("data", buffers.push.bind(buffers));
        doc.on("end", () => resolve(Buffer.concat(buffers)));

        const left = doc.page.margins.left;
        const right = doc.page.margins.right;
        const top = doc.page.margins.top;
        const pageWidth = doc.page.width;
        const pageHeight = doc.page.height;
        const contentWidth = pageWidth - left - right;

        
        

        /* ===================================================== */
        /* HEADER                                                */
        /* ===================================================== */

        doc.fontSize(9).text("Unrestricted", left, top - 20);

        if (logoPath) {
          try {
            doc.image(logoPath, left, top, { width: 110 });
          } catch {}
        }

        doc
          .fontSize(9)
          .text(
            "Port City BPO (Private) Limited\n(Reg. No. POC000289735)\n2nd Floor, Aitken Spence Tower II,\n315, Vauxhall Street, Colombo 02,\n00200 Sri Lanka.\nwww.portcitybpo.lk",
            left,
            top,
            { width: contentWidth, align: "right" },
          );

        let currentY = top + 120;

        /* ===================================================== */
        /* DATE                                                  */
        /* ===================================================== */

        doc.font("Helvetica-Bold").fontSize(10);
        doc.text("Date of Issue", left, currentY);
        doc.font("Helvetica");
        doc.text(data.date, left, currentY + 15);

        currentY += 50;

        /* ===================================================== */
        /* ADDRESS                                               */
        /* ===================================================== */

        doc
          .fontSize(10)
          .text("The Director General", left, currentY)
          .text("The Colombo Port City Economic Commission")
          .text("Unit 901, 9th Floor, One Galle Face Tower,")
          .text("1A Centre Road, Colombo 2.");

        currentY += 80;

        doc.text("Dear Sir,", left);
        currentY += 30;

        /* ===================================================== */
        /* SUBJECT                                               */
        /* ===================================================== */

        doc
          .font("Helvetica-Bold")
          .fontSize(12)
          .text(
            "REQUEST FOR VISA UNDER PORT CITY ECONOMIC COMMISSION",
            left,
            currentY,
            { width: contentWidth, align: "center" },
          )
          .font("Helvetica");

        currentY += 40;

        /* ===================================================== */
        /* BODY                                                  */
        /* ===================================================== */

        const body = `We ${data.companyName} hereby request to facilitate obtaining visa’s for below mentioned persons under the respective visa category as per ${data.gazetteReference}.`;

        doc.fontSize(10).text(body, left, currentY, {
          width: contentWidth,
          align: "justify",
        });

        currentY = doc.y + 25;

        /* ===================================================== */
        /* TABLE                                                 */
        /* ===================================================== */

        currentY = this.drawEmployeeTable(doc, data, currentY);

        currentY += 60;

        /* ===================================================== */
        /* PREVENT OVERLAP WITH FOOTER                           */
        /* ===================================================== */

        const footerHeight = 80;
        const requiredSpace = 140;

        if (pageHeight - currentY < requiredSpace + footerHeight) {
          doc.addPage();
          currentY = top;
        }

        /* ===================================================== */
        /* SIGNATURE SECTION (LEFT COLUMN STACKED)               */
        /* ===================================================== */

        doc.font("Helvetica").fontSize(10).text("Thank you,", left);

        doc.moveDown(1);

        doc
          .font("Helvetica-Bold")
          .fontSize(11)
          .text(data.companyName.toUpperCase(), left);

        doc.moveDown(1.2);

        const signatureBuffer = await this.processSignatureImage(
          data.signatureUrl,
        );

        const signatureX = left;
        const signatureY = doc.y;

        if (signatureBuffer) {
          try {
            doc.image(signatureBuffer, signatureX, signatureY, {
              width: 120,
            });
          } catch {
            doc.text("______________________________", signatureX, signatureY);
          }
        } else {
          doc.text("______________________________", signatureX, signatureY);
        }

        doc.moveDown(3);

        doc.font("Helvetica").fontSize(10).text(data.ceoName, left);
        doc.moveDown(0.5);
        doc.font("Helvetica").fontSize(9).text(data.ceoDesignation, left);

        /* ===================================================== */
        /* FOOTER                                                */
        /* ===================================================== */

        const footerY = pageHeight - 70;

        doc
          .fontSize(7)
          .text(
            "A Company registered as an offshore company in Sri Lanka in terms of Part XI of the Companies Act No. 7 of 2007 on the recommendation of the Colombo Port City Economic Commission under section 41 of the Colombo Port City Economic Commission Act No. 11 of 2021",
            left,
            footerY,
            { width: contentWidth, align: "center" },
          );

        doc.end();
      } catch (err) {
        reject(err);
      }
    });
  }

  /* ===================================================== */
  /* AUTO-FIT TABLE                                        */
  /* ===================================================== */

  private drawEmployeeTable(
    doc: PDFKit.PDFDocument,
    data: PCECRequestPDFData,
    startY: number,
  ): number {
    const left = doc.page.margins.left;
    const right = doc.page.margins.right;
    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - left - right;

    const padding = 6;
    const borderColor = "#b5b5b5";

    const baseWidths = [40, 120, 170, 100, 90, 90, 130];
    const totalBase = baseWidths.reduce((a, b) => a + b, 0);
    const scaleFactor = contentWidth / totalBase;
    const colWidths = baseWidths.map((w) => w * scaleFactor);

    const headers = [
      "No.",
      "Name",
      "Designation",
      "Passport No.",
      "Nationality",
      "VISA Type",
      "Duration",
    ];

    let y = startY;
    let x = left;

    doc.font("Helvetica-Bold").fontSize(9);

    const headerHeight = 28;

    headers.forEach((h, i) => {
      doc.rect(x, y, colWidths[i], headerHeight).stroke(borderColor);
      doc.text(h, x + padding, y + 8, {
        width: colWidths[i] - padding * 2,
        align: "center",
      });
      x += colWidths[i];
    });

    y += headerHeight;
    doc.font("Helvetica").fontSize(9);

    const rows = [
      { ...data.mainApplicant, nationality: "—", visaType: "Employment" },
      ...data.dependents.map((d) => ({
        ...d,
        designation: d.relationship,
        nationality: "—",
      })),
    ];

    rows.forEach((row, index) => {
      x = left;

      const values = [
        index + 1,
        row.name,
        row.designation,
        row.passportNumber,
        row.nationality,
        row.visaType || "Employment",
        row.duration,
      ];

      let rowHeight = 20;

      values.forEach((val, i) => {
        const height = doc.heightOfString(String(val), {
          width: colWidths[i] - padding * 2,
        });
        if (height + padding * 2 > rowHeight) {
          rowHeight = height + padding * 2;
        }
      });

      values.forEach((val, i) => {
        doc.rect(x, y, colWidths[i], rowHeight).stroke(borderColor);
        doc.text(String(val), x + padding, y + padding, {
          width: colWidths[i] - padding * 2,
          align: "center",
        });
        x += colWidths[i];
      });

      y += rowHeight;
    });

    return y;
  }
}
