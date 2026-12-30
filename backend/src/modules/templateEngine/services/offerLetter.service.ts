// src/modules/visa/services/offerLetter.service.ts
import { offerLetterPdfGenerator } from "../pdf-templates/offerLetterPdfGenerator";
import {
  GenerateOfferLetterDto,
  OfferLetterPDFData,
} from "../dtos/offerLetter.dto";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

// import { offerLetterRepository } from "../repositories/offerLetter.repository";

export class OfferLetterService {
  constructor(
    // private repository = offerLetterRepository,
    private pdfGenerator = offerLetterPdfGenerator,
  ) { }

  /**
   * Validate offer letter data
   */
  validateOfferLetterData(dto: GenerateOfferLetterDto): string[] {
    const errors: string[] = [];

    if (!dto.employeeName?.trim()) errors.push("employeeName is required");
    if (!dto.position?.trim()) errors.push("position is required");
    if (!dto.startDate) errors.push("startDate is required");
    if (!dto.monthlySalary || dto.monthlySalary <= 0)
      errors.push("monthlySalary must be greater than 0");
    if (!dto.addressLine1?.trim()) errors.push("addressLine1 is required");
    if (!dto.city?.trim()) errors.push("city is required");

    // Validate date format
    if (dto.startDate && isNaN(Date.parse(dto.startDate))) {
      errors.push("startDate must be a valid date (YYYY-MM-DD)");
    }

    return errors;
  }

  /**
   * Prepare PDF data from DTO
   */
  private preparePDFData(
    applicationId: string,
    dto: GenerateOfferLetterDto,
  ): OfferLetterPDFData {
    const timestamp = new Date().getTime();
    const fileName = `Offer_Letter_${dto.employeeName.replace(/\s+/g, "_")}_${timestamp}.pdf`;

    return {
      visaApplicationId: applicationId,
      employeeName: dto.employeeName,
      position: dto.position,
      startDate: dto.startDate,
      monthlySalary: dto.monthlySalary,
      currency: dto.currency || "USD",
      addressLine1: dto.addressLine1,
      addressLine2: dto.addressLine2,
      city: dto.city,
      country: dto.country || "",
      contractType: dto.contractType || "contract basis",
      approvedByName: dto.approvedByName || "Authorized Signatory",
      approvedByPosition: dto.approvedByPosition || "HR Manager",
      fileName: fileName,
    };
  }

  /**
   * Main method to generate offer letter
   */
  async generateOfferLetter(
    applicationId: string,
    dto: GenerateOfferLetterDto,
    userId?: string,
    userName?: string,
  ) {
    try {
      // 1. Validate input data
      const validationErrors = this.validateOfferLetterData(dto);
      if (validationErrors.length > 0) {
        throw new ErrorHandler(`Validation failed: ${validationErrors.join(", ")}`, 400);
      }

      // // 2. Check if application exists and is approved (optional)
      // const isApproved =
      //   await this.repository.isApplicationApproved(applicationId);
      // if (!isApproved) {
      //   console.warn(
      //     `Offer letter generated for non-approved application: ${applicationId}`,
      //   );
      // }

      // 3. Prepare PDF data
      const pdfData = this.preparePDFData(applicationId, dto);

      // 4. Generate PDF buffer using PDF generator
      const pdfBuffer = await this.pdfGenerator.generatePDFBuffer(
        pdfData,
        dto.signatureBuffer, // Pass signature buffer if exists
      );

      // 5. Optionally save record to database
      if (userId && userName) {
        // await this.repository.createOfferLetterRecord({
        //   visaApplicationId: applicationId,
        //   employeeName: dto.employeeName,
        //   position: dto.position,
        //   salary: dto.monthlySalary,
        //   currency: dto.currency || "USD",
        //   generatedBy: userId,
        //   generatedByName: userName,
        //   fileName: pdfData.fileName,
        //   hasSignature: !dto.signatureBuffer, // Track if signature was added
        // });
      }

      return {
        buffer: pdfBuffer,
        fileName: pdfData.fileName,
        mimeType: "application/pdf",
        data: pdfData,
        hasSignature: !!dto.signatureBuffer,
      };
    } catch (error) {
      console.error("Error in offer letter service:", error);
      throw error;
    }
  }

  /**
   * Get application details for pre-filling form
   */
  // async getApplicationDetails(applicationId: string) {
  //   try {
  //     const application =
  //       await this.repository.getVisaApplicationById(applicationId);

  //     if (!application) {
  //       throw new ErrorHandler("Application not found", 404);
  //     }

  //     return {
  //       employeeName: application.employee?.name || "N/A",
  //       position: application.employee?.position || "N/A",
  //       nationality: application.employee?.nationality || "N/A",
  //       passportNumber: application.employee?.passportNumber || "N/A",
  //       visaType: application.visaType,
  //       status: application.status,
  //       isApproved: await this.repository.isApplicationApproved(applicationId),
  //     };
  //   } catch (error) {
  //     console.error("Error getting application details:", error);
  //     throw error;
  //   }
  // }

  /**
   * Get offer letter history for application
   */
  // async getOfferLetterHistory(applicationId: string) {
  //   try {
  //     return await this.repository.getOfferLetterHistory(applicationId);
  //   } catch (error) {
  //     console.error("Error getting offer letter history:", error);
  //     throw error;
  //   }
  // }
}

export const offerLetterService = new OfferLetterService();
