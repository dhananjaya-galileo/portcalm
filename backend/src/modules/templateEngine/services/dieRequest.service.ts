// src/modules/visa/services/dieRequest.service.ts
import { DIERequestPdfGenerator } from "../pdf-templates/dieRequestPdfGenerator";
import {
  GenerateDIERequestDto,
  DIERequestPDFData,
  DIEApplicantDto,
} from "../dtos/die-request.dto";
// import { DIERequestPdfGenerator } from "../../../templates/dieRequestPdfGenerator";

export class DIERequestService {
  constructor(private pdfGenerator = new DIERequestPdfGenerator()) {}

  /**
   * Format date to "DD Month YYYY" format
   */
  private formatDate(dateString?: string): string {
    if (!dateString) {
      const date = new Date();
      const day = date.getDate();
      const month = date.toLocaleDateString("en-GB", { month: "long" });
      const year = date.getFullYear();
      return `${day} ${month} ${year}`;
    }

    const date = new Date(dateString);
    if (isNaN(date.getTime())) {
      return this.formatDate(); // Use current date if invalid
    }

    const day = date.getDate();
    const month = date.toLocaleDateString("en-GB", { month: "long" });
    const year = date.getFullYear();
    return `${day} ${month} ${year}`;
  }

  /**
   * Format date for reference (e.g., "September 2025")
   */
  private formatReferenceDate(dateString?: string): string {
    if (!dateString) {
      const date = new Date();
      const month = date.toLocaleDateString("en-GB", { month: "long" });
      const year = date.getFullYear();
      return `${month} ${year}`;
    }

    const date = new Date(dateString);
    if (isNaN(date.getTime())) {
      return this.formatReferenceDate(); // Use current date if invalid
    }

    const month = date.toLocaleDateString("en-GB", { month: "long" });
    const year = date.getFullYear();
    return `${month} ${year}`;
  }

  /**
   * Create empty applicant row
   */
  private createEmptyApplicant(_index: number): DIEApplicantDto {
    return {
      name: "",
      designation: "",
      passportNumber: "",
      nationality: "",
      visaType: "Employment",
      duration: "",
      highlightName: true,
      highlightDesignation: true,
      highlightPassport: true,
      highlightNationality: true,
      highlightVisaType: false, // Visa type is always "Employment" by default
      highlightDuration: true,
    };
  }

  /**
   * Auto-detect which fields need highlighting based on placeholder patterns
   */
  private autoDetectHighlights(
    applicants: DIEApplicantDto[],
  ): DIEApplicantDto[] {
    return applicants.map((applicant) => ({
      ...applicant,
      // Highlight if field contains square brackets, is empty, or contains placeholder text
      highlightName:
        applicant.name?.includes("[") ||
        applicant.name?.includes("Full Name") ||
        !applicant.name?.trim() ||
        applicant.name === "",
      highlightDesignation:
        applicant.designation?.includes("[") ||
        applicant.designation?.includes("Designation") ||
        !applicant.designation?.trim() ||
        applicant.designation === "",
      highlightPassport:
        applicant.passportNumber?.includes("[") ||
        applicant.passportNumber?.includes("Passport Number") ||
        !applicant.passportNumber?.trim() ||
        applicant.passportNumber === "",
      highlightNationality:
        applicant.nationality?.includes("[") ||
        applicant.nationality?.includes("Nationality") ||
        !applicant.nationality?.trim() ||
        applicant.nationality === "",
      highlightVisaType:
        applicant.visaType?.includes("[") ||
        !applicant.visaType?.trim() ||
        applicant.visaType === "",
      highlightDuration:
        applicant.duration?.includes("[") ||
        applicant.duration?.includes("Employment Term") ||
        applicant.duration?.includes("Duration") ||
        !applicant.duration?.trim() ||
        applicant.duration === "",
    }));
  }

  /**
   * Truncate text if too long for table cells
   */
  private truncateForTable(text: string, maxLength: number): string {
    if (!text) return "";
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength - 3) + "...";
  }

  /**
   * Ensure we always have exactly 5 rows in the table
   * If user provides fewer than 5 applicants, add empty rows
   * If user provides more than 5 applicants, take first 5
   */
  private ensureFiveRows(applicants: DIEApplicantDto[]): DIEApplicantDto[] {
    const totalRowsNeeded = 5;
    const existingApplicants = applicants || [];

    // Take up to 5 existing applicants
    const existingRows = existingApplicants.slice(0, totalRowsNeeded);

    // If we have fewer than 5, add empty rows
    const rowsNeeded = totalRowsNeeded - existingRows.length;
    const emptyRows: DIEApplicantDto[] = [];

    for (let i = 0; i < rowsNeeded; i++) {
      emptyRows.push(this.createEmptyApplicant(existingRows.length + i + 1));
    }

    // Combine existing and empty rows
    const allRows = [...existingRows, ...emptyRows];

    // Process all rows
    return allRows.map((applicant, _index) => ({
      ...applicant,
      // Ensure visaType has a default
      visaType: applicant.visaType || "Employment",
      // Truncate long text for better table fit
      name: this.truncateForTable(applicant.name || "", 25),
      designation: this.truncateForTable(applicant.designation || "", 20),
      passportNumber: this.truncateForTable(applicant.passportNumber || "", 12),
      nationality: this.truncateForTable(applicant.nationality || "", 15),
      duration: this.truncateForTable(applicant.duration || "", 10),
    }));
  }

  /**
   * Prepare PDF data from DTO for single-page layout with exactly 5 rows
   */
  preparePDFData(
    visaApplicationId: string,
    dto: GenerateDIERequestDto,
  ): DIERequestPDFData {
    // Get current date for defaults
    const currentDate = new Date();
    const currentMonth = currentDate.toLocaleDateString("en-GB", {
      month: "long",
    });
    const currentYear = currentDate.getFullYear();

    // Ensure we always have exactly 5 rows in the table
    const applicants = this.ensureFiveRows(dto.applicants || []);

    // Auto-detect highlights for all rows
    const highlightedApplicants = this.autoDetectHighlights(applicants);

    return {
      visaApplicationId,
      dateOfIssue: this.formatDate(dto.dateOfIssue),
      referenceDate: dto.referenceDate
        ? this.formatReferenceDate(dto.referenceDate)
        : `${currentMonth} ${currentYear}`,
      referenceNumber: dto.referenceNumber || `CPEC/DIE/${currentYear}/001/RK`,
      referencePerson: dto.referencePerson || "Mr. Ruwan Karunarathne",
      referencePersonDesignation:
        dto.referencePersonDesignation || "Director Finance",
      numberOfEmployees: highlightedApplicants.length,
      companyName: dto.companyName || "Port City BPO (Pvt) Ltd",
      applicants: highlightedApplicants,
      signatoryName: dto.signatoryName || "Yudesh Gunaratne",
      signatoryDesignation:
        dto.signatoryDesignation || "Senior Manager - Human Resources",
      purposeOfRequest: dto.purposeOfRequest,
      additionalNotes: dto.additionalNotes,
      generatedBy: dto.generatedBy,
      generatedByName: dto.generatedByName,
      fileName: `die-request-${visaApplicationId}-${Date.now()}.pdf`,
      showHighlights: dto.showHighlights !== false,
      highlightColor: dto.highlightColor || "#ffff99",
    };
  }

  /**
   * Main method to generate DIE request PDF (single page with exactly 5 rows)
   */
  async generateDIERequest(
    applicationId: string,
    dto: GenerateDIERequestDto,
    userId?: string,
    userName?: string,
  ) {
    try {
      // 1. Add generated by info if not provided
      if (!dto.generatedBy && userId) dto.generatedBy = userId;
      if (!dto.generatedByName && userName) dto.generatedByName = userName;

      // 2. Prepare PDF data (always creates 5 rows)
      const pdfData = this.preparePDFData(applicationId, dto);

      // 3. Generate PDF buffer using PDF generator
      const pdfBuffer = await this.pdfGenerator.generatePDFBuffer(pdfData);

      return {
        buffer: pdfBuffer,
        fileName: pdfData.fileName,
        mimeType: "application/pdf",
        data: pdfData,
      };
    } catch (error) {
      console.error("Error in DIE request service:", error);
      throw error;
    }
  }

  /**
   * Generate sample DIE request for testing with exactly 5 rows
   */
  async generateSampleDIERequest() {
    const sampleData: GenerateDIERequestDto = {
      dateOfIssue: "2025-09-15",
      referenceDate: "2025-09-10",
      referenceNumber: "CPEC/DIE/2025/1234/RK",
      referencePerson: "Mr. Ruwan Karunarathne",
      referencePersonDesignation: "Director Finance",
      companyName: "Port City BPO (Pvt) Ltd",
      signatoryName: "Yudesh Gunaratne",
      signatoryDesignation: "Senior Manager - Human Resources",
      showHighlights: true,
      highlightColor: "#ffff99",
      applicants: [
        {
          name: "[Full Name]",
          designation: "[Designation]",
          passportNumber: "[Passport Number]",
          nationality: "[Nationality]",
          visaType: "Employment",
          duration: "Employment Term",
        },
        {
          name: "John Michael Smith",
          designation: "Senior Software Engineer",
          passportNumber: "A12345678",
          nationality: "British",
          visaType: "Employment",
          duration: "2 Years",
        },
        // Only 2 provided, service will add 3 empty rows to make total 5
      ],
      additionalNotes:
        "Empty rows are highlighted for completion. Please fill in all highlighted fields before submission.",
      generatedByName: "HR Department",
    };

    return this.generateDIERequest(
      "SAMPLE-DIE-001",
      sampleData,
      "hr-user",
      "HR Department",
    );
  }

  /**
   * Generate minimal DIE request with just required fields
   */
  async generateMinimalDIERequest(
    applicationId: string,
    applicants: DIEApplicantDto[],
  ) {
    const minimalData: GenerateDIERequestDto = {
      applicants,
      // All other fields will use defaults
    };

    return this.generateDIERequest(applicationId, minimalData);
  }

  /**
   * Generate empty DIE request form with all 5 rows empty
   */
  async generateEmptyDIERequestForm(applicationId: string) {
    const emptyFormData: GenerateDIERequestDto = {
      // No applicants provided - service will create 5 empty rows
      applicants: [],
      showHighlights: true,
      highlightColor: "#ffff99",
      additionalNotes:
        "Please fill in all highlighted fields. All 5 rows are provided for multiple applicants.",
    };

    return this.generateDIERequest(applicationId, emptyFormData);
  }
}

export const dieRequestService = new DIERequestService();
