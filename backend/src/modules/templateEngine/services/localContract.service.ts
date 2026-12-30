// backend/src/modules/contractsReports/services/localContract.service.ts

import { pdfDocumentToBuffer } from "../../../utils/pdf-buffer.util";
import { ContractData, ContractResponse } from "../dtos/create-contract.dto";
import { LocalContractPdfGenerator } from "../pdf-templates/localContractPdfGenerator";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

// import { LocalContractPdfGenerator } from "../localContractPdfGenerator";

export class LocalContractService {
  private pdfGenerator: LocalContractPdfGenerator;

  constructor() {
    this.pdfGenerator = new LocalContractPdfGenerator();
  }

  // Validate contract data
  validateContractData(data: ContractData): {
    isValid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];

    const requiredFields = [
      "fullName",
      "address",
      "gender",
      "nicNumber",
      "joinDate",
      "designation",
      "mainDivision",
      "workLocation",
      "employmentTermPeriod",
      "contractEndDate",
      "probationPeriod",
      "salaryAmount",
      "workingHours",
      "shifts",
    ];

    requiredFields.forEach((field) => {
      if (!data[field as keyof ContractData]) {
        errors.push(`${field} is required`);
      }
    });

    // Validate dates
    if (data.joinDate && isNaN(Date.parse(data.joinDate))) {
      errors.push("Join date must be a valid date");
    }

    if (data.contractEndDate && isNaN(Date.parse(data.contractEndDate))) {
      errors.push("Contract end date must be a valid date");
    }

    // Validate signature date if provided
    if (data.signatureDate && isNaN(Date.parse(data.signatureDate))) {
      errors.push("Signature date must be a valid date");
    }

    // Validate numeric fields
    if (data.salaryAmount && data.salaryAmount <= 0) {
      errors.push("Salary amount must be greater than 0");
    }

    if (data.employmentTermPeriod && data.employmentTermPeriod <= 0) {
      errors.push("Employment term period must be greater than 0");
    }

    // if (data.probationPeriod && ![3, 6].includes(data.probationPeriod)) {
    //   errors.push("Probation period must be either 3 or 6 months");
    // }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  // Generate contract PDF and return stream
  async generateContractPdf(data: ContractData): Promise<ContractResponse> {
    // Validate data first
    const validation = this.validateContractData(data);
    if (!validation.isValid) {
      throw new ErrorHandler(`Invalid contract data: ${validation.errors.join(", ")}`, 400);
    }

    try {
      // Generate PDF stream
      const pdfStream = await this.pdfGenerator.generateContractPdf(data);
      const pdfBuffer = await pdfDocumentToBuffer(pdfStream);

      // Create filename (include signed marker if signature exists)
      const signatureMarker = data.signatureImage ? "_SIGNED" : "";
      const fileName = this.generateFileName(data.fullName, signatureMarker);

      return {
        buffer: pdfBuffer,
        fileName,
        candidateName: data.fullName,
        mimeType: "application/pdf"
      };
    } catch (error) {
      throw new Error(
        `Failed to generate contract PDF: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }

  // Generate filename for the PDF
  private generateFileName(fullName: string, suffix: string = ""): string {
    const timestamp = new Date()
      .toISOString()
      .slice(0, 19)
      .replace(/[:T]/g, "-");
    const safeName = fullName.replace(/[^a-zA-Z0-9]/g, "_");
    return `Fixed_Term_Contract_${safeName}_${timestamp}${suffix}.pdf`;
  }

  // Prepare response data for the controller
  prepareResponseData(data: ContractData, fileName: string): any {
    return {
      success: true,
      message: "Contract generated successfully",
      contractDetails: {
        candidateName: data.fullName,
        designation: data.designation,
        contractPeriod: `${data.employmentTermPeriod} months`,
        fileName,
        hasSignature: !!data.signatureImage,
        generatedAt: new Date().toISOString(),
      },
    };
  }
}
