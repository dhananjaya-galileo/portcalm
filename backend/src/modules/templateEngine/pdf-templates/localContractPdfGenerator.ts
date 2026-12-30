import PDFDocument from "pdfkit";
import { ContractData } from "../dtos/create-contract.dto";
// import { ContractData } from "./dtos/create-contract.dto";

export class LocalContractPdfGenerator {
  /* -------------------------------------------------- */
  /* Utilities */
  /* -------------------------------------------------- */

  private formatDate(dateString: string): string {
    if (!dateString) return "";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  }

  private getSalutation(gender: string): string {
    if (!gender) return "Dear Sir/Madam";
    switch (gender.toLowerCase()) {
      case "male":
        return "Dear Sir";
      case "female":
        return "Dear Madam";
      default:
        return "Dear Sir/Madam";
    }
  }

  private getMonthsInWords(months: number): string {
    if (months === 12) return "12 Months (01 Year)";
    return `${months} Months`;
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

    if (num === 0) return "Zero Rupees Only";

    const lakhs = Math.floor(num / 100000);
    const thousands = Math.floor((num % 100000) / 1000);
    const hundreds = Math.floor((num % 1000) / 100);
    const remainder = num % 100;

    let words = "";
    if (lakhs) words += `${this.numberToWords(lakhs)} Lakh `;
    if (thousands) words += `${this.numberToWords(thousands)} Thousand `;
    if (hundreds) words += `${ones[hundreds]} Hundred `;

    if (remainder) {
      if (remainder < 10) words += ones[remainder];
      else if (remainder < 20) words += teens[remainder - 10];
      else {
        words += tens[Math.floor(remainder / 10)];
        if (remainder % 10) words += ` ${ones[remainder % 10]}`;
      }
    }

    return `${words.trim()} Rupees Only`;
  }

  /* -------------------------------------------------- */
  /* Image Handling */
  /* -------------------------------------------------- */

  private isValidBase64Image(str: string): boolean {
    if (!str) return false;
    try {
      // Check if it's a data URL
      if (str.startsWith("data:image/")) {
        const base64Data = str.split(",")[1];
        if (!base64Data) return false;

        // Check if it's valid base64
        return (
          Buffer.from(base64Data, "base64").toString("base64") === base64Data
        );
      }

      // Check if it's plain base64
      return Buffer.from(str, "base64").toString("base64") === str;
    } catch (_e) {
      return false;
    }
  }

  private async processSignatureImage(
    signatureImage: string
  ): Promise<Buffer | null> {
    if (!signatureImage || !this.isValidBase64Image(signatureImage)) {
      return null;
    }

    try {
      let base64Data: string;

      if (signatureImage.startsWith("data:image/")) {
        // Extract base64 from data URL
        base64Data = signatureImage.split(",")[1];
      } else {
        // Assume it's already base64
        base64Data = signatureImage;
      }

      return Buffer.from(base64Data, "base64");
    } catch (error) {
      console.error("Error processing signature image:", error);
      return null;
    }
  }

  /* -------------------------------------------------- */
  /* Main Generator */
  /* -------------------------------------------------- */

  async generateContractPdf(data: ContractData): Promise<PDFKit.PDFDocument> {
    const doc = new PDFDocument({
      size: "A4",
      margin: 50,
      info: {
        Title: "Fixed Term Contract of Employment",
        Author: "Port City BPO (Private) Limited",
      },
    });

    this.addHeader(doc, data);
    this.addFullContractBody(doc, data);
    await this.addSignatureSection(doc, data);

    // Do not call doc.end() here — the consumer (e.g. pdfDocumentToBuffer) must call it
    // so the stream is only ended once. Double-ending causes "stream.push() after EOF".
    return doc;
  }

  /* -------------------------------------------------- */
  /* Header */
  /* -------------------------------------------------- */

  private addHeader(doc: PDFKit.PDFDocument, data: ContractData): void {
    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .text("CONFIDENTIAL", { underline: true });

    doc.moveDown(1);
    doc.font("Helvetica").fontSize(10).text(this.formatDate(data.joinDate));

    doc.moveDown(1.5);
    doc.fontSize(11).text(data.fullName);
    doc.fontSize(10).text(data.address);

    doc.moveDown(2);
    doc.fontSize(11).text(`${this.getSalutation(data.gender)},`);

    doc.moveDown(2);
    doc
      .font("Helvetica-Bold")
      .fontSize(15)
      .text("FIXED TERM CONTRACT OF EMPLOYMENT", { align: "center" });

    doc.moveDown(2);
  }

  /* -------------------------------------------------- */
  /* Full Contract Body with Complete Bullet Points */
  /* -------------------------------------------------- */

  /* -------------------------------------------------- */
  /* Full Contract Body with Numbered Paragraphs (1-37) */
  /* -------------------------------------------------- */

  private addFullContractBody(
    doc: PDFKit.PDFDocument,
    data: ContractData
  ): void {
    const salaryWords =
      data.salaryInWords || this.numberToWords(data.salaryAmount);

    const formattedSalary = data.salaryAmount.toLocaleString("en-LK", {
      style: "currency",
      currency: "LKR",
    });

    // Format dates
    const joinDate = this.formatDate(data.joinDate);
    const contractEndDate = this.formatDate(data.contractEndDate);
    const contractPeriod = this.getMonthsInWords(data.employmentTermPeriod);

    // First paragraph (not numbered - introductory sentence)
    doc.font("Helvetica").fontSize(11);
    doc.text(
      `We are pleased to offer you employment in Port City BPO (Private) Limited (hereinafter referred to as the "Company") as ${data.designation}, on a fixed term contract of employment, on the following terms and conditions:`,
      {
        align: "justify",
        paragraphGap: 8,
      }
    );

    doc.moveDown(1);

    // All 37 numbered paragraphs as per your text
    const numberedParagraphs = [
      `You are employed for the purpose of providing outsourced services to ${data.mainDivision} (hereinafter referred to as "the Client"), which has entered into an Outsourcing Agreement with the Company. Accordingly, you will be subject to training, supervision of work and guidance by the Client and will be performing duties that assist their business operations.`,

      `You will serve the Company for a period of ${contractPeriod} commencing from ${joinDate} and ending on ${contractEndDate} or until the outsourcing services provided by the Company to the Client ceases, whichever event occurs earlier. No prior notice will be given of the expiry of your fixed term contract.`,

      `You will be stationed at ${data.workLocation} for the purpose of your work.`,

      `During the term of your employment, you shall not be eligible to apply for a transfer to any other department or position within the Company without obtaining the prior written approval of Supervisor/Manager/HR Department.`,

      `You will be subject to such orders and directions as may from time to time be given by the Company or by the Client as applicable and you shall comply with all lawful and legal directions and instructions and advice given by the Company or the Client. However, you shall not whether on the instructions or directions of any person or on your own accord directly or indirectly engage in any 'betting' or 'gaming' within the meaning of the Betting and Gaming Levy Act No. 40 of 1988 (as amended), Casino business within the meaning of the Casino Business (Regulation) Act No. 17 of 2010 (as amended), or any act of 'Entertainment' within the meaning of the Entertainment Tax Ordinance or provide any service amounting to such business or activity, whilst being engaged in the BPO service of the Company.`,

      `You shall:\n\na) Devote the whole of your working hours to your duties and functions as assigned to you by the Company or the Client.\n\nb) Diligently and faithfully serve the Company and the Client, and endeavour to promote and advance the interests of the Company, its property and its business.\n\nc) Conduct yourself with propriety and decorum in order to maintain the good name of the Company and also to foster the business interests of the Company.`,

      `You shall not engage yourself either directly or indirectly in any other business, occupation or other pursuit for personal gain without the prior written approval of the Company.`,

      `You should not have any independent dealings with the Client or make use of your position in the Company for any personal gain.`,

      `Other than under exceptional circumstances, you should be available for work at all times.`,

      `Your appointment shall be subject to a period of probation of ${data.probationPeriod} months from the date of assuming duties. During the period of probation, either party may terminate this fixed term contract of employment, without any notice and/or without assigning any reasons and/or without payment in lieu of such notice.`,

      `Your confirmation for the balance period of the fixed term contract shall be communicated to you in writing. Until such communication is received, you shall remain under probation.`,

      `You will be paid a gross consolidated salary of ${formattedSalary} (${salaryWords}) per month, inclusive of all statutory payments.`,

      `Please note that all matters concerning salary and allowances are confidential and should not be discussed with any other employee of this company.`,

      `Your salary and/or other benefits offered by the Company may be reduced at the sole discretion of the management of the Company according to the prevalent law at any future time, in case of unforeseen crisis situations such as a pandemic and/or a terrorist attack (but not limited to these reasons) which could adversely affect the business activities of the Company.`,

      `You will join and throughout your employment with the Company, be a member of the Employees' Provident Fund (EPF) constituted under the Employees' Provident Fund Act No: 15 of 1958 (as amended).`,

      `You are required to contribute a minimum of eight percent (08%) of your salary to the said EPF, which shall be deducted at source and transmitted directly to the Fund on your behalf, by the Company.`,

      `The Company will contribute twelve percent (12%) of your salary to the same Provident Fund.`,

      `You will join and throughout your employment with the Company, be a member of the Employees' Trust Fund (ETF) constituted under the Employees' Trust Fund Act No: 46 of 1980 (as amended). The Company will contribute three percent (3%) of your salary to the Employees' Trust Fund.`,

      `Your normal hours of work will be as follows:\n\nMonday to Sunday (As per the roster)\n\n${data.workingHours}\n\n${data.shifts}`,

      `Roster schedule will be arranged in accordance with the demands of the business and on a similar basis as has been the practice immediately preceding the commencement of this agreement. Shift rosters shall be arranged Monday through to Sunday inclusive.`,

      `Such working hours may be reviewed by the Management of the Company from time to time, depending on the business requirements subject to the governing laws of Sri Lanka.`,

      `As an Executive of the Company, it will be necessary for you to work extended hours and you should not accept employment unless you are prepared to work whenever work is necessary. Your salary has been decided taking into account such factors and on the understanding that you would give your fullest assistance at all times to ensure smooth operations of the business/operational activities as required by the Management of the company.`,

      `Your Annual Leave and Casual Leave entitlements shall be as follows:\n\nYou shall be entitled to Public Holidays, Poya Days and such other holidays prescribed under the Shop and Office Employees' Act or any other law of Sri Lanka as applicable to your employment. However, you will be called upon to work on holidays mentioned above based on the company policy/procedure subjected to the terms of the Shop and Office Employees' Act or any other law of Sri Lanka, applicable for your employment.`,

      `You may be requested by the management to work from your residence, or any other remote work location as agreed with the management from time to time, depending on the business requirements. The management will inform you of such requirement to work remotely, in writing.`,

      `You will be subject to the rules, policies, practices and procedures of the Company and it is your duty and responsibility to acquaint yourself with such rules and any periodical amendments thereto.`,

      `It is necessary that you should adhere to rules, policies, practices and procedures which may be formulated by the Management from time to time depending on business requirements and subject to governing laws of Sri Lanka. Such rules, policies, practices, and procedures shall be part and parcel of your Fixed Term Contract.`,

      `After the confirmation of your employment, during the period of your Fixed Term Contract either party may terminate this contract before the due date by giving one month's notice in writing. On termination of this contract for any reason whatsoever, you should not divulge to any third party any confidential information or trade secrets of the Company or information regarding the business, customers or other matters of a confidential nature.`,

      `The Management of the company reserves the right to terminate your services without notice on grounds of misconduct if such action is warranted. Your services are also liable to be terminated without notice if found guilty by a court of law or declared a wrongdoer by any other Commission or statutory authority empowered to impose sanctions on a wrongdoer. The Company may also suspend your services without payment during the course of a disciplinary inquiry.`,

      `Your services may be suspended by the management of the company with or without pay pending any Disciplinary Inquiry or by way of a punishment in the event of an alleged act of Misconduct. During such periods of suspension, you will not be entitled to any other benefits as provided in terms hereof.`,

      `You will be bound by the Code of Ethics & Professional Conduct of the Company.`,

      `You will be duty-bound to follow any security or disciplinary protocols of the Client when performing duties as an Outsourced employee.`,

      `It is your responsibility to work within the scope of your employment and refrain from performing any act which is contrary to law.`,

      `You shall not engage in any illegal activity including, but not limited to, identity theft, misrepresentation, phishing or any activities intended to deceive, defraud or harm the Company or third parties.`,

      `In the event you are found to be involved in any illegal activity the Company shall not be held responsible for the same. You shall indemnify and hold harmless the Company for any damage, cost or liability resulting from such illegal activity.`,

      `The Company may, at its discretion for reasons of exigencies of business or otherwise, transfer or assign you to any other Client as required, to perform a similar service for any duration within your Fixed Term Contract.`,

      `You shall not, either directly or indirectly engage, assist or be concerned in any other employment or in any other commercial or business pursuit or activity either in your own name or as principal or as agent or otherwise, which is directly or indirectly in competition with any business carried out by the Company or its subsidiary or associate companies or is directly or indirectly in competition with any business carried out by the Client.`,

      `You shall not place yourself in a conflict-of-interest situation and/or conduct yourself in a manner that is prejudicial to the interests and welfare of the Company or the Client. Such conduct will make you liable for summary dismissal from employment. The Company shall have the sole and exclusive discretion to specify and determine the facts and/or situations that would constitute a conflict-of-interest situation.`,

      `You shall not receive or accept from any person whoever, directly or indirectly, except with the written authority of the Company, any profit or commissions or any other gain out of or arising from any business activity or contract in relation to the Company or its subsidiary or associate companies or in relation to any work relating to your employment.`,

      `You shall not receive any payment or reward, whether in money or in kind from the Client or any other third party, for the performance of any work or function by you in relation to, our Company and/or the Client or any third party.`,

      `During your employment or after its termination you shall observe and maintain secrecy in respect of all transactions, employment information including service conditions, business practices, process and technical information, IT Solutions of the Company and the Client and all confidential information and trade secrets of the Company and the Client and shall not divulge to any persons or institutions any particulars or information mentioned above which may be acquired by you during or incidental to your employment in the Company and in the performance of your services for the Client and you shall be so bound for a period of three (03) years from the date you cease to be an employee of our Company.`,

      `Upon the cessation of your employment with the Company you shall not either directly or indirectly approach any of the employees of the Company with offers of employment elsewhere nor will you assist any third party to do so.`,

      `If you have voluntarily terminated your employment with the Company for any reason, you shall not apply for any job vacancy of the Company within a period of one year from the effective date of termination of your employment, without obtaining prior written approval from the Supervisor/Manager/HR Department. Any employment agreement entered into without obtaining such prior written approval shall be deemed null and void, and the Company reserves the right to terminate the employment agreement immediately.`,

      `You shall sign a non-disclosure agreement simultaneously with your acceptance of this contract of employment.`,

      `You will make yourself available if required for any litigation or arbitration between the Company and the Client or for the Company or the Client on one part and customers, third parties on the other part, whether such litigation or arbitration takes place in Sri Lanka or Overseas if the Company requires your co-operation.`,

      `You are required to promptly notify the Company of any change of your address or of your civil status or of any other matters regarding yourself, which may have a bearing on your employment in this Company.`,

      `Amongst other matters, this offer of employment is based on the information submitted by you in your application for employment. If it transpires that the information you have provided therein is incorrect or false, whether willful or otherwise, your Fixed Term Contract will be considered null and void with immediate effect.`,

      `The foregoing terms and conditions or any one of them may at any time be amended, altered, added to, or revoked by the Company. Amendments, alterations, additions, and revocations shall take effect from the date specified therein.`,

      `The Company reserves the right to withdraw the appointment and/or to change any of the terms and conditions if the acceptance is not received forthwith.`,

      `You will be required to subject yourself for a medical examination by a medical officer nominated by the Company and you are required to complete the necessary laboratory tests within one (01) month of accepting your appointment. In the event of your being pronounced medically unfit, your employment is liable to be terminated without notice.`,
    ];

    const leftMargin = 50;
    const textWidth = 495;
    const numberWidth = 25; // Space for the number

    // Add numbered paragraphs
    numberedParagraphs.forEach((paragraph, index) => {
      const paragraphNumber = index + 1;

      // First, add the paragraph number at current position
      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .text(`${paragraphNumber}.`, leftMargin, doc.y, {
          width: numberWidth,
        });

      // Then add the paragraph text
      doc.font("Helvetica").fontSize(11);

      // Position the text after the number
      const textX = leftMargin + numberWidth + 5;

      // Save current Y position for the text
      const currentY = doc.y;

      // Use moveTo to position at the same Y coordinate for both number and text
      doc.text(paragraph, textX, currentY, {
        align: "justify",
        width: textWidth - numberWidth - 5,
      });
    });
  }

  /* -------------------------------------------------- */
  /* Signature Page */
  /* -------------------------------------------------- */

  private async addSignatureSection(
    doc: PDFKit.PDFDocument,
    data: ContractData
  ): Promise<void> {
    const bottomPadding = 160;
    const leftMargin = 50;
    const labelWidth = 110;
    const valueGap = 10;
    const lineHeight = 10;

    // Ensure space
    if (doc.page.height - doc.y < bottomPadding) {
      doc.addPage();
      doc.y = 50;
    } else {
      doc.moveDown(1);
    }

    // Add final acceptance paragraph (not numbered)
    doc.moveDown(0.5);
    doc.text(
      `If you are agreeable to the above terms and conditions of employment, kindly signify your acceptance by duly signing on each page all copies of this Fixed Term Contract and returning to HR Division Port City BPO (Pvt) Ltd, 315, Vauxhall Street, Colombo 2, the duplicate of this Contract.`,
      {
        align: "justify",
        paragraphGap: 8,
      }
    );

    doc.moveDown(0.5);

    /* ---------------- Closing Paragraph ---------------- */
    doc
      .font("Helvetica")
      .fontSize(11)
      .text(
        "We would also appreciate your filling in the enclosed forms and returning them to us, together with copies of your Birth Certificate, NIC Copy duly signed by you, educational/professional qualifications, and service letter from your immediate previous employer for our records.",
        { align: "justify" }
      );

    doc.moveDown(1.2);

    /* ---------------- Company Sign-off ---------------- */
    doc.text("Yours faithfully,", leftMargin);

    doc.moveDown(1.2);

    doc
      .font("Helvetica-Bold")
      .fontSize(13)
      .text("PORT CITY BPO (PRIVATE) LIMITED", leftMargin);

    doc.moveDown(0.6);

    doc.font("Helvetica").fontSize(11).text("E-Signature – GM ", leftMargin);
    doc.text("General Manager ", leftMargin);

    doc.moveDown(1.8);

    /* ---------------- Acceptance Paragraph ---------------- */
    const terminationDate = data.signatureDate
      ? this.formatDate(data.signatureDate)
      : "____________________";

    doc
      .fontSize(11)
      .text(
        `I acknowledge the receipt of the original of this Fixed Term Contract of Employment and confirm acceptance of the terms and conditions outlined therein after reading and understanding the same and specifically agree to the automatic termination of the Fixed Term Employment Contract on ${terminationDate}.`,
        { align: "justify" }
      );

    doc.moveDown(1.6);

    /* ---------------- Signature Block ---------------- */
    const startY = doc.y;

    const drawField = (label: string, value: string, y: number) => {
      doc
        .font("Helvetica")
        .fontSize(11)
        .text(label, leftMargin, y, { width: labelWidth });

      doc.text(
        value || "______________________________",
        leftMargin + labelWidth + valueGap,
        y
      );
    };

    // Name
    drawField("Name:", data.fullName, startY);
    doc.moveDown(1.6);
    // NIC
    drawField("NIC Number:", data.nicNumber || "", startY + lineHeight);
    doc.moveDown(1.6);
    // Date (Month + Year)
    const dateValue = data.signatureDate
      ? new Date(data.signatureDate).toLocaleDateString("en-GB", {
          month: "long",
          year: "numeric",
        })
      : "";
    doc.moveDown(1.6);
    drawField("Date:", dateValue, startY + lineHeight * 2);
    doc.moveDown(1.6);

    /* ---------------- Signature Line ---------------- */
    const signatureY = startY + lineHeight * 3;

    doc.text("Signature:", leftMargin, signatureY, {
      width: labelWidth,
    });

    const signatureX = leftMargin + labelWidth + valueGap;

    if (data.signatureImage) {
      const signatureBuffer = await this.processSignatureImage(
        data.signatureImage
      );

      if (signatureBuffer) {
        try {
          doc.image(signatureBuffer, signatureX, signatureY - 10, {
            width: 130,
            height: 45,
          });
        } catch {
          doc.text("______________________________", signatureX, signatureY);
        }
      } else {
        doc.text("______________________________", signatureX, signatureY);
      }
    } else {
      doc.text("______________________________", signatureX, signatureY);
    }

    doc.y = signatureY + 30;
  }
}
