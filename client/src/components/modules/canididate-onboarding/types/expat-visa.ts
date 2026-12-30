// types/expat-visa.ts

import { FieldErrors, UseFormRegister, UseFormSetValue, UseFormWatch } from "react-hook-form";

// Enums
export enum LandingEndorsementType {
  FIRST_ISSUANCE = "FIRST_ISSUANCE",
  REAPPLY = "REAPPLY"
}

export enum HealthCheckStatus {
  PENDING = "PENDING",
  COMPLETED = "COMPLETED",
  APPROVED = "APPROVED",
  REJECTED = "REJECTED"
}

export enum ResidenceVisaApplicationType {
  FIRST_ISSUANCE = "FIRST_ISSUANCE",
  EXTENSION = "EXTENSION"
}

export enum EntryType {
  LE = "LE",
  ENTRY_VISA = "ENTRY_VISA",
  POEA = "POEA"
}

export enum AdditionalVisaInfoType {
  LANDING_ENDORSEMENT = "LANDING_ENDORSEMENT",
  ENTRY_VISA = "ENTRY_VISA",
  POEA = "POEA",
  NONE = "NONE"
}

export enum RelationWithCandidate {
  SELF = "SELF",
  SPOUSE = "SPOUSE",
  CHILDREN = "CHILDREN",
  DEPENDENT = "DEPENDENT"
}

// Interfaces
export interface PreviousPassport {
  passportNumber: string;
  dateIssued: string;
  dateExpiry: string;
  placeIssued: string;
}

export interface PreviousVisa {
  visaNumber: string;
  issuedDate: string;
  expiryDate: string;
}

export interface VisaData {
  // Passport Information
  passportNumber: string;
  passportPlaceIssued: string;
  passportDateIssued: string;
  passportDateExpiry: string;
  passportNationality: string;
  passportFullName: string;
  passportComments: string;
  
  // Naturalization
  naturalizationDate: string;
  naturalizationPlace: string;
  formerNationality: string;
  
  // Physical Details
  applicantHeight: number;
  identificationMarks: string;
  
  // Landing Endorsement
  landingEndorsementType: LandingEndorsementType | string;
  landingEndorsementIssuedDate: string;
  landingEndorsementReissuedDate: string;
  
  // Entry Visa
  entryVisaIssuedDate: string;
  entryVisaReissuedDate: string;
  
  // POEA
  poeaClearanceDate: string;
  arrivalDateToSriLanka: string;
  
  // Health Check
  healthCheckAppointment: string;
  healthCheckResultStatus: HealthCheckStatus | string;
  
  // Residence Visa
  residenceVisaApplicationType: ResidenceVisaApplicationType | string;
  residenceVisaIssuedDate: string;
  residenceVisaValidityPeriod: string;
  residenceVisaExpiryDate: string;
  residenceVisaNumber: string;
  
  // Entry Type
  entryType: EntryType | string;
  
  // Additional Info
  selectedAdditionalVisaType: AdditionalVisaInfoType | string;
  relation: RelationWithCandidate;
  
  // Historical Data
  previousPassports: PreviousPassport[];
  previousResidenceVisas: PreviousVisa[];
}

export interface FamilyMember {
  id: string;
  relation: RelationWithCandidate;
  fullName: string;
  visaData: VisaData;
}

export interface ExpatVisaFormData {
  // Main applicant data
  visaData: VisaData;
  // Family members
  familyMembers: FamilyMember[];
  // Active member ID for UI state
  activeMemberId?: string;
}

export interface ExpatVisaFormProps {
  isVisible: boolean;
  register: UseFormRegister<any>;
  errors: FieldErrors<any>;
  setValue: UseFormSetValue<any>;
  watch: UseFormWatch<any>;
  formData?: ExpatVisaFormData;
}