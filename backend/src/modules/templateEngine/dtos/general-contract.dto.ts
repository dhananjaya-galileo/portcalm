// src/modules/visa/dtos/general-contract.dto.ts

export interface EmployeeDetailsDto {
  name: string;
  prefix?: string;
  residentialAddressLine1: string;
  residentialAddressLine2?: string;
  position: string;
  department: string;
  level: "Junior" | "Mid" | "Senior";
  designation: string;
  employeeId?: string;
  dateOfCommencement: string;
  dateOfExpiry: string;
  probationPeriod: number;
  salary: number;
  salaryInWords: string;
  epfNumber?: string;
  etfNumber?: string;
  nicNumber?: string;
}

export interface ContractTermsDto {
  mainDivision: string;
  workStation?: string;
  workingHours?: {
    shift1: string;
    shift2: string;
    shift3: string;
  };
  annualLeave?: string;
  casualLeave?: string;
  noticePeriod?: string;
  supervisorName?: string;
  supervisorDesignation?: string;
  hrContactName?: string;
  hrContactDesignation?: string;
  authorizedPersonName?: string;
  authorizedPersonDesignation?: string;
}

export interface JobDescriptionDto {
  department: string;
  level: string;
  designation: string;
  jobSummary: string;
  keyResponsibilities: string[];
  skillsAndCompetencies: string[];
  qualifications: string[];
  experience: string;
  otherRequirements: string[];
}

export interface GenerateGeneralContractDto {
  // Employee Details
  employee: EmployeeDetailsDto;

  // Contract Terms
  terms: ContractTermsDto;

  // Job Description
  jobDescription?: JobDescriptionDto;

  // Company Information
  companyName?: string;
  companyAddress?: string;

  // Additional Information
  includeJobDescription?: boolean;
  confidential?: boolean;
  contractVersion?: string;

  // Approval Information
  generatedBy?: string;
  generatedByName?: string;
  fileName?: string;
}

export interface GeneralContractPDFData {
  visaApplicationId: string;
  dateOfIssue: string;
  employee: EmployeeDetailsDto;
  terms: ContractTermsDto;
  jobDescription?: JobDescriptionDto;
  companyName: string;
  companyAddress: string;
  includeJobDescription: boolean;
  confidential: boolean;
  contractVersion: string;
  generatedBy?: string;
  generatedByName?: string;
  fileName: string;
}
