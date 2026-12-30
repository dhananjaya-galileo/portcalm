// types/candidate-onboarding-form.ts

export enum RelationWithCandidate {
  SELF = "SELF",
  SPOUSE = "SPOUSE",
  CHILDREN = "CHILDREN",
  DEPENDENT = "DEPENDENT",
}

export enum EntryTypeEnum {
  LE = "LE",
  ENTRY_VISA = "ENTRY_VISA",
  POEA = "POEA",
  NONE = "NONE",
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

export enum Gender {
  MALE = "MALE",
  FEMALE = "FEMALE",
  OTHER = "OTHER",
}

export enum MaritalStatus {
  SINGLE = "SINGLE",
  MARRIED = "MARRIED",
  DIVORCED = "DIVORCED",
  WIDOWED = "WIDOWED",
}

export enum EmployeeType {
  EXPAT = "Expat",
  LOCAL = "Local",
}

export enum Religion {
  BUDDHISM = "BUDDHISM",
  HINDUISM = "HINDUISM",
  ISLAM = "ISLAM",
  CHRISTIANITY = "CHRISTIANITY",
  OTHER = "OTHER",
}
export type DocumentType =
  | "PASSPORT"
  | "VISA"
  | "DEGREE"
  | "POLICE_CLEARANCE"
  | "CONTRACT"
  | "NIC"
  | "CV"
  | "MARRIAGE_CERTIFICATE"
  | "BIRTH_CERTIFICATE"
  | "AFFIDAVIT"
  | "BIO_DATA"
  | "PASSPORT_OR_NIC"
  | "PROFILE_PHOTO"
  | "PASSPORT_PHOTO"
  | "PASSPORT_PAGES"
  | "PASSPORT_SPOUSE"
  | "PASSPORT_SPOUSE_PAGES"
  | "PASSPORT_CHILD"
  | "PASSPORT_CHILD_PAGES"
  | "PASSPORT_DEPENDENT"
  | "PASSPORT_DEPENDENT_PAGES"
  | "POLICE_CLEARANCE_SPOUSE"
  | "POLICE_CLEARANCE_CHILD"
  | "POLICE_CLEARANCE_DEPENDENT"
  | "TB_CERTIFICATE"
  | "HIV_CERTIFICATE"
  | "OTHER_DOCUMENT"
  | "SERVICE_LETTER"
  | "BANK_STATEMENT"
  | "BANK_PASSBOOK";

export interface Document {
  documentType: DocumentType;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
  notes?: string;
  fileObject?: File;
  relationWithCandidate?: RelationWithCandidate;
  memberName?: string;
  draftDocumentId?: string;
  savedOnServer?: boolean;
}

export interface PreviousEmployment {
  companyName: string;
  employmentPeriod: string;
  reasonOfLeaving: string;
}

export interface PreviousPassport {
  passportNumber: string;
  dateIssued: string;
  dateExpiry: string;
  placeIssued: string;
}

export interface PreviousResidenceVisa {
  visaNumber: string;
  issuedDate: string;
  expiryDate: string;
}

export interface VisaImmigrationItem {
  relationWithCandidate: RelationWithCandidate;
  entryType?: EntryTypeEnum;

  // Passport Details
  passportNumber: string;
  passportPlaceIssued: string;
  passportDateIssued: string;
  passportDateExpiry: string;
  passportNationality: string;
  passportFullName: string;
  passportComments?: string;
  gender?: string;
  dateOfBirth?: string;

  // Naturalization
  naturalizationDate?: string;
  naturalizationPlace?: string;
  formerNationality?: string;

  // Physical Details
  applicantHeight?: number;
  identificationMarks?: string;

  // Landing Endorsement (for LE entry type)
  landingEndorsementType?: string;
  landingEndorsementIssuedDate?: string;
  landingEndorsementReissuedDate?: string;

  // Entry Visa (for ENTRY_VISA entry type)
  entryVisaIssuedDate?: string;
  entryVisaReissuedDate?: string;

  // POEA (for POEA entry type)
  poeaClearanceDate?: string;
  arrivalDateToSriLanka?: string;

  // Health Check
  healthCheckAppointment?: string;
  healthCheckResultStatus?: HealthCheckStatus | string;

  // Residence Visa
  residenceVisaApplicationType?: ResidenceVisaApplicationType | string;
  residenceVisaIssuedDate?: string;
  residenceVisaValidityPeriod?: string;
  residenceVisaExpiryDate?: string;
  residenceVisaNumber?: string;

  // Previous Passports
  previousPassports?: PreviousPassport[];

  // Previous Residence Visas
  previousResidenceVisas?: PreviousResidenceVisa[];

  // Additional fields for form handling
  id?: string;
  candidateId?: string;
  fullName?: string;
  selectedAdditionalVisaType?: string;
}

export interface EmploymentHistoryItem {
  companyName: string;
  supervisor: string;
  periodOfEmployment: string;
  contactNumber: string;
  positionHeld: string;
  reasonForLeaving: string;
  salary: number;
}

export interface EmergencyContact {
  name: string;
  relationship: string;
  address: string;
  email: string;
  mobile: string;
  officeNumber?: string;
}

export interface LanguageSkill {
  language: string;
  speak: string;
  speakLevel: string;
  read: string;
  readLevel: string;
  write: string;
  writeLevel: string;
}

export interface ComputerSkill {
  skillName: string;
  proficiency: "VERY_GOOD" | "GOOD" | "FAIR";
}

export interface Education {
  educationType: string;
  institution: string;
  yearFrom: string;
  yearTo: string;
}

export type EmployeeOnboardingForm = {
  /* Personal */
  fullName: string;
  nameWithInitials: string;
  calledName: string;
  nicOrPassport: string;
  nicPassportSelection?: "nic" | "passport" | "";
  permanentAddress: string;
  residentialAddress: string;
  dateOfBirth: string;
  placeOfBirth: string;
  gender: string;
  tinNumber: string;
  countryCode: string;
  phoneNumber: string;
  maritalStatus: string;
  province: string;
  nationality: string;
  email: string;
  countryOfResidence: string;
  employeeType: EmployeeType | "Expat" | "Local";
  profilePhoto?: FileList;
  countryOfCompany: string;
  passportPhoto: File | null;
  religion?: string;
  otherReligion?: string;

  /* Employment */
  divisionCode: string;
  subdivisionCode: string;
  employeeId: string;
  employeeNo: string;
  hrNo: string;
  designation: string;
  designationId?: string;
  departmentId?: string;
  grade: string;
  employmentType: string;
  commencementDate: string;
  contractEndDate: string;
  probationPeriod: string;
  shiftTime: string;
  workLocation: string;
  department: string;

  personalReferences?: any[];

  /* Compensation */
  basicSalary: number | string;
  allowanceType?: string;
  allowance: number | string;
  epfEtfDeduction: number | string;
  otherAllowance: number | string;
  currencyType: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  bankBranch: string;
  branchCode: string;
  bankCode?: string;
  swiftCode: string;

   allowanceTypes?: {
    CONVEYANCE?: boolean;
    ATTENDANCE?: boolean;
    NIGHT_SHIFT?: boolean;
    LANGUAGE?: boolean;
  };
  allowanceAmounts?: {
    CONVEYANCE?: string;
    ATTENDANCE?: string;
    NIGHT_SHIFT?: string;
    LANGUAGE?: string;
  };
  
  appointmentBasicSalary: string | number;

  previousEmployments: PreviousEmployment[];

  visaImmigration?: VisaImmigrationItem[];

  // Employment History
  employmentHistory?: EmploymentHistoryItem[];

  // Emergency Contact Details
  emergencyContacts?: EmergencyContact[];

  languageSkills?: LanguageSkill[];

  computerSkills?: ComputerSkill[];

  educations?: Education[];

  // Health Information
  physicalDisability?: string;
  physicalDisabilityDetails?: string;
  majorIllnesses?: string;
  majorIllnessesDetails?: string;

  // Documents
  documents?: Document[];

  workEmail?: string;
  personalEmail?: string;
  emergencyPhoneNumber?: string;
  positionAppliedFor?: string;
  spouseName?: string;
};

export interface EmergencyContactPayload {
  contactPersonName: string;
  relationship: string;
  address?: string;
  emailAddress?: string;
  officeNumber?: string;
  mobileNumber?: string;
}

export interface LanguageSkillPayload {
  language: string;
  speak: string;
  read: string;
  write: string;
  speakLevel?: string;
  readLevel?: string;
  writeLevel?: string;
}

export interface ComputerSkillPayload {
  skillName: string;
  proficiency: string;
}

export interface EmploymentHistoryPayload {
  companyName: string;
  headSupervisor?: string;
  employmentFrom?: string;
  employmentTo?: string;
  telephoneNumber?: string;
  positionHeld?: string;
  salaryDrawn?: number;
  reasonForLeaving?: string;
}

export interface EducationPayload {
  educationType: string;
  institution: string;
  yearFrom: string;
  yearTo: string;
}

export type CandidateOnboardingPayload = {
  employeeId: string;
  employeeNo: string;
  hrNo: string;

  fullName: string;
  nameWithInitials?: string;
  preferredName?: string;

  dateOfBirth: string;
  placeOfBirth?: string;
  gender: Gender | string;
  maritalStatus?: MaritalStatus | string;
  nationality: string;

  nicOrPassport: string;
  tinNumber?: string;

  contactNumber: string;
  email: string;

  permanentAddress?: string;
  residentialAddress?: string;
  countryOfResidence?: string;
  province?: string;
  provinceOrState?: string;

  isExpat: boolean;
  residencyType: "LOCAL" | "EXPAT";

  designation: string;
  designationId?: string;
  departmentId?: string;
  divisionCode: string;
  subdivisionCode: string;

  employmentType: string;
  commencementDate: string;
  contractEndDate?: string;
  probationPeriod?: string;
  shiftTime?: string;
  workLocation?: string;
  department?: string;
  grade?: string;

  basicSalary?: number;
  allowanceType?: string;
  allowance?: number;
  epfEtfDeduction?: number;
  otherAllowance?: number;
  currencyType?: string;

  bankName?: string;
  bankAccountNumber?: string;
  accountHolderName?: string;
  bankBranch?: string;
  branchCode?: string;
  bankCode?: string;
  swiftCode?: string;

  emergencyContacts?: EmergencyContactPayload[];

  languageSkills?: LanguageSkillPayload[];

  computerSkills?: ComputerSkillPayload[];

  employmentHistory?: EmploymentHistoryPayload[];

  educations?: EducationPayload[];

  // Visa and Immigration
  entryType?: EntryTypeEnum | string;
  visaImmigration?: VisaImmigrationItem[];

  // Health Information
  physicalDisability?: string;
  physicalDisabilityDetails?: string;
  majorIllnesses?: string;
  majorIllnessesDetails?: string;

  // File upload fields (for API)
  passport?: File;
  nic?: File;
  policeClearance?: File;
  cv?: File;
  bioData?: File;
  marriageCertificate?: File;
  birthCertificate?: File;
  affidavit?: File;
  passportPhoto?: File;

  // Additional fields
  countryOfCompany?: string;
  religion?: string;
  otherReligion?: string;
  phoneNumber?: string;
};

// Helper types for form components
export interface PersonalInfoStepProps {
  register: any;
  errors: any;
  control: any;
  watch: any;
  setValue: any;
}

export interface EmploymentInfoStepProps {
  register: any;
  errors: any;
  watch: any;
  setValue: any;
  control: any;
}

export interface CompensationInfoStepProps {
  register: any;
  errors: any;
}

export interface HealthInfoStepProps {
  register: any;
  errors: any;
  control: any;
  watch: any;
}

export interface SkillsEducationStepProps {
  control: any;
  errors: any;
  watch: any;
}

// Interface for the main onboarding page state
export interface OnboardingPageState {
  currentStep: string;
  completedSteps: string[];
  isSubmitting: boolean;
  currentFamilyMemberIndex: number;
  isCleaningDocuments: boolean;
}
