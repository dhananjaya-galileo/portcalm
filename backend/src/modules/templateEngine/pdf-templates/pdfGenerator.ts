import fs from "fs";
import PDFDocument from "pdfkit";

export interface SimpleContractData {
  employeeName: string;
  employeeEmail: string;
  employeeId: string;
  department: string;
  position: string;
  nationality: string;
  passportNumber: string;
  visaType: string;
  country: string;
  contractDate: string;
  expiryDate: string;
  additionalNotes?: string;
}

/**
 * Generate a simple visa contract PDF
 */
export function generateSimpleContractPDF(
  data: SimpleContractData,
  outputPath: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      // Create a PDF document
      const doc = new PDFDocument();

      // Pipe output to file
      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      // Title
      doc.fontSize(20).text("VISA CONTRACT", { align: "center" });
      doc.moveDown();

      // Contract ID and Date
      doc
        .fontSize(10)
        .text(`Contract ID: CON-${Date.now()}`, { align: "center" });
      doc.text(`Date: ${data.contractDate}`, { align: "center" });
      doc.moveDown(2);

      // Employee Information Section
      doc.fontSize(14).text("Employee Information:");
      doc.moveDown(0.5);

      const employeeInfo = [
        `Name: ${data.employeeName}`,
        `Employee ID: ${data.employeeId}`,
        `Email: ${data.employeeEmail}`,
        `Department: ${data.department}`,
        `Position: ${data.position}`,
        `Nationality: ${data.nationality}`,
        `Passport: ${data.passportNumber}`,
      ];

      employeeInfo.forEach((info) => {
        doc.fontSize(10).text(info);
      });

      doc.moveDown(1);

      // Visa Information Section
      doc.fontSize(14).text("Visa Information:");
      doc.moveDown(0.5);

      const visaInfo = [
        `Visa Type: ${data.visaType}`,
        `Country: ${data.country}`,
        `Contract Date: ${data.contractDate}`,
        `Expiry Date: ${data.expiryDate}`,
      ];

      visaInfo.forEach((info) => {
        doc.fontSize(10).text(info);
      });

      doc.moveDown(1);

      // Terms and Conditions
      doc.fontSize(14).text("Terms and Conditions:");
      doc.moveDown(0.5);

      const terms = [
        "1. The company agrees to sponsor the visa application.",
        "2. Employee must provide all required documents.",
        "3. Visa processing time varies by country.",
        "4. Employee must comply with all immigration laws.",
        "5. Contract valid until specified expiry date.",
      ];

      terms.forEach((term) => {
        doc.fontSize(10).text(term);
      });

      doc.moveDown(1);

      // Additional Notes (if any)
      if (data.additionalNotes) {
        doc.fontSize(14).text("Additional Notes:");
        doc.moveDown(0.5);
        doc.fontSize(10).text(data.additionalNotes);
        doc.moveDown(1);
      }

      // Signatures Section
      doc.fontSize(14).text("Signatures:");
      doc.moveDown(1);

      // Company Signature
      doc.fontSize(10).text("For the Company:");
      doc.moveDown(2);
      doc.text("_________________________");
      doc.text("Authorized Signatory");
      doc.text("Date: __________________");

      doc.moveDown(2);

      // Employee Signature
      doc.fontSize(10).text("For the Employee:");
      doc.moveDown(2);
      doc.text("_________________________");
      doc.text(data.employeeName);
      doc.text("Date: __________________");

      // Footer
      doc.moveDown(3);
      doc.fontSize(8).text("This is an auto-generated contract document.", {
        align: "center",
      });

      // Finalize PDF
      doc.end();

      stream.on("finish", () => resolve());
      stream.on("error", reject);
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Ultra-simple text-only PDF (if you want minimal code)
 */
export function generateBasicContractPDF(
  data: SimpleContractData,
  outputPath: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument();
      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      // Just basic text - no formatting
      doc.text(`VISA CONTRACT FOR ${data.employeeName}`);
      doc.moveDown();
      doc.text(`Employee ID: ${data.employeeId}`);
      doc.text(`Email: ${data.employeeEmail}`);
      doc.text(`Visa Type: ${data.visaType}`);
      doc.text(`Country: ${data.country}`);
      doc.text(`Date: ${data.contractDate}`);
      doc.moveDown();
      doc.text("This document confirms visa sponsorship agreement.");
      doc.moveDown(2);
      doc.text("Company Signature: ________________");
      doc.moveDown();
      doc.text("Employee Signature: ________________");

      doc.end();

      stream.on("finish", () => resolve());
      stream.on("error", reject);
    } catch (error) {
      reject(error);
    }
  });
}
