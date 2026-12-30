// src/modules/visa/dtos/recommendationLetter.dto.ts
export interface GenerateRecommendationLetterDto {
  visaApplicationId: string;

  // Main Applicant Details
  mainApplicant: {
    fullName: string;
    passportNo: string;
    dateOfBirth: string; // ISO format: "1990-01-15"
    nationality: string;
    gender: "Male" | "Female" | "Other";
    mobile: string;
    email: string;
  };

  // Dependents (if any)
  dependents?: Array<{
    fullName: string;
    passportNo: string;
    relationship: string;
    dateOfBirth?: string;
  }>;

  // Visa Category
  visaCategory:
    | "Investor"
    | "Business"
    | "Employee"
    | "Colombo Port City – Property Lessee";

  // Requested Duration
  requestedDuration: string; // e.g., "2 Years"

  // Authorized Person (optional)
  authorizedPerson?: {
    name: string;
    address: string;
    mobile: string;
    landline?: string;
    email: string;
  };

  // Additional Info
  purposeOfStay?: string;
  companyName?: string;
  investmentAmount?: number;
  propertyDetails?: string;
  jobTitle?: string;

  // Approval Info
  generatedBy?: string;
  generatedByName?: string;
}

export interface RecommendationLetterPDFData {
  visaApplicationId: string;
  mainApplicant: {
    fullName: string;
    passportNo: string;
    dateOfBirth: string;
    nationality: string;
    gender: string;
    mobile: string;
    email: string;
  };
  dependents?: Array<{
    fullName: string;
    passportNo: string;
    relationship: string;
    dateOfBirth?: string;
  }>;
  visaCategory: string;
  requestedDuration: string;
  authorizedPerson?: {
    name: string;
    address: string;
    mobile: string;
    landline?: string;
    email: string;
  };
  purposeOfStay?: string;
  companyName?: string;
  investmentAmount?: number;
  propertyDetails?: string;
  jobTitle?: string;
  generatedBy?: string;
  generatedByName?: string;
  fileName: string;
}
