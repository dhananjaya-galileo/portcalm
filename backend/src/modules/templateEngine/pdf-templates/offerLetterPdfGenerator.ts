import PDFDocument from "pdfkit";
import path from "path";
import fs from "fs";
import { OfferLetterPDFData } from "../dtos/offerLetter.dto";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

export class OfferLetterPdfGenerator {
  /**
   * Generate PDF buffer from data
   */
  async generatePDFBuffer(
    data: OfferLetterPDFData,
    signatureBuffer?: Buffer | any,
  ): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({ margin: 50, size: "A4" });
        const buffers: Buffer[] = [];

        doc.on("data", buffers.push.bind(buffers));
        doc.on("end", () => resolve(Buffer.concat(buffers)));
        doc.on("error", reject);

        // Call generatePDFContent and handle async operations
        this.generatePDFContent(doc, data, signatureBuffer)
          .then(() => doc.end())
          .catch(reject);
      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * Generate PDF content
   */
  private async generatePDFContent(
    doc: PDFKit.PDFDocument,
    data: OfferLetterPDFData,
    signatureBuffer?: Buffer | any,
  ) {
    // Set default font
    doc.font("Helvetica");

    /* ================= LOGO WITH COMPANY TEXT AT TOP RIGHT ================= */
    try {
      const logoPath = path.join(process.cwd(), "public", "PortCityBpo.png");

      if (fs.existsSync(logoPath)) {
        // Calculate position for top right
        const pageWidth = doc.page.width;
        const rightMargin = doc.page.margins.right;
        const topMargin = doc.page.margins.top;
        const logoWidth = 100;
        const logoHeight = 80;
        const logoX = pageWidth - rightMargin - logoWidth;
        const logoY = topMargin;

        // Add logo at top right
        doc.image(logoPath, logoX, logoY, {
          width: logoWidth,
          height: logoHeight,
        });

        // Save current position to restore later
        const currentX = doc.x;
        const currentY = doc.y;

        // Now add the company details below the logo
        const textStartY = logoY + logoHeight + 5;

        doc.x = logoX;
        doc.y = textStartY;

        // Company name
        doc
          .fontSize(9)
          .font("Helvetica-Bold")
          .text("Port City BPO (Private) Limited", logoX, doc.y, {
            width: logoWidth,
            align: "left",
          });

        doc.y += 12;
        doc
          .fontSize(8)
          .font("Helvetica")
          .text("2nd Floor, Aitken Spence Tower II,", logoX, doc.y, {
            width: logoWidth,
            align: "left",
          });

        doc.y += 5;
        doc.text("No. 315, Vauxhall Street,", logoX, doc.y, {
          width: logoWidth,
          align: "left",
        });

        doc.y += 5;
        doc.text("Colombo 02.", logoX, doc.y, {
          width: logoWidth,
          align: "left",
        });

        doc.y += 5;
        doc.text("T: 011 2 121 444 Reg.", logoX, doc.y, {
          width: logoWidth,
          align: "left",
        });

        doc.y += 5;
        doc.text("No. PCC 002897", logoX, doc.y, {
          width: logoWidth,
          align: "left",
        });

        // Reset to original position for main content
        doc.x = currentX;
        doc.y = currentY + 150; // Adjusted for less text
      } else {
        console.warn("Logo file not found at:", logoPath);
        this.addTextHeader(doc);
        doc.moveDown(3);
      }
    } catch (error) {
      console.warn("Failed to add logo:", error);
      this.addTextHeader(doc);
      doc.moveDown(3);
    }

    doc.moveDown(4);

    /* ================= CONFIDENTIAL ================= */
    doc.fontSize(10).font("Helvetica-Bold").text("CONFIDENTIAL", {
      underline: true,
    });

    doc.moveDown(1.5);

    /* ================= DATE ================= */
    const currentDate = this.formatDate(new Date());
    doc.fontSize(10).font("Helvetica").text(currentDate, { align: "left" });

    doc.moveDown(1.5);

    /* ================= ADDRESS ================= */
    doc.text(data.employeeName);
    doc.moveDown(0.5);

    if (data.addressLine2) {
      doc.text(`${data.addressLine1},`);
      doc.moveDown(0.5);
      doc.text(`${data.addressLine2},`);
      doc.moveDown(0.5);
    } else {
      doc.text(`${data.addressLine1},`);
      doc.moveDown(0.5);
    }

    doc.text(`${data.city}.`);
    doc.moveDown(0.5);

    if (data.country) {
      doc.text(data.country);
      doc.moveDown(0.5);
    }

    doc.moveDown(1.5);

    /* ================= SALUTATION ================= */
    const lastName = data.employeeName.split(" ").pop();
    const salutation = this.getSalutation(data.employeeName);

    doc.text(`Dear ${salutation} ${lastName},`);
    doc.moveDown(1.5);

    /* ================= SUBJECT ================= */
    doc.fontSize(10).font("Helvetica-Bold").text("Employment Offer", {
      underline: true,
    });

    doc.moveDown(1.5);

    /* ================= BODY ================= */
    const salaryInWords = this.numberToWords(data.monthlySalary);
    const startDateFormatted = this.formatDate(new Date(data.startDate));
    const contractType = data.contractType || "One Year Fixed Term Contract";

    // First paragraph
    doc
      .fontSize(10)
      .font("Helvetica")
      .text(
        "With reference to your application, and subsequent interviews with us, we are pleased to inform you that you have been offered the position of ",
        { continued: true },
      )
      .font("Helvetica-Bold")
      .text(data.position, { continued: true })
      .font("Helvetica")
      .text(` of this company with effect from `, { continued: true })
      .font("Helvetica-Bold")
      .text(startDateFormatted, { continued: true })
      .font("Helvetica")
      .text(` on a `, { continued: true })
      .font("Helvetica-Bold")
      .text(contractType, { continued: true })
      .font("Helvetica")
      .text(`. You will be paid a gross consolidated salary of `, {
        continued: true,
      })
      .font("Helvetica-Bold")
      .text(
        `${data.currency} ${data.monthlySalary.toFixed(2)} (${salaryInWords} US Dollars)`,
        { continued: true },
      )
      .font("Helvetica")
      .text(` per month inclusive of all statutory allowances.`, {
        align: "justify",
      });

    doc.moveDown(1.5);

    // Second paragraph
    doc.text(
      "Kindly accept this as a letter of confirmation of your appointment to the above post, pending issuance of a formal Letter of Appointment wherein all terms and conditions pertaining to your employment at our organization will be formally communicated to you.",
      { align: "justify" },
    );

    doc.moveDown(1.5);

    // Third paragraph
    doc.text(
      "The offer of employment is also conditional on the reports of previous employment, successful reference enquiries, background verification (Police Report), verification of bona-fide educational qualifications and medical report.",
      { align: "justify" },
    );

    doc.moveDown(1.5);

    // Fourth paragraph
    doc.text(
      "In consideration of the objective of furnishing this Offer of Employment, it is mutually agreed that neither party will have any claim for liquidated damages or redress in any court of law or tribunal, in the event either party is unable to carry through the intended actions.",
      { align: "justify" },
    );

    doc.moveDown(1.5);

    // Fifth paragraph
    doc.text(
      "Please send us the offer acceptance/ rejection within 03 working days upon receiving the letter.",
      { align: "justify" },
    );

    doc.moveDown(1.5);

    // Sixth paragraph
    doc.text(
      "Whilst congratulating you on your success, we warmly welcome you and wish you all the best in your career endeavors.",
      { align: "justify" },
    );

    doc.moveDown(3);

    /* ================= SIGNATURE SECTION ================= */
    doc.font("Helvetica-Bold").text("Yours Faithfully,");
    doc.moveDown(1);
    doc.font("Helvetica-Bold").text("PORT CITY BPO (PRIVATE) LIMITED");

    doc.moveDown(3);

    // Handle signature
    if (signatureBuffer) {
      try {
        let imageBuffer: Buffer;

        if (signatureBuffer.location) {
          const response = await fetch(signatureBuffer.location);
          if (!response.ok) {
            throw new Error(`Failed to fetch image: ${response.status}`);
          }
          const arrayBuffer = await response.arrayBuffer();
          imageBuffer = Buffer.from(arrayBuffer);
        } else if (Buffer.isBuffer(signatureBuffer)) {
          imageBuffer = signatureBuffer;
        } else if (
          signatureBuffer.buffer &&
          Buffer.isBuffer(signatureBuffer.buffer)
        ) {
          imageBuffer = signatureBuffer.buffer;
        } else {
          throw new ErrorHandler("Invalid signature format", 400);
        }

        const currentY = doc.y;
        const imageX = doc.page.margins.left;

        // Add signature image
        doc.image(imageBuffer, imageX, currentY, {
          width: 150,
          height: 40,
        });

        // Move cursor below image
        doc.y = currentY + 40 + 5;
        doc.font("Helvetica").text(data.approvedByName);
        doc.fontSize(9).text(data.approvedByPosition);
      } catch (error) {
        console.warn("Failed to add signature image:", error);
        this.addSignaturePlaceholder(doc, data);
      }
    } else {
      this.addSignaturePlaceholder(doc, data);
    }

    doc.moveDown(4);

    /* ================= DECLARATION SECTION WITH SPACING ================= */
    // First, save the starting position for declaration
    

    // Add some vertical space before the logo
    doc.moveDown(1); // Add space before logo

    // Add a simple logo at top-right corner of declaration section
    try {
      const logoPath = path.join(process.cwd(), "public", "PortCityBpo.png");

      if (fs.existsSync(logoPath)) {
        const pageWidth = doc.page.width;
        const rightMargin = doc.page.margins.right;

        // Smaller logo for declaration section
        const logoWidth = 100;
        const logoHeight = 80;
        const logoX = pageWidth - rightMargin - logoWidth;
        const logoY = doc.y; // Use current Y position (after the space)

        // Add logo at top-right of declaration section
        doc.image(logoPath, logoX, logoY, {
          width: logoWidth,
          height: logoHeight,
        });

        // Save position
        const savedX = doc.x;
        const savedY = doc.y;

        // Reset to left for declaration text
        doc.x = savedX;
        doc.y = savedY;
      }
    } catch (error) {
      console.warn("Failed to add declaration section logo:", error);
      // Continue without logo in declaration section
    }

    // Add space between logo and declaration paragraph
    doc.moveDown(8); // Increased space between logo and "I..." paragraph

    // Start declaration paragraph on the left
    // Declaration text with proper dots
    const declarationWidth =
      doc.page.width - doc.page.margins.left - doc.page.margins.right - 80;

    // "I" line with dots
    const iText = "I ";
    const dotsLength = 100;
    const dots = ".".repeat(dotsLength);

    doc.fontSize(10).font("Helvetica").text(iText, { continued: true });

    // Add dots
    doc.fontSize(10).text(dots, {
      continued: true,
      width: declarationWidth - doc.widthOfString(iText),
    });

    // Line break
    doc.moveDown(0.5);

    // Continue declaration text
    doc.text(
      "do hereby Accept/Reject the offer made above and will join Port City BPO (Private) Limited on",
      {
        width: declarationWidth,
      },
    );

    doc.moveDown(0.5);

    // Last line with dots
    const basedText =
      " based on the confirmation, meeting the mentioned conditions.";
    const prefixDots = ".".repeat(30);

    doc.text(prefixDots, { continued: true });
    doc.text(basedText);

    doc.moveDown(1.5);

    /* ================= DATE AND SIGNATURE LINE ================= */
    const leftColumnWidth =
      (doc.page.width - doc.page.margins.left - doc.page.margins.right) / 2;

    doc.text("Date:", {
      width: leftColumnWidth,
      continued: true,
    });

    doc.text("Signature:", {
      align: "right",
    });
  }

  /**
   * Helper method to add text header (fallback when logo not found)
   */
  private addTextHeader(doc: PDFKit.PDFDocument) {
    const pageWidth = doc.page.width;
    const rightMargin = doc.page.margins.right;
    const headerWidth = 200;
    const headerX = pageWidth - rightMargin - headerWidth;

    doc.x = headerX;
    doc.y = doc.page.margins.top;

    doc
      .fontSize(12)
      .font("Helvetica-Bold")
      .text("Port City BPO (Private) Limited", headerX, doc.y, {
        width: headerWidth,
        align: "right",
      });

    doc.y += 20;

    doc
      .fontSize(9)
      .font("Helvetica")
      .text("2nd Floor, Aitken Spence Tower II,", headerX, doc.y, {
        width: headerWidth,
        align: "right",
      });

    doc.y += 12;
    doc.text("No. 315, Vauxhall Street,", headerX, doc.y, {
      width: headerWidth,
      align: "right",
    });

    doc.y += 12;
    doc.text("Colombo 02.", headerX, doc.y, {
      width: headerWidth,
      align: "right",
    });

    doc.y += 12;
    doc.text("T: 011 2 121 444 Reg. No. PCC 002897", headerX, doc.y, {
      width: headerWidth,
      align: "right",
    });

    // Reset position
    doc.x = doc.page.margins.left;
    doc.y = doc.page.margins.top + 100;
  }

  /**
   * Helper method to add signature placeholder
   */
  private addSignaturePlaceholder(
    doc: PDFKit.PDFDocument,
    data: OfferLetterPDFData,
  ) {
    doc.text("________________________");
    doc.moveDown(0.5);
    doc.font("Helvetica").text(data.approvedByName);
    doc.fontSize(9).text(data.approvedByPosition);
  }

  /* ================= HELPERS ================= */

  private formatDate(date: Date): string {
    const day = date.getDate();
    const month = date.toLocaleString("en-US", { month: "long" });
    const year = date.getFullYear();

    // Get day suffix
    let suffix = "th";
    if (day % 10 === 1 && day !== 11) suffix = "st";
    else if (day % 10 === 2 && day !== 12) suffix = "nd";
    else if (day % 10 === 3 && day !== 13) suffix = "rd";

    return `${day}${suffix} ${month} ${year}`;
  }

  private getSalutation(name: string): string {
    const n = name.toLowerCase();
    if (n.startsWith("mr.") || n.includes(" mr ")) return "Mr.";
    if (n.startsWith("ms.") || n.includes(" ms ")) return "Ms.";
    if (n.startsWith("mrs.") || n.includes(" mrs ")) return "Mrs.";
    if (n.startsWith("dr.") || n.includes(" dr ")) return "Dr.";
    return "Mr.";
  }

  private numberToWords(num: number): string {
    const ones = [
      "",
      "One",
      "Two",
      "Three",
      "Four",
      "Five",
      "Six",
      "Seven",
      "Eight",
      "Nine",
    ];
    const tens = [
      "",
      "",
      "Twenty",
      "Thirty",
      "Forty",
      "Fifty",
      "Sixty",
      "Seventy",
      "Eighty",
      "Ninety",
    ];
    const teens = [
      "Ten",
      "Eleven",
      "Twelve",
      "Thirteen",
      "Fourteen",
      "Fifteen",
      "Sixteen",
      "Seventeen",
      "Eighteen",
      "Nineteen",
    ];

    if (num === 0) return "Zero";

    let words = "";

    // Handle thousands
    if (num >= 1000) {
      const thousands = Math.floor(num / 1000);
      words += this.numberToWords(thousands) + " Thousand ";
      num %= 1000;
    }

    // Handle hundreds
    if (num >= 100) {
      const hundreds = Math.floor(num / 100);
      words += ones[hundreds] + " Hundred ";
      num %= 100;
    }

    // Handle tens and teens
    if (num >= 20) {
      const ten = Math.floor(num / 10);
      words += tens[ten] + " ";
      num %= 10;

      if (num > 0) words += ones[num] + " ";
    } else if (num >= 10) {
      words += teens[num - 10] + " ";
    } else if (num > 0) {
      words += ones[num] + " ";
    }

    return words.trim();
  }
}

export const offerLetterPdfGenerator = new OfferLetterPdfGenerator();
