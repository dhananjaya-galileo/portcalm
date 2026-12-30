// src/modules/visa/dtos/offerLetter.dto.ts
export interface GenerateOfferLetterDto {
  employeeName: string;
  position: string;
  startDate: string; // ISO format: "2025-12-01"
  monthlySalary: number;
  currency?: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  country?: string;
  contractType?: string;
  approvedByName?: string;
  approvedByPosition?: string;
  signatureBuffer?: Buffer;
}

export interface OfferLetterPDFData {
  visaApplicationId: string;
  employeeName: string;
  position: string;
  startDate: string;
  monthlySalary: number;
  currency: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  country: string;
  contractType: string;
  approvedByName: string;
  approvedByPosition: string;
  fileName: string;
}

export interface OfferLetterResponse {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  data: OfferLetterPDFData;
}
