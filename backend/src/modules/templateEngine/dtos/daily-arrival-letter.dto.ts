export interface DailyArrivalLetterApplicantDto {
  no: number;
  fullName: string;
  passportNumber: string;
  nationality: string;
  designation: string;
  flightNumber: string;
  arrivalTime: string;
}

export interface DailyArrivalLetterPdfData {
  letterDate: string; // e.g. "12th October 2026"
  arrivalDate: string; // e.g. "12th October 2026"
  controllerGeneralAddress?: string;
  applicants: DailyArrivalLetterApplicantDto[];
  hrHotline?: string;
  gmName?: string;
  gmTitle?: string;
  gmPhone?: string;
  visaOpsContact?: string;
  ccLine?: string;
  signatureBuffer?: Buffer | null;
  signatureUrl?: string | null;
}

