// src/modules/visa/dtos/die-request.dto.ts

export interface DIEApplicantDto {
  name: string;
  designation: string;
  passportNumber: string;
  nationality: string;
  visaType?: string;
  duration: string;
  highlightName?: boolean;
  highlightDesignation?: boolean;
  highlightPassport?: boolean;
  highlightNationality?: boolean;
  highlightVisaType?: boolean;
  highlightDuration?: boolean;
}

export interface GenerateDIERequestDto {
  // Date for the letter
  dateOfIssue?: string;

  // Reference Information
  referenceDate?: string;
  referenceNumber?: string;
  referencePerson?: string;
  referencePersonDesignation?: string;

  // Letter Content
  numberOfEmployees?: number;
  companyName?: string;

  // Applicants List
  applicants: DIEApplicantDto[];

  // Signatory Information
  signatoryName?: string;
  signatoryDesignation?: string;

  // Additional Information
  purposeOfRequest?: string;
  additionalNotes?: string;

  // Approval Information
  generatedBy?: string;
  generatedByName?: string;
  fileName?: string;

  // Styling Options
  showHighlights?: boolean;
  highlightColor?: string;
}

export interface DIERequestPDFData {
  visaApplicationId: string;
  dateOfIssue: string;
  referenceDate: string;
  referenceNumber: string;
  referencePerson: string;
  referencePersonDesignation: string;
  numberOfEmployees: number;
  companyName: string;
  applicants: DIEApplicantDto[];
  signatoryName: string;
  signatoryDesignation: string;
  purposeOfRequest?: string;
  additionalNotes?: string;
  generatedBy?: string;
  generatedByName?: string;
  fileName: string;
  showHighlights?: boolean;
  highlightColor?: string;
}
