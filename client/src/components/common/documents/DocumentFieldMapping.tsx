import type { OnboardingCandidateData } from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";

export type FieldMappingEntry = {
  label: string;
  dataField: keyof OnboardingCandidateData;
};

export type DocumentFieldMapping = Record<string, FieldMappingEntry[]>;

export const DOCUMENT_FIELD_MAPPING: DocumentFieldMapping = {
  // ---- Passport family (canonical = abbreviated short form, used by isPassportDocument) ----
  PASSPORT: [
    { label: "Full Name", dataField: "fullName" },
    { label: "Passport Number", dataField: "nicOrPassport" },
    { label: "Date of Birth", dataField: "dateOfBirth" },
    { label: "Nationality", dataField: "nationality" },
    { label: "Place of Birth", dataField: "placeOfBirth" },
    { label: "Gender", dataField: "gender" },
  ],
  "PASSPORT-PAGES": [
    { label: "Full Name", dataField: "fullName" },
    { label: "Passport Number", dataField: "nicOrPassport" },
    { label: "Date of Birth", dataField: "dateOfBirth" },
    { label: "Nationality", dataField: "nationality" },
    { label: "Place of Birth", dataField: "placeOfBirth" },
  ],
  "PASSPORT-SPOUSE": [
    { label: "Spouse Name", dataField: "fullName" },
    { label: "Spouse Passport", dataField: "nicOrPassport" },
  ],
  "PASSPORT-SPOUSE-PAGES": [
    { label: "Spouse Name", dataField: "fullName" },
    { label: "Spouse Passport", dataField: "nicOrPassport" },
  ],
  "PASSPORT-CHILD": [
    { label: "Child Name", dataField: "fullName" },
    { label: "Child Passport", dataField: "nicOrPassport" },
  ],
  "PASSPORT-CHILD-PAGES": [
    { label: "Child Name", dataField: "fullName" },
    { label: "Child Passport", dataField: "nicOrPassport" },
  ],
  // DEP and DEP-PAGES are the abbreviated short forms; PASSPORT-DEPENDENT and PASSPORT-DEPENDENT-PAGES
  // are the full forms emitted by the candidate-onboarding-form.ts DocumentType enum.
  "PASSPORT-DEP": [
    { label: "Dependent Name", dataField: "fullName" },
    { label: "Dependent Passport", dataField: "nicOrPassport" },
  ],
  "PASSPORT-DEP-PAGES": [
    { label: "Dependent Name", dataField: "fullName" },
    { label: "Dependent Passport", dataField: "nicOrPassport" },
  ],
  "PASSPORT-DEPENDENT": [
    { label: "Dependent Name", dataField: "fullName" },
    { label: "Dependent Passport", dataField: "nicOrPassport" },
  ],
  "PASSPORT-DEPENDENT-PAGES": [
    { label: "Dependent Name", dataField: "fullName" },
    { label: "Dependent Passport", dataField: "nicOrPassport" },
  ],
  NIC: [
    { label: "Full Name", dataField: "fullName" },
    { label: "NIC Number", dataField: "nicOrPassport" },
    { label: "Date of Birth", dataField: "dateOfBirth" },
    { label: "Permanent Address", dataField: "permanentAddress" },
  ],
  CV: [
    { label: "Full Name", dataField: "fullName" },
    { label: "Position Applied For", dataField: "positionAppliedFor" },
    { label: "Designation", dataField: "designation" },
    { label: "Employment Type", dataField: "employmentType" },
  ],
  "BIO-DATA": [
    { label: "Full Name", dataField: "fullName" },
    { label: "Date of Birth", dataField: "dateOfBirth" },
    { label: "Gender", dataField: "gender" },
    { label: "Nationality", dataField: "nationality" },
    { label: "Marital Status", dataField: "maritalStatus" },
  ],
  "MARRIAGE-CERT": [
    { label: "Full Name", dataField: "fullName" },
    { label: "Marital Status", dataField: "maritalStatus" },
  ],
  "BIRTH-CERT": [
    { label: "Full Name", dataField: "fullName" },
    { label: "Date of Birth", dataField: "dateOfBirth" },
    { label: "Place of Birth", dataField: "placeOfBirth" },
  ],
  AFFIDAVIT: [
    { label: "Full Name", dataField: "fullName" },
    { label: "NIC / Passport", dataField: "nicOrPassport" },
    { label: "Permanent Address", dataField: "permanentAddress" },
  ],
  // POL-CLEAR* are abbreviated short forms; POLICE-CLEARANCE-DEPENDENT is the full form from the enum.
  "POL-CLEAR": [
    { label: "Full Name", dataField: "fullName" },
    { label: "NIC / Passport", dataField: "nicOrPassport" },
    { label: "Permanent Address", dataField: "permanentAddress" },
  ],
  "POL-CLEAR-SPOUSE": [
    { label: "Full Name", dataField: "fullName" },
    { label: "NIC / Passport", dataField: "nicOrPassport" },
    { label: "Permanent Address", dataField: "permanentAddress" },
  ],
  "POL-CLEAR-CHILD": [
    { label: "Full Name", dataField: "fullName" },
    { label: "NIC / Passport", dataField: "nicOrPassport" },
  ],
  "POL-CLEAR-DEP": [
    { label: "Full Name", dataField: "fullName" },
    { label: "NIC / Passport", dataField: "nicOrPassport" },
    { label: "Permanent Address", dataField: "permanentAddress" },
  ],
  "POLICE-CLEARANCE-DEPENDENT": [
    { label: "Full Name", dataField: "fullName" },
    { label: "NIC / Passport", dataField: "nicOrPassport" },
    { label: "Permanent Address", dataField: "permanentAddress" },
  ],
  OD: [
    { label: "Full Name", dataField: "fullName" },
    { label: "Employee ID", dataField: "employeeId" },
  ],
  "OFFER-LOCAL": [
    { label: "Full Name", dataField: "fullName" },
    { label: "Employee ID", dataField: "employeeId" },
    { label: "Position Applied For", dataField: "positionAppliedFor" },
    { label: "Designation", dataField: "designation" },
    { label: "Employment Type", dataField: "employmentType" },
    { label: "Commencement Date", dataField: "commencementDate" },
  ],
  "OFFER-EXPAT": [
    { label: "Full Name", dataField: "fullName" },
    { label: "Employee ID", dataField: "employeeId" },
    { label: "Position Applied For", dataField: "positionAppliedFor" },
    { label: "Designation", dataField: "designation" },
    { label: "Employment Type", dataField: "employmentType" },
    { label: "Commencement Date", dataField: "commencementDate" },
  ],
  "CONTRACT-GEN": [
    { label: "Full Name", dataField: "fullName" },
    { label: "Employee ID", dataField: "employeeId" },
    { label: "Designation", dataField: "designation" },
    { label: "Employment Type", dataField: "employmentType" },
    { label: "Contract End Date", dataField: "contractEndDate" },
    { label: "Probation Period", dataField: "probationPeriod" },
  ],
  "CONTRACT-ACK": [
    { label: "Full Name", dataField: "fullName" },
    { label: "Employee ID", dataField: "employeeId" },
    { label: "Position Applied For", dataField: "positionAppliedFor" },
  ],
  "BANK-DETAILS": [
    { label: "Account Holder", dataField: "accountHolderName" },
    { label: "Bank Name", dataField: "bankName" },
    { label: "Account Number", dataField: "bankAccountNumber" },
    { label: "Bank Branch", dataField: "bankBranch" },
    { label: "SWIFT Code", dataField: "swiftCode" },
  ],
  "ADDRESS-PROOF": [
    { label: "Full Name", dataField: "fullName" },
    { label: "Permanent Address", dataField: "permanentAddress" },
    { label: "Residential Address", dataField: "residentialAddress" },
  ],
  EC: [
    { label: "Full Name", dataField: "fullName" },
    { label: "Employee ID", dataField: "employeeId" },
  ],
  "PROFILE-PHOTO": [
    { label: "Full Name", dataField: "fullName" },
  ],
  "CENTRAL-EMP-SIGN": [
    { label: "Full Name", dataField: "fullName" },
    { label: "Employee ID", dataField: "employeeId" },
  ],
  "GRAMA-REPORT": [
    { label: "Full Name", dataField: "fullName" },
    { label: "Permanent Address", dataField: "permanentAddress" },
  ],
  "TB-CERT": [
    { label: "Full Name", dataField: "fullName" },
  ],
  "HIV-CERT": [
    { label: "Full Name", dataField: "fullName" },
  ],
};

export function getFieldMapping(documentType: string | undefined): FieldMappingEntry[] {
  if (!documentType) return [];
  const normalized = documentType.replace(/_/g, "-").toUpperCase();
  return DOCUMENT_FIELD_MAPPING[normalized] ?? [];
}
