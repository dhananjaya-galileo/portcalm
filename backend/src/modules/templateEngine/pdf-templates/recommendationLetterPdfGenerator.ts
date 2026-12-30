// src/modules/visa/utils/landingEndorsementPdfGenerator.ts
import {
  PDFDocument,
  StandardFonts,
  rgb,
  PDFPage,
  PDFForm,
  PDFFont,
  PDFImage,
} from "pdf-lib";

import * as fs from "fs";
import { RecommendationLetterPDFData } from "../dtos/recommendation-letter.dto";
// import { RecommendationLetterPDFData } from "../modules/visa-reports/dtos/recommendation-letter.dto";

export class RecommendationLetterPdfGenerator {
  /**
   * Generate editable PDF buffer from data
   */
  async generatePDFBuffer(
    data: RecommendationLetterPDFData,
    logoPath?: string, // Optional: path to logo file
  ): Promise<Buffer> {
    try {
      // Create a new PDF document
      const pdfDoc = await PDFDocument.create();

      // Embed logo if provided
      let logoImage: PDFImage | undefined;
      if (logoPath) {
        try {
          // Read logo file
          const logoBytes = fs.readFileSync(logoPath);
          // Try to embed as PNG
          logoImage = await pdfDoc.embedPng(logoBytes);
        } catch (error) {
          console.warn("Could not load or embed logo:", error);
        }
      }

      // Create first page
      const page1 = pdfDoc.addPage([595.28, 841.89]); // A4 size in points

      // Embed fonts
      const helveticaFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const helveticaBoldFont = await pdfDoc.embedFont(
        StandardFonts.HelveticaBold,
      );

      // Get the form
      const form = pdfDoc.getForm();

      // Draw the complete form on first page
      this.drawForm(
        page1,
        form,
        data,
        helveticaFont,
        helveticaBoldFont,
        logoImage,
      );

      // Create second page for additional sections
      const page2 = pdfDoc.addPage([595.28, 841.89]);

      // Draw additional content on second page with logo
      this.drawSecondPage(
        page2,
        form,
        helveticaFont,
        helveticaBoldFont,
        logoImage,
      );

      // Save PDF
      const pdfBytes = await pdfDoc.save();
      return Buffer.from(pdfBytes);
    } catch (error: unknown) {
      console.error("Error generating PDF:", error);

      let errorMessage = "Failed to generate landing endorsement PDF";

      if (error instanceof Error) {
        errorMessage = `Failed to generate landing endorsement PDF: ${error.message}`;
      } else if (typeof error === "string") {
        errorMessage = `Failed to generate landing endorsement PDF: ${error}`;
      }

      throw new Error(errorMessage);
    }
  }

  /**
   * Draw the complete form on first page
   */
  private drawForm(
    page: PDFPage,
    form: PDFForm,
    data: RecommendationLetterPDFData,
    normalFont: PDFFont,
    boldFont: PDFFont,
    logoImage?: PDFImage,
  ): number {
    const { width, height } = page.getSize();
    let y = height - 40;

    // Pink header bar
    page.drawRectangle({
      x: 0,
      y: height - 35,
      width: width,
      height: 35,
      color: rgb(0.95, 0.6, 0.65),
    });

    // Logo area (centered at the top)
    y = height - 100;

    // Draw logo if available
    if (logoImage) {
      // Calculate logo dimensions (adjust as needed)
      const logoWidth = 120; // Adjust based on your logo size
      const logoHeight = 50; // Adjust based on your logo size
      const logoX = width / 2 - logoWidth / 2;
      const logoY = y - logoHeight / 2;

      page.drawImage(logoImage, {
        x: logoX,
        y: logoY,
        width: logoWidth,
        height: logoHeight,
      });

      // Move text down below the logo
      y = logoY - 30;
    } else {
      // If no logo, show text logo as before
      page.drawText("COLOMBO PORT CITY", {
        x: width / 2 - 70,
        y: y,
        size: 10,
        font: boldFont,
        color: rgb(0, 0, 0),
      });
      y -= 12;
      page.drawText("ECONOMIC COMMISSION", {
        x: width / 2 - 75,
        y: y,
        size: 8,
        font: normalFont,
        color: rgb(0, 0, 0),
      });
    }

    // Request No. box (top right)
    const boxX = width - 140;
    const boxY = height - 100;
    page.drawRectangle({
      x: boxX,
      y: boxY,
      width: 120,
      height: 30,
      borderColor: rgb(0.7, 0.7, 0.7),
      borderWidth: 1,
    });

    page.drawText("Request", {
      x: boxX + 5,
      y: boxY + 18,
      size: 8,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    page.drawText("No.", {
      x: boxX + 5,
      y: boxY + 8,
      size: 8,
      font: normalFont,
      color: rgb(0, 0, 0),
    });

    // Vertical divider in box
    page.drawLine({
      start: { x: boxX + 40, y: boxY },
      end: { x: boxX + 40, y: boxY + 30 },
      thickness: 1,
      color: rgb(0.7, 0.7, 0.7),
    });

    // Request number field
    const requestNoField = form.createTextField("request.number");
    requestNoField.addToPage(page, {
      x: boxX + 42,
      y: boxY + 2,
      width: 76,
      height: 26,
      borderWidth: 0,
      backgroundColor: rgb(1, 1, 1),
    });
    requestNoField.setFontSize(10);

    y = boxY - 30;

    // Main title
    page.drawText("REQUEST FOR THE GRANT OF LANDING ENDORSEMENT", {
      x: width / 2 - 165,
      y: y,
      size: 11,
      font: boldFont,
      color: rgb(0, 0, 0),
    });

    y -= 20;
    page.drawText("(To be filled by the applicant)", {
      x: width / 2 - 75,
      y: y,
      size: 9,
      font: normalFont,
      color: rgb(0.4, 0.4, 0.4),
    });

    y -= 30;

    // Section 01: DETAILS OF THE AUTHORISED PERSON
    y = this.drawSection01(page, form, data, normalFont, boldFont, y);

    y -= 20;

    // Section 02: DETAILS OF THE MAIN APPLICANT AND THE DEPENDENTS
    y = this.drawSection02(page, form, data, normalFont, boldFont, y);

    return y;
  }

  /**
   * Draw Section 01: Details of the Authorised Person
   */
  private drawSection01(
    page: PDFPage,
    form: PDFForm,
    data: RecommendationLetterPDFData,
    normalFont: PDFFont,
    boldFont: PDFFont,
    y: number,
  ): number {
    const leftMargin = 20;
    const labelWidth = 20;
    const labelStartX = leftMargin;
    const contentStartX = labelStartX + labelWidth;
    const fieldStartX = contentStartX + 70;

    // Section header background
    page.drawRectangle({
      x: leftMargin,
      y: y - 12,
      width: 555,
      height: 14,
      color: rgb(0.88, 0.88, 0.88),
    });

    page.drawText("01. DETAILS OF THE AUTHORISED PERSON", {
      x: leftMargin + 3,
      y: y - 9,
      size: 8,
      font: boldFont,
      color: rgb(0, 0, 0),
    });

    y -= 14;
    page.drawText(
      "(This section does not apply for applicants for the Colombo Port City Property Lessee Visa)",
      {
        x: leftMargin + 3,
        y: y - 8,
        size: 7,
        font: normalFont,
        color: rgb(0.5, 0.5, 0.5),
      },
    );

    y -= 14;

    // Row I - Name
    const row1Height = 35;
    page.drawRectangle({
      x: labelStartX,
      y: y - row1Height,
      width: labelWidth,
      height: row1Height,
      color: rgb(0.95, 0.6, 0.65),
    });
    page.drawText("I", {
      x: labelStartX + 8,
      y: y - 20,
      size: 9,
      font: boldFont,
      color: rgb(1, 1, 1),
    });

    page.drawText("Name of the", {
      x: contentStartX + 2,
      y: y - 10,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    page.drawText("Authorised", {
      x: contentStartX + 2,
      y: y - 18,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    page.drawText("Person:", {
      x: contentStartX + 2,
      y: y - 26,
      size: 7.5,
      font: boldFont,
      color: rgb(0, 0, 0),
    });

    const nameField = form.createTextField("auth.person.name");
    nameField.addToPage(page, {
      x: fieldStartX,
      y: y - 30,
      width: 465,
      height: 25,
      borderColor: rgb(0.8, 0.8, 0.8),
      borderWidth: 0.5,
      backgroundColor: rgb(1, 1, 1),
    });
    nameField.setFontSize(9);

    y -= row1Height + 2;

    // Row II - Address
    const row2Height = 75;
    page.drawRectangle({
      x: labelStartX,
      y: y - row2Height,
      width: labelWidth,
      height: row2Height,
      color: rgb(0.95, 0.6, 0.65),
    });
    page.drawText("II", {
      x: labelStartX + 6,
      y: y - 40,
      size: 9,
      font: boldFont,
      color: rgb(1, 1, 1),
    });

    page.drawText("Address:", {
      x: contentStartX + 2,
      y: y - 10,
      size: 7.5,
      font: boldFont,
      color: rgb(0, 0, 0),
    });

    const addressHelpText = [
      "(In Colombo",
      "Port City /",
      "Designated",
      "Area as per",
      "Section 64 of",
      "the Act)",
    ];

    let helpY = y - 19;
    addressHelpText.forEach((text) => {
      page.drawText(text, {
        x: contentStartX + 2,
        y: helpY,
        size: 6.5,
        font: normalFont,
        color: rgb(0.5, 0.5, 0.5),
      });
      helpY -= 8;
    });

    const addressField = form.createTextField("auth.person.address");
    addressField.addToPage(page, {
      x: fieldStartX,
      y: y - 70,
      width: 465,
      height: 65,
      borderColor: rgb(0.8, 0.8, 0.8),
      borderWidth: 0.5,
      backgroundColor: rgb(1, 1, 1),
    });
    addressField.enableMultiline();
    addressField.setFontSize(9);

    y -= row2Height + 2;

    // Row III - Contact Details
    const row3Height = 55;
    page.drawRectangle({
      x: labelStartX,
      y: y - row3Height,
      width: labelWidth,
      height: row3Height,
      color: rgb(0.95, 0.6, 0.65),
    });
    page.drawText("III", {
      x: labelStartX + 5,
      y: y - 30,
      size: 9,
      font: boldFont,
      color: rgb(1, 1, 1),
    });

    page.drawText("Contact", {
      x: contentStartX + 2,
      y: y - 10,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    page.drawText("Details:", {
      x: contentStartX + 2,
      y: y - 18,
      size: 7.5,
      font: boldFont,
      color: rgb(0, 0, 0),
    });

    // Mobile field
    page.drawText("Mobile:", {
      x: fieldStartX,
      y: y - 10,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    const mobileField = form.createTextField("auth.mobile");
    mobileField.addToPage(page, {
      x: fieldStartX + 38,
      y: y - 14,
      width: 427,
      height: 12,
      borderColor: rgb(0.8, 0.8, 0.8),
      borderWidth: 0.5,
      backgroundColor: rgb(1, 1, 1),
    });
    mobileField.setFontSize(8);

    // Landline field
    page.drawText("Landline (optional):", {
      x: fieldStartX,
      y: y - 26,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    const landlineField = form.createTextField("auth.landline");
    landlineField.addToPage(page, {
      x: fieldStartX + 80,
      y: y - 30,
      width: 385,
      height: 12,
      borderColor: rgb(0.8, 0.8, 0.8),
      borderWidth: 0.5,
      backgroundColor: rgb(1, 1, 1),
    });
    landlineField.setFontSize(8);

    // Email field
    page.drawText("Email:", {
      x: fieldStartX,
      y: y - 42,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    const authEmailField = form.createTextField("auth.email");
    authEmailField.addToPage(page, {
      x: fieldStartX + 32,
      y: y - 46,
      width: 433,
      height: 12,
      borderColor: rgb(0.8, 0.8, 0.8),
      borderWidth: 0.5,
      backgroundColor: rgb(1, 1, 1),
    });
    authEmailField.setFontSize(8);

    y -= row3Height;

    return y;
  }

  /**
   * Draw Section 02: Details of the Main Applicant and Dependents
   */
  private drawSection02(
    page: PDFPage,
    form: PDFForm,
    data: RecommendationLetterPDFData,
    normalFont: PDFFont,
    boldFont: PDFFont,
    y: number,
  ): number {
    const leftMargin = 20;
    const labelWidth = 20;
    const labelStartX = leftMargin;
    const contentStartX = labelStartX + labelWidth;
    const fieldStartX = contentStartX + 70;

    // Section header background
    page.drawRectangle({
      x: leftMargin,
      y: y - 12,
      width: 555,
      height: 14,
      color: rgb(0.88, 0.88, 0.88),
    });

    page.drawText("02. DETAILS OF THE MAIN APPLICANT AND THE DEPENDENTS", {
      x: leftMargin + 3,
      y: y - 9,
      size: 8,
      font: boldFont,
      color: rgb(0, 0, 0),
    });

    y -= 18;

    // Row I - Visa Category (with checkboxes)
    const row1Height = 58;
    page.drawRectangle({
      x: labelStartX,
      y: y - row1Height,
      width: labelWidth,
      height: row1Height,
      color: rgb(0.95, 0.6, 0.65),
    });
    page.drawText("I", {
      x: labelStartX + 8,
      y: y - 32,
      size: 9,
      font: boldFont,
      color: rgb(1, 1, 1),
    });

    page.drawText("Visa", {
      x: contentStartX + 2,
      y: y - 10,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    page.drawText("Category:", {
      x: contentStartX + 2,
      y: y - 18,
      size: 7.5,
      font: boldFont,
      color: rgb(0, 0, 0),
    });

    // Checkbox options
    const checkboxX = fieldStartX;
    const checkboxSize = 9;

    // Investor checkbox
    const investorCheckbox = form.createCheckBox("visa.category.investor");
    investorCheckbox.addToPage(page, {
      x: checkboxX,
      y: y - 12,
      width: checkboxSize,
      height: checkboxSize,
      borderColor: rgb(0.5, 0.5, 0.5),
      borderWidth: 1,
      backgroundColor: rgb(1, 1, 1),
    });
    page.drawText("Investor", {
      x: checkboxX + 14,
      y: y - 10,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });

    // Business checkbox
    const businessCheckbox = form.createCheckBox("visa.category.business");
    businessCheckbox.addToPage(page, {
      x: checkboxX,
      y: y - 25,
      width: checkboxSize,
      height: checkboxSize,
      borderColor: rgb(0.5, 0.5, 0.5),
      borderWidth: 1,
      backgroundColor: rgb(1, 1, 1),
    });
    page.drawText("Business", {
      x: checkboxX + 14,
      y: y - 23,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });

    // Employee checkbox
    const employeeCheckbox = form.createCheckBox("visa.category.employee");
    employeeCheckbox.addToPage(page, {
      x: checkboxX,
      y: y - 38,
      width: checkboxSize,
      height: checkboxSize,
      borderColor: rgb(0.5, 0.5, 0.5),
      borderWidth: 1,
      backgroundColor: rgb(1, 1, 1),
    });
    page.drawText("Employee", {
      x: checkboxX + 14,
      y: y - 36,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });

    // Property Lessee checkbox
    const propertyCheckbox = form.createCheckBox("visa.category.property");
    propertyCheckbox.addToPage(page, {
      x: checkboxX,
      y: y - 51,
      width: checkboxSize,
      height: checkboxSize,
      borderColor: rgb(0.5, 0.5, 0.5),
      borderWidth: 1,
      backgroundColor: rgb(1, 1, 1),
    });
    page.drawText("Colombo Port City - Property Lessee", {
      x: checkboxX + 14,
      y: y - 49,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });

    // Pre-check the appropriate checkbox based on data
    if (data.visaCategory === "Investor") {
      investorCheckbox.check();
    } else if (data.visaCategory === "Business") {
      businessCheckbox.check();
    } else if (data.visaCategory === "Employee") {
      employeeCheckbox.check();
    } else if (data.visaCategory === "Colombo Port City – Property Lessee") {
      propertyCheckbox.check();
    }

    y -= row1Height + 2;

    // Row II - Requested Duration
    const row2Height = 38;
    page.drawRectangle({
      x: labelStartX,
      y: y - row2Height,
      width: labelWidth,
      height: row2Height,
      color: rgb(0.95, 0.6, 0.65),
    });
    page.drawText("II", {
      x: labelStartX + 6,
      y: y - 22,
      size: 9,
      font: boldFont,
      color: rgb(1, 1, 1),
    });

    page.drawText("Requested", {
      x: contentStartX + 2,
      y: y - 10,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    page.drawText("Duration of", {
      x: contentStartX + 2,
      y: y - 18,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    page.drawText("Visa:", {
      x: contentStartX + 2,
      y: y - 26,
      size: 7.5,
      font: boldFont,
      color: rgb(0, 0, 0),
    });

    page.drawText("From", {
      x: fieldStartX,
      y: y - 10,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });

    const fromDateField = form.createTextField("stay.from");
    fromDateField.addToPage(page, {
      x: fieldStartX + 28,
      y: y - 14,
      width: 100,
      height: 12,
      borderColor: rgb(0.8, 0.8, 0.8),
      borderWidth: 0.5,
      backgroundColor: rgb(1, 1, 1),
    });
    fromDateField.setText(data.requestedDuration || "");
    fromDateField.setFontSize(8);

    page.drawText("(DD/MM/YYYY)", {
      x: fieldStartX,
      y: y - 24,
      size: 6.5,
      font: normalFont,
      color: rgb(0.5, 0.5, 0.5),
    });

    y -= row2Height + 2;

    // Row III - Main Applicant Details
    const row3Height = 120;
    page.drawRectangle({
      x: labelStartX,
      y: y - row3Height,
      width: labelWidth,
      height: row3Height,
      color: rgb(0.95, 0.6, 0.65),
    });
    page.drawText("III", {
      x: labelStartX + 5,
      y: y - 62,
      size: 9,
      font: boldFont,
      color: rgb(1, 1, 1),
    });

    page.drawText("Details of", {
      x: contentStartX + 2,
      y: y - 10,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    page.drawText("the Main", {
      x: contentStartX + 2,
      y: y - 18,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    page.drawText("Applicant:", {
      x: contentStartX + 2,
      y: y - 26,
      size: 7.5,
      font: boldFont,
      color: rgb(0, 0, 0),
    });

    // Full Name
    page.drawText("Full Name:", {
      x: fieldStartX,
      y: y - 10,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    const fullNameField = form.createTextField("applicant.fullname");
    fullNameField.addToPage(page, {
      x: fieldStartX + 50,
      y: y - 14,
      width: 415,
      height: 12,
      borderColor: rgb(0.8, 0.8, 0.8),
      borderWidth: 0.5,
      backgroundColor: rgb(1, 1, 1),
    });
    fullNameField.setText(data.mainApplicant?.fullName || "");
    fullNameField.setFontSize(8);

    // Passport No
    page.drawText("Passport No.:", {
      x: fieldStartX,
      y: y - 24,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    const passportField = form.createTextField("applicant.passport");
    passportField.addToPage(page, {
      x: fieldStartX + 60,
      y: y - 28,
      width: 405,
      height: 12,
      borderColor: rgb(0.8, 0.8, 0.8),
      borderWidth: 0.5,
      backgroundColor: rgb(1, 1, 1),
    });
    passportField.setText(data.mainApplicant?.passportNo || "");
    passportField.setFontSize(8);

    // Date of Birth
    page.drawText("Date of Birth:", {
      x: fieldStartX,
      y: y - 38,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    const dobField = form.createTextField("applicant.dob");
    dobField.addToPage(page, {
      x: fieldStartX + 55,
      y: y - 42,
      width: 100,
      height: 12,
      borderColor: rgb(0.8, 0.8, 0.8),
      borderWidth: 0.5,
      backgroundColor: rgb(1, 1, 1),
    });
    if (data.mainApplicant?.dateOfBirth) {
      dobField.setText(
        this.formatDateDDMMYYYY(new Date(data.mainApplicant.dateOfBirth)),
      );
    }
    dobField.setFontSize(8);

    page.drawText("(DD/MM/YYYY)", {
      x: fieldStartX + 160,
      y: y - 40,
      size: 6.5,
      font: normalFont,
      color: rgb(0.5, 0.5, 0.5),
    });

    // Nationality
    page.drawText("Nationality:", {
      x: fieldStartX,
      y: y - 52,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    const nationalityField = form.createTextField("applicant.nationality");
    nationalityField.addToPage(page, {
      x: fieldStartX + 50,
      y: y - 56,
      width: 415,
      height: 12,
      borderColor: rgb(0.8, 0.8, 0.8),
      borderWidth: 0.5,
      backgroundColor: rgb(1, 1, 1),
    });
    nationalityField.setText(data.mainApplicant?.nationality || "");
    nationalityField.setFontSize(8);

    // Gender
    page.drawText("Gender:", {
      x: fieldStartX,
      y: y - 66,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    const genderField = form.createTextField("applicant.gender");
    genderField.addToPage(page, {
      x: fieldStartX + 38,
      y: y - 70,
      width: 427,
      height: 12,
      borderColor: rgb(0.8, 0.8, 0.8),
      borderWidth: 0.5,
      backgroundColor: rgb(1, 1, 1),
    });
    genderField.setText(data.mainApplicant?.gender || "");
    genderField.setFontSize(8);

    // Mobile
    page.drawText("Mobile:", {
      x: fieldStartX,
      y: y - 80,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    const mobileField = form.createTextField("applicant.mobile");
    mobileField.addToPage(page, {
      x: fieldStartX + 35,
      y: y - 84,
      width: 430,
      height: 12,
      borderColor: rgb(0.8, 0.8, 0.8),
      borderWidth: 0.5,
      backgroundColor: rgb(1, 1, 1),
    });
    mobileField.setText(data.mainApplicant?.mobile || "");
    mobileField.setFontSize(8);

    // Email
    page.drawText("Email:", {
      x: fieldStartX,
      y: y - 94,
      size: 7.5,
      font: normalFont,
      color: rgb(0, 0, 0),
    });
    const emailField = form.createTextField("applicant.email");
    emailField.addToPage(page, {
      x: fieldStartX + 30,
      y: y - 98,
      width: 435,
      height: 12,
      borderColor: rgb(0.8, 0.8, 0.8),
      borderWidth: 0.5,
      backgroundColor: rgb(1, 1, 1),
    });
    emailField.setText(data.mainApplicant?.email || "");
    emailField.setFontSize(8);

    y -= row3Height + 2;

    // Row IIII - Details of Dependents Header
    const row4Height = 22;
    page.drawRectangle({
      x: labelStartX,
      y: y - row4Height,
      width: labelWidth,
      height: row4Height,
      color: rgb(0.95, 0.6, 0.65),
    });
    page.drawText("IIII", {
      x: labelStartX + 4,
      y: y - 14,
      size: 9,
      font: boldFont,
      color: rgb(1, 1, 1),
    });

    page.drawText("Details of the Dependents:", {
      x: contentStartX + 2,
      y: y - 14,
      size: 7.5,
      font: boldFont,
      color: rgb(0, 0, 0),
    });

    y -= row4Height + 2;

    page.drawText("(Spouse and Children below 18 years of age)", {
      x: contentStartX + 2,
      y: y - 8,
      size: 6.5,
      font: normalFont,
      color: rgb(0.5, 0.5, 0.5),
    });

    y -= 18;

    // Dependents Table Header
    this.drawDependentsTable(page, form, normalFont, boldFont, y);

    return y;
  }

  /**
   * Draw dependents table
   */
  private drawDependentsTable(
    page: PDFPage,
    form: PDFForm,
    normalFont: PDFFont,
    boldFont: PDFFont,
    y: number,
  ): void {
    const leftMargin = 20;
    const tableWidth = 555;
    const headerHeight = 28;

    // Table header background
    page.drawRectangle({
      x: leftMargin,
      y: y - headerHeight,
      width: tableWidth,
      height: headerHeight,
      color: rgb(0.88, 0.88, 0.88),
      borderColor: rgb(0.7, 0.7, 0.7),
      borderWidth: 0.5,
    });

    // Column widths
    const col1Width = 25; // No.
    const col2Width = 110; // Full Name
    const col3Width = 90; // Passport No.
    const col4Width = 80; // Date of Birth
    const col5Width = 75; // Nationality
    const col6Width = 55; // Gender
    const col7Width = 60; // Spouse/Child
    const col8Width = 60; // Requested Duration

    let xPos = leftMargin + 2;

    // Column headers with vertical dividers
    const headers = [
      { text: "No.", width: col1Width, size: 6.5 },
      { text: "Full Name", width: col2Width, size: 6.5 },
      { text: "Passport No.", width: col3Width, size: 6.5 },
      { text: "Date of Birth\n(DD/MM/YYYY)", width: col4Width, size: 6 },
      { text: "Nationality", width: col5Width, size: 6.5 },
      { text: "Gender", width: col6Width, size: 6.5 },
      { text: "Spouse/Child", width: col7Width, size: 6.5 },
      {
        text: "Requested\nDuration of\nVisa\n(DD/MM/YYYY)",
        width: col8Width,
        size: 5.5,
      },
    ];

    headers.forEach((header, index) => {
      // Draw vertical divider
      if (index > 0) {
        page.drawLine({
          start: { x: xPos - 1, y: y },
          end: { x: xPos - 1, y: y - headerHeight },
          thickness: 0.5,
          color: rgb(0.7, 0.7, 0.7),
        });
      }

      // Draw header text
      const lines = header.text.split("\n");
      let textY = y - 10;
      if (lines.length === 2) textY = y - 8;
      if (lines.length === 4) textY = y - 6;

      lines.forEach((line) => {
        page.drawText(line, {
          x: xPos + 3,
          y: textY,
          size: header.size,
          font: boldFont,
          color: rgb(0, 0, 0),
        });
        textY -= 7;
      });

      xPos += header.width;
    });

    // Draw table rows (editable)
    const rowHeight = 30;
    for (let i = 0; i < 5; i++) {
      // Changed from 3 to 5 rows as shown in image
      const rowY = y - headerHeight - i * rowHeight;

      // Row background
      page.drawRectangle({
        x: leftMargin,
        y: rowY - rowHeight,
        width: tableWidth,
        height: rowHeight,
        borderColor: rgb(0.7, 0.7, 0.7),
        borderWidth: 0.5,
      });

      xPos = leftMargin + 2;

      // No. column
      page.drawText(`${i + 1}`, {
        x: xPos + 8,
        y: rowY - 18,
        size: 8,
        font: normalFont,
        color: rgb(0, 0, 0),
      });

      // Draw vertical divider after No.
      page.drawLine({
        start: { x: leftMargin + col1Width, y: rowY },
        end: { x: leftMargin + col1Width, y: rowY - rowHeight },
        thickness: 0.5,
        color: rgb(0.7, 0.7, 0.7),
      });

      xPos = leftMargin + col1Width + 2;

      // Full Name field
      const nameField = form.createTextField(`dependent.${i}.name`);
      nameField.addToPage(page, {
        x: xPos,
        y: rowY - 26,
        width: col2Width - 4,
        height: 24,
        borderWidth: 0,
        backgroundColor: rgb(1, 1, 1),
      });
      nameField.setFontSize(7);

      xPos += col2Width;

      // Passport field
      const passportField = form.createTextField(`dependent.${i}.passport`);
      passportField.addToPage(page, {
        x: xPos,
        y: rowY - 26,
        width: col3Width - 4,
        height: 24,
        borderWidth: 0,
        backgroundColor: rgb(1, 1, 1),
      });
      passportField.setFontSize(7);

      xPos += col3Width;

      // DOB field
      const dobField = form.createTextField(`dependent.${i}.dob`);
      dobField.addToPage(page, {
        x: xPos,
        y: rowY - 26,
        width: col4Width - 4,
        height: 24,
        borderWidth: 0,
        backgroundColor: rgb(1, 1, 1),
      });
      dobField.setFontSize(7);

      xPos += col4Width;

      // Nationality field
      const nationalityField = form.createTextField(
        `dependent.${i}.nationality`,
      );
      nationalityField.addToPage(page, {
        x: xPos,
        y: rowY - 26,
        width: col5Width - 4,
        height: 24,
        borderWidth: 0,
        backgroundColor: rgb(1, 1, 1),
      });
      nationalityField.setFontSize(7);

      xPos += col5Width;

      // Gender field
      const genderField = form.createTextField(`dependent.${i}.gender`);
      genderField.addToPage(page, {
        x: xPos,
        y: rowY - 26,
        width: col6Width - 4,
        height: 24,
        borderWidth: 0,
        backgroundColor: rgb(1, 1, 1),
      });
      genderField.setFontSize(7);

      xPos += col6Width;

      // Spouse/Child dropdown field (as shown in image)
      const relationField = form.createTextField(`dependent.${i}.relation`);
      relationField.addToPage(page, {
        x: xPos,
        y: rowY - 26,
        width: col7Width - 4,
        height: 24,
        borderWidth: 0,
        backgroundColor: rgb(1, 1, 1),
      });
      // Changed from "Select ▼" to "Select v" to avoid encoding issue
      relationField.setText("Select v");
      relationField.setFontSize(7);

      xPos += col7Width;

      // Duration field
      const durationField = form.createTextField(`dependent.${i}.duration`);
      durationField.addToPage(page, {
        x: xPos,
        y: rowY - 26,
        width: col8Width - 4,
        height: 24,
        borderWidth: 0,
        backgroundColor: rgb(1, 1, 1),
      });
      // Changed from "Select ▼" to "Select v" to avoid encoding issue
      durationField.setText("Select v");
      durationField.setFontSize(7);

      // Draw vertical dividers for all columns
      let dividerX = leftMargin + col1Width;
      [
        col2Width,
        col3Width,
        col4Width,
        col5Width,
        col6Width,
        col7Width,
      ].forEach((width) => {
        dividerX += width;
        page.drawLine({
          start: { x: dividerX, y: rowY },
          end: { x: dividerX, y: rowY - rowHeight },
          thickness: 0.5,
          color: rgb(0.7, 0.7, 0.7),
        });
      });
    }
  }

  /**
   * Draw second page with supporting documents and official use section
   */
  private drawSecondPage(
    page: PDFPage,
    form: PDFForm,
    normalFont: PDFFont,
    boldFont: PDFFont,
    logoImage?: PDFImage,
  ): void {
    const { width, height } = page.getSize();
    const leftMargin = 40;
    const contentWidth = width - leftMargin * 2;
    let y = height - 40;

    // ================= HEADER BAR =================
    page.drawRectangle({
      x: 0,
      y: height - 35,
      width,
      height: 35,
      color: rgb(0.95, 0.6, 0.65),
    });

    // ================= LOGO =================
    y = height - 95;

    if (logoImage) {
      const logoWidth = 120;
      const logoHeight = 50;

      page.drawImage(logoImage, {
        x: width / 2 - logoWidth / 2,
        y: y - logoHeight / 2,
        width: logoWidth,
        height: logoHeight,
      });

      y -= 45;
    }

    // ================= SECTION IV =================
    y = height - 150;

    page.drawText("IV. Supporting Documents", {
      x: leftMargin,
      y,
      size: 10,
      font: boldFont,
    });

    y -= 15;

    page.drawText(
      "(If these certificates are in a language other than English, they should be translated into English and certified by the appropriate authority)",
      {
        x: leftMargin,
        y,
        size: 7,
        font: normalFont,
        color: rgb(0.5, 0.5, 0.5),
        maxWidth: contentWidth,
        lineHeight: 9,
      },
    );

    y -= 30;

    const documents = [
      "• Copy of Biodata Page of the Passport for the Main Applicant and Dependents",
      "• Police Clearance Certificate for the Main Applicant and Dependents",
      "• Spouse - Copy of the Marriage Certificate/an affidavit confirming civil law partner or a common law partner",
      "• Children - Copy of the Birth Certificate/an affidavit confirming the child's legal parents or guardians",
      "• Dependents - An affidavit confirming civil law partner or a common law partner, wholly financially dependent or on exceptional compassionate grounds.",
      "• Employment Contract (for Employee Visa)",
      "• Leaseholder Agreement (for Colombo Port City Property Lessee Visa)",
    ];

    documents.forEach((doc) => {
      page.drawText(doc, {
        x: leftMargin,
        y,
        size: 8,
        font: normalFont,
        maxWidth: contentWidth,
        lineHeight: 12,
      });
      y -= 16;
    });

    y -= 35;

    // ================= FOR OFFICIAL USE ONLY =================

    // Grey bar
    page.drawRectangle({
      x: 0,
      y: y + 18,
      width,
      height: 18,
      color: rgb(0.9, 0.9, 0.9),
    });

    page.drawText("For Official Use Only", {
      x: leftMargin,
      y: y + 23,
      size: 9,
      font: boldFont,
    });

    y -= 15;

    page.drawText("Controller General,", {
      x: leftMargin,
      y,
      size: 8,
      font: boldFont,
    });

    y -= 11;

    page.drawText("Department of Immigration and Emigration.", {
      x: leftMargin,
      y,
      size: 8,
      font: boldFont,
    });

    y -= 18;

    page.drawText(
      "The Colombo Port City Economic Commission recommends the issuance of Landing Endorsement to obtain Colombo Port City Resident Visa/Visas to the Main Applicant and accompanying dependents for the specified durations.",
      {
        x: leftMargin,
        y,
        size: 7.5,
        font: normalFont,
        maxWidth: contentWidth,
        lineHeight: 10,
      },
    );

    y -= 45;

    // ================= DATE & SIGNATURE =================

    const dottedLineWidth = 170;
    const gap = 70;

    const dateX = leftMargin + 10;
    const signX = dateX + dottedLineWidth + gap;

    // Date dotted line
    page.drawLine({
      start: { x: dateX, y },
      end: { x: dateX + dottedLineWidth, y },
      thickness: 0.6,
      color: rgb(0, 0, 0),
      dashArray: [1.5, 2.5],
    });

    // Signature dotted line
    page.drawLine({
      start: { x: signX, y },
      end: { x: signX + dottedLineWidth, y },
      thickness: 0.6,
      color: rgb(0, 0, 0),
      dashArray: [1.5, 2.5],
    });

    y -= 12;

    // Date labels
    page.drawText("Date", {
      x: dateX + dottedLineWidth / 2 - 12,
      y,
      size: 8,
      font: boldFont,
    });

    y -= 10;

    page.drawText("(DD/MM/YYYY)", {
      x: dateX + dottedLineWidth / 2 - 26,
      y,
      size: 7,
      font: normalFont,
      color: rgb(0.5, 0.5, 0.5),
    });

    // Signature labels
    page.drawText("Signature", {
      x: signX + dottedLineWidth / 2 - 22,
      y: y + 10,
      size: 8,
      font: boldFont,
    });

    y -= 10;

    page.drawText("Colombo Port City Economic Commission", {
      x: signX + dottedLineWidth / 2 - 78,
      y,
      size: 7,
      font: normalFont,
    });

    y -= 25;

    page.drawText("Signatory Designation:", {
      x: leftMargin,
      y,
      size: 8,
      font: boldFont,
    });
  }

  /**
   * Format date as DD/MM/YYYY
   */
  private formatDateDDMMYYYY(date: Date): string {
    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  }
}

export const recommendationLetterPdfGenerator =
  new RecommendationLetterPdfGenerator();
