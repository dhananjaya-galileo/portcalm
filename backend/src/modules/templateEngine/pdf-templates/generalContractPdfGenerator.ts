// src/templates/generalContractPdfGenerator.ts
import PDFDocument from "pdfkit";

import fs from "fs";
import { GeneralContractPDFData } from "../dtos/general-contract.dto";
// import { GeneralContractPDFData } from "../modules/visa-reports/dtos/general-contract.dto";

export class GeneralContractPdfGenerator {
  /**
   * Generate PDF buffer from general contract data
   */
  async generatePDFBuffer(
    data: GeneralContractPDFData,
    logoPath?: string,
  ): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: "A4",
          margin: 50,
          bufferPages: true,
        });

        const buffers: Buffer[] = [];
        doc.on("data", buffers.push.bind(buffers));
        doc.on("end", () => {
          const pdfData = Buffer.concat(buffers);
          resolve(pdfData);
        });

        // Page 1: Confidential Header and Basic Details
        this.addHeader(doc, data, logoPath);
        this.addEmployeeDetails(doc, data);
        this.addContractClauses1(doc, data);

        // Page 2: Continued Clauses
        this.addContractClauses2(doc, data);

        // Page 3: Salary and Benefits
        this.addSalaryBenefits(doc, data);

        // Page 4: Working Hours and Leave
        this.addWorkingHoursLeave(doc, data);

        // Page 5: Termination and Code of Conduct
        this.addTerminationConduct(doc, data);

        // Page 6: Confidentiality and Restrictions
        this.addConfidentialityRestrictions(doc, data);

        // Page 7: Additional Terms and Acceptance
        this.addAdditionalTermsAcceptance(doc, data);

        // Page 8: Job Description (if included)
        if (data.includeJobDescription && data.jobDescription) {
          this.addJobDescription(doc, data);
        }

        // Footer on all pages
        const pageCount = doc.bufferedPageRange().count;
        for (let i = 0; i < pageCount; i++) {
          doc.switchToPage(i);
          this.addFooter(doc, i + 1, pageCount, data);
        }

        doc.end();
      } catch (error) {
        console.error("Error generating general contract PDF:", error);
        reject(error);
      }
    });
  }

  /**
   * Add header with confidential notice and logo
   */
  private addHeader(
    doc: PDFKit.PDFDocument,
    data: GeneralContractPDFData,
    logoPath?: string,
  ) {
    // Confidential Notice
    if (data.confidential) {
      doc
        .fontSize(12)
        .font("Helvetica-Bold")
        .fillColor("#ff0000")
        .text("CONFIDENTIAL", 50, 50, { align: "center" })
        .fillColor("#000000");
    }

    // Logo
    if (logoPath && fs.existsSync(logoPath)) {
      doc.image(logoPath, 50, data.confidential ? 70 : 50, { width: 50 });
    }

    // Date of Issue
    doc
      .fontSize(12)
      .font("Helvetica")
      .text("Date of Issue", 400, data.confidential ? 70 : 50, {
        align: "right",
      })
      .text(data.dateOfIssue, 400, 85, { align: "right" });

    doc.moveDown(4);
  }

  /**
   * Add employee details section
   */
  private addEmployeeDetails(
    doc: PDFKit.PDFDocument,
    data: GeneralContractPDFData,
  ) {
    const employee = data.employee;
    const startY = 150;

    // Employee Name and Address
    doc
      .fontSize(12)
      .text(employee.name.toUpperCase(), 50, startY)
      .text(employee.residentialAddressLine1, 50, startY + 15);

    if (employee.residentialAddressLine2) {
      doc.text(employee.residentialAddressLine2, 50, startY + 30);
    }

    doc.moveDown(2);

    // Salutation
    const prefix = employee.prefix || "Mr./Ms.";
    doc.text(`Dear ${prefix},`, 50, doc.y);

    doc.moveDown();

    // Contract Title
    doc
      .fontSize(14)
      .font("Helvetica-Bold")
      .text("FIXED TERM CONTRACT OF EMPLOYMENT", 50, doc.y, { align: "center" })
      .font("Helvetica")
      .fontSize(12);

    doc.moveDown();

    // Opening paragraph
    const openingText = `We are pleased to offer you employment in ${data.companyName} (hereinafter referred to as the "Company") as ${employee.position} a fixed term contract of employment, on the following terms and conditions:`;
    doc.text(openingText, 50, doc.y, {
      width: 500,
      align: "justify",
    });

    doc.moveDown();
  }

  /**
   * Add contract clauses (Page 1)
   */
  private addContractClauses1(
    doc: PDFKit.PDFDocument,
    data: GeneralContractPDFData,
  ) {
    const terms = data.terms;
    const employee = data.employee;

    // Clause 1
    doc
      .fontSize(12)
      .text(
        `1. You are employed for the purpose of providing outsourced services to ${terms.mainDivision} (hereinafter referred to as "the Client"), which has entered into an Outsourcing Agreement with the Company. Accordingly, you will be subject to training, supervision of work and guidance by the Client and will be performing duties that assist their business operations.`,
        50,
        doc.y,
        {
          width: 500,
          align: "justify",
        },
      );

    doc.moveDown();

    // Clause 2
    const duration = this.calculateContractDuration(
      employee.dateOfCommencement,
      employee.dateOfExpiry,
    );
    doc.text(
      `2. You will serve the Company for a period of ${duration} year(s) commencing from ${this.formatDate(employee.dateOfCommencement)} and ending on ${this.formatDate(employee.dateOfExpiry)} or until the outsourcing services provided by the Company to the Client ceases, whichever event occurs earlier. No prior notice will be given of the expiry of your fixed term contract.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    doc.moveDown();

    // Clause 3
    const workstation =
      terms.workStation ||
      "Aitken Spence Tower 02, 02nd Floor, No. 315, Vauxhall Street, Colombo 02.";
    doc.text(
      `3. You will be stationed at ${workstation}, for the purpose of your work.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    doc.moveDown();

    // Clause 4
    const supervisor =
      terms.supervisorName || "[Supervisor/Manager/HR Department]";
    doc.text(
      `4. During the term of your employment, you shall not be eligible to apply for a transfer to any other department or position within the Company without obtaining the prior written approval of ${supervisor}. Any request made for departmental transfer must be submitted in writing and will be reviewed at the discretion of the Company.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    doc.moveDown();

    // Clause 5
    doc.text(
      `5. You will be subject to such orders and directions as may from time to time be given by the Company or by the Client as applicable and you shall comply with all lawful and legal directions and instructions and advice given by the Company or the Client. However, you shall not whether on the instructions or directions of any person or on your own accord directly or indirectly engage in any 'betting' or 'gaming' within the meaning of Betting and Gaming Levy Act No. 40 of 1988 (as amended), Casino business within the meaning of Casino Business (Regulation) Act No. 17 of 2010 (as amended), or any act of 'Entertainment' within the meaning of Entertainment Tax Ordinance or provide any service amounting to such business or activity, whilst being engaged in the BPO service of the Company.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // End of Page 1
  }

  /**
   * Add contract clauses (Page 2)
   */
  private addContractClauses2(
    doc: PDFKit.PDFDocument,
    data: GeneralContractPDFData,
  ) {
    doc.addPage();

    // Clause 6
    doc
      .fontSize(12)
      .font("Helvetica-Bold")
      .text("6. You shall:", 50, 50)
      .font("Helvetica");

    const clause6Items = [
      "Devote the whole of your working hours to your duties and functions as assigned to you by the Company or the Client.",
      "Diligently and faithfully serve the Company and the Client, and endeavor to promote and advance the interests of the Company, its property and its business.",
      "Conduct yourself with propriety and decorum in order to maintain the good name of the Company and also to foster the business interests of the Company.",
      "You shall not engage yourself either directly or indirectly in any other business, occupation or other pursuit for personal gain without the prior written approval of the Company.",
      "You should not have any independent dealings with the Client or make use of your position in the Company for any personal gain.",
      "Other than under exceptional circumstances, you should be available for work at all times.",
    ];

    clause6Items.forEach((item, index) => {
      doc.text(`   ${String.fromCharCode(97 + index)}. ${item}`, 65, doc.y, {
        width: 485,
        align: "justify",
      });
      doc.moveDown(0.5);
    });

    // Clause 7
    doc.moveDown();
    const probationPeriod = data.employee.probationPeriod || 6;
    doc.text(
      `7. Your appointment shall be subject to a period of probation of ${probationPeriod} month(s) from the date of assuming duties. During the period of probation, either party may terminate this fixed term contract of employment, without any notice and/or without assigning any reasons and/or without payment in lieu of such notice.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    doc.moveDown();
    doc.text(
      `        Your confirmation for the balance period of the fixed term contract shall be communicated to you in writing. Until such communication is received, you shall remain under probation.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );
  }

  /**
   * Add salary and benefits section (Page 3)
   */
  private addSalaryBenefits(
    doc: PDFKit.PDFDocument,
    data: GeneralContractPDFData,
  ) {
    doc.addPage();

    const employee = data.employee;

    // Clause 8
    doc
      .fontSize(12)
      .text(
        `8. You will be paid a basic salary of USD ${employee.salary.toFixed(2)} (${employee.salaryInWords} US Dollars) per month, inclusive of all statutory payments.`,
        50,
        50,
        {
          width: 500,
          align: "justify",
        },
      );

    doc.moveDown();
    doc.text(
      `   Please note that all matters concerning salary and allowances are confidential and should not be discussed with any other employee of this company.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    doc.moveDown();
    doc.text(
      `   Your salary and/or other benefits offered by the Company may be reduced at the sole discretion of the management of the Company according to the prevalent law at any future time, in case of unforeseen crisis situations such as a pandemic / or a terrorist attack (but not limited to these reasons) which could adversely affect the business activities of the Company.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 9
    doc.moveDown();
    doc
      .font("Helvetica-Bold")
      .text("9.", 50, doc.y)
      .font("Helvetica")
      .text(
        ` You will join and throughout your employment with the Company, be a member of the Employees' Provident Fund (EPF) constituted under the Employees' Provident Fund Act No: 15 of 1958 (as amended).`,
        50,
        doc.y,
        {
          width: 500,
          align: "justify",
        },
      );

    doc.moveDown();
    doc.text(
      `   You are required to contribute a minimum of eight percent (08%) of your salary to the said EPF, which shall be deducted at source and transmitted directly to the Fund on your behalf, by the Company.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    doc.moveDown();
    doc.text(
      `   The Company will contribute twelve percent (12%) of your salary to the same Provident Fund.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 10
    doc.moveDown();
    doc
      .font("Helvetica-Bold")
      .text("10.", 50, doc.y)
      .font("Helvetica")
      .text(
        ` You will join and throughout your employment with the Company, be a member of the Employees' Trust Fund (ETF) constituted under the Employees' Trust Fund Act No: 46 of 1980 (as amended). The Company will contribute three percent (3%) of your salary to the Employees' Trust Fund.`,
        50,
        doc.y,
        {
          width: 500,
          align: "justify",
        },
      );
  }

  /**
   * Add working hours and leave section (Page 4)
   */
  private addWorkingHoursLeave(
    doc: PDFKit.PDFDocument,
    data: GeneralContractPDFData,
  ) {
    doc.addPage();

    const terms = data.terms;

    // Clause 11
    doc
      .fontSize(12)
      .font("Helvetica-Bold")
      .text("11.", 50, 50)
      .font("Helvetica")
      .text(` Your normal hours of work will be as follows:`, 50, doc.y, {
        width: 500,
        align: "justify",
      });

    const workingHours = terms.workingHours || {
      shift1: "07.00am – 03.00pm (As per roster)",
      shift2: "03.00pm – 11.00pm (As per roster)",
      shift3: "11.00pm – 07.00am (As per roster)",
    };

    doc.moveDown();
    doc
      .text(`   Monday to Sunday`, 65, doc.y)
      .text(`   ${workingHours.shift1}`, 65, doc.y + 15)
      .text(`   ${workingHours.shift2}`, 65, doc.y + 30)
      .text(`   ${workingHours.shift3}`, 65, doc.y + 45);

    doc.y += 60;
    doc.text(
      `   Such working hours may be reviewed by the Management of the Company from time to time, depending on the business requirements subject to the governing laws of Sri Lanka.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 12
    doc.moveDown();
    doc.text(
      `12. As an Executive of the Company, it will be necessary for you to work extended hours and you should not accept employment unless you are prepared to work whenever work is necessary. Your salary has been decided taking into account such factors and on the understanding that you would give your fullest assistance at all times to ensure smooth operations of the business / operational activities as required by the Management of the company.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 13
    doc.moveDown();
    const annualLeave = terms.annualLeave || "As per Company Policy";
    const casualLeave = terms.casualLeave || "As per Company Policy";
    doc.text(
      `13. Your Annual Leave and Casual Leave entitlements shall be as follows:`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    doc.moveDown();
    doc
      .text(`   Annual Leave: ${annualLeave}`, 65, doc.y)
      .text(`   Casual Leave: ${casualLeave}`, 65, doc.y + 15);

    doc.y += 30;
    doc.text(
      `   You shall be entitled to Public Holidays, Poya Days and such other holidays prescribed under the Shop and Office Employees' Act or any other law of Sri Lanka as applicable to your employment. However, you will be called upon to work on holidays mentioned above based on the company policy/procedure subjected to the terms of the Shop and Office Employees' Act or any other law of Sri Lanka, applicable for your employment.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 14
    doc.moveDown();
    doc.text(
      `14. You may be requested by the management to work from your residence, or any other remote work location as agreed with the management from time to time, depending on the business requirements. The management will inform you of such requirement to work remotely, in writing.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );
  }

  /**
   * Add termination and code of conduct section (Page 5)
   */
  private addTerminationConduct(
    doc: PDFKit.PDFDocument,
    data: GeneralContractPDFData,
  ) {
    doc.addPage();

    // Clause 15
    doc
      .fontSize(12)
      .text(
        `15. You will be subject to the rules, policies, practices and procedures of the Company and it is your duty and responsibility to acquaint yourself with such rules and any periodical amendments thereto.`,
        50,
        50,
        {
          width: 500,
          align: "justify",
        },
      );

    doc.moveDown();
    doc.text(
      `   It is necessary that you should adhere to rules, policies, practices and procedures which may be formulated by the Management from time to time depending on business requirements and subject to governing laws of Sri Lanka. Such rules, policies, practices, and procedures shall be part and parcel of your Fixed Term Contract.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 16
    doc.moveDown();
    const noticePeriod = data.terms.noticePeriod || "one month";
    doc.text(
      `16. After the confirmation of your employment, during the period of your Fixed Term Contract either party may terminate this contract before the due date by giving ${noticePeriod}'s notice in writing. On termination of this contract for any reason whatsoever, you should not divulge to any third party any confidential information or trade secrets of the Company or information regarding the business, customers or other matters of a confidential nature.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    doc.moveDown();
    doc.text(
      `   The Management of the company reserves the right to terminate your services without notice on grounds of misconduct, if such action is warranted. Your services are also liable to be terminated without notice if found guilty by a court of law or declared a wrongdoer by any other Commission or statutory authority empowered to impose sanctions on a wrongdoer. The Company may also suspend your services without payment during the course of a disciplinary inquiry.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 17
    doc.moveDown();
    doc.text(
      `17. Your services may be suspended by the management of the company with or without pay pending any Disciplinary Inquiry or by way of a punishment in the event of an alleged act of Misconduct. During such periods of suspension, you will not be entitled to any other benefits as provided in terms hereof.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 18
    doc.moveDown();
    doc.text(
      `18. You will be bound by the Code of Ethics & Professional Conduct of the Company.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 19
    doc.moveDown();
    doc.text(
      `19. You will be duty-bound to follow any security or disciplinary protocols of the Client when performing duties as an Outsourced employee.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 20
    doc.moveDown();
    doc.text(
      `20. It is your responsibility to work within the scope of your employment and refrain from performing any act which is contrary to law. You shall not engage in any illegal activity including but not limited to, identity theft, misrepresentation, phishing or any activities intended to deceive, defraud or harm the Company or third parties.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    doc.moveDown();
    doc.text(
      `   In the event you are found to be involved in any illegal activity the Company shall not be held responsible for the same. You shall indemnify and hold harmless the Company for any damage, cost or liability resulting from such illegal activity.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );
  }

  /**
   * Add confidentiality and restrictions section (Page 6)
   */
  private addConfidentialityRestrictions(
    doc: PDFKit.PDFDocument,
    _data: GeneralContractPDFData,
  ) {
    doc.addPage();

    // Clause 21
    doc
      .fontSize(12)
      .text(
        `21. The Company may, at its discretion for reasons of exigencies of business or otherwise, transfer or assign you to any other Client as required, to perform a similar service for any duration within your Fixed Term Contract.`,
        50,
        50,
        {
          width: 500,
          align: "justify",
        },
      );

    // Clause 22
    doc.moveDown();
    doc.text(
      `22. You shall not, either directly or indirectly engage, assist or be concerned in any other employment or in any other commercial or business pursuit or activity either in your own name or as principal or as agent or otherwise, which is directly or indirectly in competition with any business carried out by the Company or its subsidiary or associate companies or is directly or indirectly in competition with any business carried out by the Client.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 23
    doc.moveDown();
    doc.text(
      `23. You shall not place yourself in a conflict-of-interest situation and/or conduct yourself in a manner that is prejudicial to the interests and welfare of the Company or the Client. Such conduct will make you liable for summary dismissal from employment. The Company shall have the sole and exclusive discretion to specify and determine the facts and/or situations that would constitute a conflict-of-interest situation.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 24
    doc.moveDown();
    doc.text(
      `24. You shall not receive or accept from any person whoever, directly or indirectly, except with the written authority of the Company, any profit or commissions or any other gain out of or arising from any business activity or contract in relation to the Company or its subsidiary or associate companies or in relation to any work relating to your employment.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 25
    doc.moveDown();
    doc.text(
      `25. You shall not receive any payment or reward, whether in money or in kind from the Client or any other third party, for the performance of any work or function by you in relation to, our Company and/or the Client or any third party.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 26
    doc.moveDown();
    doc.text(
      `26. During your employment or after its termination you shall observe and maintain secrecy in respect of all transactions, employment information including service conditions, business practices, process and technical information, IT Solutions of the Company and the Client and all confidential information and trade secrets of the Company and the Client and shall not divulge to any persons or institutions any particulars or information mentioned above which may be acquired by you during or incidental to your employment in the Company and in the performance of your services for the Client and you shall be so bound for a period of three (03) years from the date you cease to be an employee of our Company.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 27
    doc.moveDown();
    doc.text(
      `27. Upon the cessation of your employment with the Company you shall not either directly or indirectly approach any of the employees of the Company with offers of employment elsewhere nor will you assist any third party to do so.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );
  }

  /**
   * Add additional terms and acceptance section (Page 7)
   */
  private addAdditionalTermsAcceptance(
    doc: PDFKit.PDFDocument,
    data: GeneralContractPDFData,
  ) {
    doc.addPage();

    const terms = data.terms;
    

    // Clause 28
    doc
      .fontSize(12)
      .text(
        `28. If you have voluntarily terminated your employment with the Company for any reason, you shall not apply for any job vacancy of the Company within a period of one year from the effective date of termination of your employment, without obtaining prior written approval from the ${terms.supervisorName || "[Supervisor/Manager/HR Department]"}.`,
        50,
        50,
        {
          width: 500,
          align: "justify",
        },
      );

    doc.moveDown();
    doc.text(
      `   Any employment agreement entered into without obtaining such prior written approval shall be deemed null and void, and the Company reserves the right to terminate the employment agreement immediately.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 29
    doc.moveDown();
    doc.text(
      `29. You shall sign a non-disclosure agreement simultaneously with your acceptance of this contract of employment.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 30
    doc.moveDown();
    doc.text(
      `30. You will make yourself available if required for any litigation or arbitration between the Company and the Client or for the Company or the Client on one part and customers, third parties on the other part, whether such litigation or arbitration takes place in Sri Lanka or Overseas if the Company requires your co-operation.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 31
    doc.moveDown();
    doc.text(
      `31. You are required to promptly notify the Company of any change of your address or of your civil status or of any other matters regarding yourself, which may have a bearing on your employment in this Company.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 32
    doc.moveDown();
    doc.text(
      `32. Amongst other matters, this offer of employment is based on the information submitted by you in your application for employment. If it transpires that the information you have provided therein is incorrect or false, whether willful or otherwise, your Fixed Term Contract will be considered null and void with immediate effect.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 33
    doc.moveDown();
    doc.text(
      `33. The foregoing terms and conditions or any one of them may at any time be amended, altered, added to, or revoked by the Company. Amendments, alterations, additions, and revocations shall take effect from the date specified therein.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 34
    doc.moveDown();
    doc.text(
      `34. The Company reserves the right to withdraw the appointment and/or to change any of the terms and conditions if the acceptance is not received forthwith.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Clause 35
    doc.moveDown();
    doc.text(
      `35. You will be required to subject yourself for a medical examination by a medical officer nominated by the Company and you are required to complete the necessary laboratory tests within one (01) month of accepting your appointment. In the event of your being pronounced medically unfit your employment is liable to be terminated without notice.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    // Acceptance Section
    doc.moveDown(2);
    const hrContact = terms.hrContactName || "HR Department";
    const hrDesignation = terms.hrContactDesignation || "";
    doc.text(
      `If you are agreeable to the above terms and conditions of employment, kindly signify your acceptance by duly signing on each page all copies of this Fixed Term Contract and returning to ${hrContact}${hrDesignation ? ", " + hrDesignation : ""} ${data.companyName}, ${data.companyAddress}, the duplicate of this Contract.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    doc.moveDown();
    doc.text(
      `We would also appreciate your filling in the enclosed forms and returning them to us, together with copies of your Birth Certificate, National Identity Card duly signed by you, educational/professional qualifications and service letter from your immediate previous employer for our records.`,
      50,
      doc.y,
      {
        width: 500,
        align: "justify",
      },
    );

    doc.moveDown(3);

    // Closing
    doc.text("Yours faithfully,", 50, doc.y);

    doc.moveDown(2);

    // Company Name
    doc
      .fontSize(14)
      .font("Helvetica-Bold")
      .text(data.companyName.toUpperCase(), 50, doc.y);

    doc.moveDown(2);

    // Authorized Signatory
    const authorizedPerson = terms.authorizedPersonName || "Yudesh Gunaratne";
    const authorizedDesignation =
      terms.authorizedPersonDesignation || "Senior Manager - Human Resources";

    doc.fontSize(12).font("Helvetica").text(authorizedPerson, 50, doc.y);

    if (authorizedDesignation) {
      doc.fontSize(11).text(authorizedDesignation, 50, doc.y + 5);
    }
  }

  /**
   * Add job description section (Page 8)
   */
  private addJobDescription(
    doc: PDFKit.PDFDocument,
    data: GeneralContractPDFData,
  ) {
    if (!data.jobDescription) return;

    doc.addPage();
    const jd = data.jobDescription;

    // Job Description Header
    doc
      .fontSize(14)
      .font("Helvetica-Bold")
      .text("JOB DESCRIPTION", 50, 50, { align: "center" })
      .font("Helvetica")
      .fontSize(12);

    doc.moveDown();

    // Department and Level
    doc
      .font("Helvetica-Bold")
      .text(`Department:`, 50, doc.y)
      .font("Helvetica")
      .text(` ${jd.department}`, 120, doc.y);

    doc.moveDown(0.5);
    doc
      .font("Helvetica-Bold")
      .text(`Level:`, 50, doc.y)
      .font("Helvetica")
      .text(` ${jd.level}`, 120, doc.y);

    doc.moveDown(0.5);
    doc
      .font("Helvetica-Bold")
      .text(`Designation:`, 50, doc.y)
      .font("Helvetica")
      .text(` ${jd.designation}`, 120, doc.y);

    doc.moveDown();

    // Job Summary
    doc.font("Helvetica-Bold").text("Job Summary:", 50, doc.y);

    doc.moveDown(0.5);
    doc.font("Helvetica").text(jd.jobSummary, 50, doc.y, {
      width: 500,
      align: "justify",
    });

    // Key Responsibilities
    doc.moveDown();
    doc
      .font("Helvetica-Bold")
      .text(
        "Key Responsibility Area (KRA) & Tasks & Responsibilities:",
        50,
        doc.y,
      );

    jd.keyResponsibilities.forEach((responsibility, index) => {
      doc.moveDown(0.3);
      doc.font("Helvetica").text(`${index + 1}. ${responsibility}`, 65, doc.y, {
        width: 485,
        align: "justify",
      });
    });

    // Skills and Competencies
    doc.moveDown();
    doc.font("Helvetica-Bold").text("Skills and Competencies:", 50, doc.y);

    jd.skillsAndCompetencies.forEach((skill, _index) => {
      doc.moveDown(0.3);
      doc.font("Helvetica").text(`• ${skill}`, 65, doc.y, {
        width: 485,
        align: "justify",
      });
    });

    // Qualifications
    doc.moveDown();
    doc.font("Helvetica-Bold").text("Qualifications:", 50, doc.y);

    jd.qualifications.forEach((qualification, _index) => {
      doc.moveDown(0.3);
      doc.font("Helvetica").text(`• ${qualification}`, 65, doc.y, {
        width: 485,
        align: "justify",
      });
    });

    // Experience
    doc.moveDown();
    doc.font("Helvetica-Bold").text("Experience:", 50, doc.y);

    doc.moveDown(0.5);
    doc.font("Helvetica").text(jd.experience, 50, doc.y, {
      width: 500,
      align: "justify",
    });

    // Other Requirements
    if (jd.otherRequirements && jd.otherRequirements.length > 0) {
      doc.moveDown();
      doc.font("Helvetica-Bold").text("Other Requirements:", 50, doc.y);

      jd.otherRequirements.forEach((requirement, _index) => {
        doc.moveDown(0.3);
        doc.font("Helvetica").text(`• ${requirement}`, 65, doc.y, {
          width: 485,
          align: "justify",
        });
      });
    }

    // Authorization
    doc.moveDown(3);
    doc
      .font("Helvetica-Bold")
      .text("Authorized By", 400, doc.y, { align: "right" });

    doc.moveDown();
    doc
      .font("Helvetica")
      .text("Gehan Wijesinghe", 400, doc.y, { align: "right" })
      .fontSize(11)
      .text("Human Resources Business Partner", 400, doc.y + 15, {
        align: "right",
      });
  }

  /**
   * Add footer to each page
   */
  private addFooter(
    doc: PDFKit.PDFDocument,
    pageNumber: number,
    totalPages: number,
    data: GeneralContractPDFData,
  ) {
    const bottomY = doc.page.height - 50;

    // Page number
    doc
      .fontSize(10)
      .fillColor("#666666")
      .text(`Page ${pageNumber} of ${totalPages}`, 50, bottomY, {
        align: "center",
        width: doc.page.width - 100,
      });

    // Contract ID and version
    doc
      .fontSize(9)
      .text(
        `Contract ID: ${data.visaApplicationId} | Version: ${data.contractVersion}`,
        50,
        bottomY + 15,
        { align: "center", width: doc.page.width - 100 },
      );

    // Generated info
    if (data.generatedByName) {
      doc
        .fontSize(8)
        .text(`Generated by: ${data.generatedByName}`, 50, bottomY + 30, {
          align: "center",
          width: doc.page.width - 100,
        });
    }
  }

  /**
   * Helper: Calculate contract duration in years
   */
  private calculateContractDuration(
    startDate: string,
    endDate: string,
  ): number {
    try {
      const start = new Date(startDate);
      const end = new Date(endDate);
      const diffTime = Math.abs(end.getTime() - start.getTime());
      const diffYears = diffTime / (1000 * 60 * 60 * 24 * 365.25);
      return Math.round(diffYears * 10) / 10; // Round to 1 decimal place
    } catch {
      return 1; // Default to 1 year
    }
  }

  /**
   * Helper: Format date
   */
  private formatDate(dateString: string): string {
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return dateString;

      const day = date.getDate();
      const month = date.toLocaleDateString("en-GB", { month: "long" });
      const year = date.getFullYear();
      return `${day} ${month} ${year}`;
    } catch {
      return dateString;
    }
  }
}
