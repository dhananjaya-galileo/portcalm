import { PCECRequestPdfGenerator } from "../pdf-templates/pcecRequestPdfGenerator";
import {
  GeneratePCECRequestDto,
  PCECRequestPDFData,
  DependentDto,
} from "../dtos/pcec-request.dto";
import path from "path";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

export class PCECRequestService {
  constructor(private pdfGenerator = new PCECRequestPdfGenerator()) {}

  validatePCECRequestData(dto: GeneratePCECRequestDto): string[] {
    const errors: string[] = [];

    if (!dto.mainApplicant?.name?.trim())
      errors.push("mainApplicant.name is required");
    if (!dto.mainApplicant?.designation?.trim())
      errors.push("mainApplicant.designation is required");
    if (!dto.mainApplicant?.passportNumber?.trim())
      errors.push("mainApplicant.passportNumber is required");
    if (!dto.mainApplicant?.duration?.trim())
      errors.push("mainApplicant.duration is required");

    if (!dto.dependents || dto.dependents.length === 0) {
      errors.push("At least one dependent is required");
    } else {
      dto.dependents.forEach((dependent: DependentDto, index: number) => {
        if (!dependent.name?.trim())
          errors.push(`Dependent ${index + 1}: name is required`);
        if (!dependent.relationship?.trim())
          errors.push(`Dependent ${index + 1}: relationship is required`);
        if (!dependent.passportNumber?.trim())
          errors.push(`Dependent ${index + 1}: passportNumber is required`);
        if (!dependent.duration?.trim())
          errors.push(`Dependent ${index + 1}: duration is required`);
      });
    }

    if (dto.date && isNaN(Date.parse(dto.date))) {
      errors.push("date must be a valid date (YYYY-MM-DD)");
    }

    return errors;
  }

  preparePDFData(
    visaApplicationId: string,
    dto: GeneratePCECRequestDto,
  ): PCECRequestPDFData {
    const formatDate = (dateString?: string): string => {
      const date = dateString ? new Date(dateString) : new Date();
      const day = date.getDate();
      const month = date.toLocaleDateString("en-GB", { month: "long" });
      const year = date.getFullYear();

      const ordinal = (n: number): string => {
        if (n > 3 && n < 21) return "th";
        switch (n % 10) {
          case 1:
            return "st";
          case 2:
            return "nd";
          case 3:
            return "rd";
          default:
            return "th";
        }
      };

      return `${day}${ordinal(day)} ${month} ${year}`;
    };

    return {
      visaApplicationId,
      date: formatDate(dto.date),
      mainApplicant: dto.mainApplicant,
      dependents: dto.dependents,
      requestNumber: dto.requestNumber,
      visaCategory: dto.visaCategory,
      gazetteReference: dto.gazetteReference,
      companyName: dto.companyName || "Port City BPO (Private) Limited",
      ceoName: dto.ceoName || "Gary Lee Seaton",
      ceoDesignation: dto.ceoDesignation || "Chief Executive Officer",
      signatureUrl: dto.signatureUrl, // ✅ Added
      purposeOfRequest: dto.purposeOfRequest,
      additionalNotes: dto.additionalNotes,
      generatedBy: dto.generatedBy,
      generatedByName: dto.generatedByName,
      fileName: `pcec-request-${visaApplicationId}-${Date.now()}.pdf`,
    };
  }

  async generatePCECRequest(
    applicationId: string,
    dto: GeneratePCECRequestDto,
    userId?: string,
    userName?: string,
  ) {
    const validationErrors = this.validatePCECRequestData(dto);
    if (validationErrors.length > 0) {
      throw new ErrorHandler(`Validation failed: ${validationErrors.join(", ")}`, 400);
    }

    if (!dto.generatedBy && userId) dto.generatedBy = userId;
    if (!dto.generatedByName && userName) dto.generatedByName = userName;

    const pdfData = this.preparePDFData(applicationId, dto);

    const logoPath = path.join(process.cwd(), "public", "PortCityBpo.png");

    const pdfBuffer = await this.pdfGenerator.generatePDFBuffer(
      pdfData,
      logoPath,
    );

    return {
      buffer: pdfBuffer,
      fileName: pdfData.fileName,
      mimeType: "application/pdf",
      data: pdfData,
    };
  }
}

export const pcecRequestService = new PCECRequestService();
