// candidate.dto.ts
// Data Transfer Objects for Employee Onboarding System

export enum Gender {
  MALE = "MALE",
  FEMALE = "FEMALE",
  OTHER = "OTHER",
}

export enum MaritalStatus {
  SINGLE = "SINGLE",
  MARRIED = "MARRIED",
  DIVORCED = "DIVORCED",
}

export enum Religion {
  BUDDHISM = "BUDDHISM",
  HINDUISM = "HINDUISM",
  ISLAM = "ISLAM",
  CHRISTIANITY = "CHRISTIANITY",
  OTHER = "OTHER",
}

export enum EmploymentType {
  PERMANENT = "PERMANENT",
  CONTRACT = "CONTRACT",
  TEMPORARY = "TEMPORARY",
  INTERN = "INTERN",
}

export enum ResidencyType {
  LOCAL = "LOCAL",
  EXPAT = "EXPAT",
}

export enum ProficiencyLevel {
  EXCELLENT = "EXCELLENT",
  GOOD = "GOOD",
  FAIR = "FAIR",
  POOR = "POOR",
  NONE = "NONE",
}

export enum SkillLevel {
  VERY_GOOD = "VERY_GOOD",
  GOOD = "GOOD",
  FAIR = "FAIR",
}

export enum LandingEndorsementType {
  FIRST_ISSUANCE = "FIRST_ISSUANCE",
  REAPPLY = "REAPPLY",
}

export enum HealthCheckStatus {
  PENDING = "PENDING",
  COMPLETED = "COMPLETED",
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
}

export enum ResidenceVisaApplicationType {
  FIRST_ISSUANCE = "FIRST_ISSUANCE",
  EXTENSION = "EXTENSION",
}

export enum EducationLevel {
  PRIMARY = "PRIMARY",
  SECONDARY = "SECONDARY",
  ADVANCED_LEVEL = "ADVANCED_LEVEL",
  ADVANCE_LEVEL = "ADVANCE_LEVEL",
  HIGHER_EDUCATION = "HIGHER_EDUCATION",
  HIGHER = "HIGHER",
  PROFESSIONAL = "PROFESSIONAL",
}

export enum EntryType {
  LE = "LE",
  ENTRY_VISA = "ENTRY_VISA",
  POEA = "POEA",
}

export enum RelationWithCandidate {
  SELF = "SELF",
  SPOUSE = "SPOUSE",
  CHILDREN = "CHILDREN",
  DEPENDENT = "DEPENDENT",
}

// Previous Passport DTO
export interface PreviousPassportDto {
  passportNumber: string;
  dateIssued: Date | string;
  dateExpiry: Date | string;
  placeIssued: string;
}

// Previous Residence Visa DTO
export interface PreviousResidenceVisaDto {
  visaNumber: string;
  issuedDate: Date | string;
  expiryDate: Date | string;
}

// Employment Visa Reference DTO
export interface EmploymentVisaReferenceDto {
  countryOfEmployment: string;
  visaReferenceNumber: string;
}

// Visa & Immigration DTO
export interface VisaImmigrationDto {
  id?: string;
  relationWithCandidate?: RelationWithCandidate;
  departureCountry?: string;
  /** Embassy for the DIE Request Letter (PP-1373). Omitted = leave unchanged; null = clear. */
  embassyId?: string | null;
  gender?: Gender;
  dateOfBirth?: Date | string;
  passportNumber: string;
  passportPlaceIssued: string;
  passportDateIssued: Date | string;
  passportDateExpiry: Date | string;
  passportNationality: string;
  passportFullName: string;
  passportComments: string;
  naturalizationDate?: Date | string;
  naturalizationPlace?: string;
  formerNationality?: string;
  applicantHeight?: number;
  identificationMarks?: string;
  landingEndorsementType?: LandingEndorsementType;
  landingEndorsementIssuedDate?: Date | string;
  landingEndorsementReissuedDate?: Date | string;
  entryVisaIssuedDate?: Date | string;
  entryVisaReissuedDate?: Date | string;
  poeaClearanceDate?: Date | string;
  arrivalDateToSriLanka?: Date | string;
  healthCheckAppointment?: Date | string;
  healthCheckResultStatus?: HealthCheckStatus;
  residenceVisaApplicationType?: ResidenceVisaApplicationType;
  residenceVisaIssuedDate?: Date | string;
  residenceVisaValidityPeriod?: string;
  residenceVisaExpiryDate?: Date | string;
  residenceVisaNumber?: string;
  previousPassports?: PreviousPassportDto[];
  previousResidenceVisas?: PreviousResidenceVisaDto[];
  employmentVisaReferences?: EmploymentVisaReferenceDto[];
}

// Emergency Contact DTO
export interface EmergencyContactDto {
  emergencyContactName?: string;
  contactPersonName?: string;
  emergencyRelationship?: string;
  relationship?: string;
  emergencyAddress?: string;
  address?: string;
  emergencyEmail?: string;
  emailAddress?: string;
  emergencyOfficeNo?: string;
  officeNumber?: string;
  emergencyMobileNo?: string;
  mobileNumber?: string;
}

// Language Skill DTO
export interface LanguageSkillDto {
  language: string;
  speak?: SkillLevel;
  speakLevel?: ProficiencyLevel;
  read?: SkillLevel;
  readLevel?: ProficiencyLevel;
  write?: SkillLevel;
  writeLevel?: ProficiencyLevel;
}

// Computer Skill DTO
export interface ComputerSkillDto {
  skillName: string;
  proficiency: SkillLevel;
}

// Employment History DTO
export interface EmploymentHistoryDto {
  companyName: string;
  headSupervisor?: string;
  employmentFrom: Date | string;
  employmentTo?: Date | string;
  telephoneNumber?: string;
  positionHeld: string;
  salaryDrawn?: string;
  reasonForLeaving?: string;
}

// Previous Employment DTO
export interface PreviousEmploymentDto {
  companyName: string;
  employmentPeriod: string;
  reasonOfLeaving?: string;
}

// Education Record DTO
export interface EducationRecordDto {
  educationLevel: EducationLevel;
  institution: string;
  yearFrom: string;
  yearTo?: string;
  qualification?: string;
  remarks?: string;
}

// Education DTO
export interface EducationDto {
  educationType: EducationLevel;
  institution: string;
  yearFrom: Date | string;
  yearTo?: Date | string;
}

// Health Declaration DTO
export interface HealthDeclarationDto {
  hasPhysicalDisability: boolean;
  physicalDisabilityDetails?: string;
  hasMajorIllness: boolean;
  majorIllnessDetails?: string;
}

// Personal Reference DTO
export interface PersonalReferenceDto {
  name: string;
  designation: string;
  contactNo: string;
  emailAddress?: string;
  isFormerEmployer?: boolean;
}

// Reference DTO
export interface ReferenceDto {
  name: string;
  designation: string;
  contactNo: string;
  emailAddress?: string;
}

// Employee Connection DTO
export interface EmployeeConnectionDto {
  employeeName: string;
  employeeNIC: string;
  relationship: string;
}

// Previous Employment PCBPO DTO
export interface PreviousEmploymentPCBPODto {
  dateOfAppointment: Date | string;
  position: string;
  division: string;
}

// Document DTO
export interface DocumentDto {
  documentType: string;
  fileName: string;
  fileKey: string;
  fileSize?: number;
  mimeType?: string;
  notes?: string;
}

// Main Candidate DTO
export interface CreateCandidateDto {
  // Rejoin (optional — only present when ER is rejoining an existing employee)
  rejoin?: RejoinMetaDto;

  employeeId: string;
  employeeNo: string;
  hrNo: string;

  // Position & Application Info
  positionAppliedFor: string;
  howDidYouHear?: string;

  // Personal Information
  fullName: string;
  nameWithInitials: string;
  calledName: string;
  dateOfBirth: Date | string;
  placeOfBirth: string;
  gender: Gender;
  maritalStatus: MaritalStatus;
  religion: Religion;
  otherReligion?: string;
  nationality: string;

  // Identification
  nicOrPassport: string;
  isPassport?: boolean;
  nicPassportSelection?: "nic" | "passport";
  tinNumber: string | undefined;

  // Contact Information
  contactNumber: string;
  email: string;
  permanentAddress: string;
  residentialAddress: string;
  countryOfResidence: string;
  province: string;

  // Residency
  isExpat?: boolean;
  entryType?: EntryType;

  // Employment Details
  divisionCode: string;
  subdivisionCode?: string;
  departmentId: string;
  designationId: string;
  grade: string;
  employmentType: EmploymentType;
  commencementDate: Date | string;
  contractEndDate: Date | string;
  probationPeriod: string;
  shiftTime: string;
  workLocation: string;
  workEmail?: string;

  // Compensation & Payroll
  basicSalary: string;
  // appointmentBasicSalary: string;
  // allowance: string;
  allowances?: CandidateAllowanceDto[];
  epfEtfDeduction: string;
  otherAllowance: string;
  currencyType: string;

  // Bank Details
  bankName: string;
  salaryBankAccount: string;
  bankAccountNumber: string;
  accountHolderName: string;
  bankAccountHolderName: string;
  bankBranch: string;
  bankCode?: string;
  branchCode: string;
  swiftCode: string;

  // Current Employment
  currentCompanyName?: string;
  currentHeadOrSupervisor?: string;
  currentEmploymentPeriod?: string;
  currentTelephoneNumber?: string;
  currentPositionHeld?: string;
  currentSalaryDrawn?: string;
  currentReasonOfLeaving?: string;

  // Health Information
  physicalDisability: string;
  majorIllnesses: string;

  // Previous PCB Employment
  pcbDateOfAppointment?: Date | string;
  pcbPosition?: string;
  pcbDivision?: string;

  // Document Flags
  policeClearanceCertificate?: boolean;
  nicOrPassportDoc?: boolean;

  // Dates (set during/after onboarding workflow)
  poeaClearanceDate?: Date | string;
  joiningDate?: Date | string;

  // Nested Relations
  visaImmigration?: VisaImmigrationDto[];
  emergencyContacts?: EmergencyContactDto[];
  languageSkills?: LanguageSkillDto[];
  computerSkills?: ComputerSkillDto[];
  // employmentHistory?: EmploymentHistoryDto[];
  previousEmployments?: PreviousEmploymentDto[];
  // educationRecords?: EducationRecordDto[];
  educations?: EducationDto[];
  // healthDeclaration?: HealthDeclarationDto;
  // references?: ReferenceDto[];
  personalReferences?: PersonalReferenceDto[];
  // previousEmploymentPCB?: PreviousEmploymentPCBPODto;
  // connections?: EmployeeConnectionDto[];
  documents?: DocumentDto[];
  variablePays?: CandidateVariablePayDto[];

  /** Server-side onboarding draft to merge saved documents on submit */
  draftId?: string;
  /** When set, only draft documents for this bulk Excel row are applied */
  bulkRowNumber?: number;
}

// Rejoin fields — sent by Division ER when the employee already exists
export interface RejoinMetaDto {
  proceedDespiteExisting: boolean;   // ER confirmed the alert
  serviceYearsInPrevious: number;    // 1 = HRBP required, >1 = no HRBP
  previousSubdivisionCode: string;   // previous subdivision of the employee
  linkedEmployeeId: string;          // Employee.id from the existing record
}

export interface UpdateCandidateDto extends Partial<CreateCandidateDto> {
  employeeId?: string;
  employeeNo?: string;
  hrNo?: string;
  requestNumber?: string;
  leOrEntryVisaIssued?: boolean;
}

// export interface CandidateResponseDto extends CreateCandidateDto {
//   id: string;
//   employeeId?: string;
//   employeeNo?: string;
//   hrNo?: string;
//   createdAt: Date;
//   updatedAt: Date;
// }

export interface CandidateAllowanceDto {
  allowanceType: string; // e.g., "CONVEYANCE", "ATTENDANCE", etc.
  amount: string;
  currencyType?: string;
}

export enum VariablePayType {
  INCENTIVE = "INCENTIVE",
  ATTENDANCE = "ATTENDANCE",
  CS_BONUS = "CS_BONUS",
  POSITION_BONUS = "POSITION_BONUS",
}

export interface CandidateVariablePayDto {
  variableType: VariablePayType;
  amount: string;
  currencyType?: string;
}
