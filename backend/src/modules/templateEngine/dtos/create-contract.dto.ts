export interface ContractData {
  candidateId?: string;

  // Personal Information
  fullName: string;
  address: string;
  gender: "MALE" | "FEMALE" | "OTHER";
  nicNumber: string;

  // Employment Details
  joinDate: string;
  designation: string;
  mainDivision: string;
  workLocation: string;

  // Contract Period
  employmentTermPeriod: number; // in months
  contractEndDate: string;

  // Probation
  probationPeriod: number; // 3 or 6 months

  // Salary
  salaryAmount: number;
  salaryInWords?: string;

  // Working Hours
  workingHours: string;
  shifts: string;

  // Optional Signature
  signatureImage?: string; // Base64 encoded signature image
  signatureDate?: string; // Date when signed (if available)
}

export interface ContractResponse {
  buffer: Buffer;
  fileName: string;
  candidateName: string;
  mimeType: string;
}
