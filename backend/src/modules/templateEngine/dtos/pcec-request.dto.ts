export interface DependentDto {
  name: string;
  relationship: string;
  passportNumber: string;
  visaType: string;
  duration: string;
}

export interface MainApplicantDto {
  name: string;
  designation: string;
  passportNumber: string;
  duration: string;
}

export interface GeneratePCECRequestDto {
  date?: string;
  mainApplicant: MainApplicantDto;
  dependents: DependentDto[];

  requestNumber?: string;
  visaCategory?: string;
  gazetteReference?: string;

  companyName?: string;
  ceoName?: string;
  ceoDesignation?: string;

  purposeOfRequest?: string;
  additionalNotes?: string;

  signatureUrl?: string; // ✅ NEW

  generatedBy?: string;
  generatedByName?: string;
  fileName?: string;
}

export interface PCECRequestPDFData {
  visaApplicationId: string;
  date: string;
  mainApplicant: MainApplicantDto;
  dependents: DependentDto[];

  requestNumber?: string;
  visaCategory?: string;
  gazetteReference?: string;

  companyName: string;
  ceoName: string;
  ceoDesignation: string;

  signatureUrl?: string; // ✅ NEW

  purposeOfRequest?: string;
  additionalNotes?: string;

  generatedBy?: string;
  generatedByName?: string;
  fileName: string;
}
