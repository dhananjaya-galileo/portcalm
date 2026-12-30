// Fee-related types
export type FeePeriodicity = "One Time" | "Monthly" | "Annual";
export type FeeCurrencyType = "USD" | "PERCENTAGE";
export type FeeCategory = "local" | "expat" | "both";

// Fee type for the form
export interface FormFeeType {
  feeName: string;
  id?: string;
  type: string;
  name?: string;
  amount: number;
  periodicity: FeePeriodicity;
  category: FeeCategory;
  currencyType: FeeCurrencyType;
  isFixed: boolean;
  isCustom?: boolean;
  isVisaFee?: boolean;
}

// SubDivision type for the form
export interface FormSubDivision {
  id: string;
  name: string;
  code: string;
  location: string[];
  hrbp: string;
  hrbpLead: string;
  divisionHead: string;
  divisionEr: string;
  shiftTime?: string;
}

// Main form type
export interface DivisionForm {
  // Company Information
  companyName: string;
  companyRegistrationNumber: string;
  companyOwnerName: string;
  companyPhoneNumber: string;
  companyAddress: string;
  companyProductCode: string;
  companyEmail: string;
  companyCountryName: string;
  companySignedDate: string;
  companyAgreementValidityPeriod: string;

  // Sub Divisions
  subDivisions: FormSubDivision[];

  // Fees
  feeTypes: FormFeeType[];
}

// HR Team Member interface
export interface HRTeamMember {
  id: string;
  name: string;
  email: string;
  role: string;
  department?: string;
}

// HR Team Response
export interface HRTeamResponse {
  hrbpTeam: HRTeamMember[];
  hrbpHeads: HRTeamMember[];
  divisionHeads: HRTeamMember[];
  divisionErTeam: HRTeamMember[];
}

// Fee configuration for API submission
export interface FeeConfiguration {
  fixedFees: {
    registration?: FeeItem;
    serviceFee?: FeeItem;
    securityDeposit?: FeeItem;
    commercialHandling?: FeeItem;
    customFees: CustomFee[];
  };
  localEmployeeFees: {
    onboardingFee?: FeeItem;
    hrManagement?: FeeItem;
  };
  expatEmployeeFees: {
    onboardingFee?: FeeItem;
    hrManagement?: FeeItem;
    visaProcessing?: FeeItem;
  };
}

export interface FeeItem {
  currencyType: "USD" | "PERCENTAGE";
  amount: number;
  periodicity: "ONE_TIME" | "MONTHLY" | "ANNUAL";
}

export interface CustomFee {
  feeName: string;
  currencyType: "USD" | "PERCENTAGE";
  amount: number;
  periodicity: "ONE_TIME" | "MONTHLY" | "ANNUAL";
}

// API submission types
export interface CompanyData {
  name: string;
  registrationNumber: string;
  ownerName: string;
  phone: string;
  email: string;
  code: string;
  address: string;
  countryName: string;
}

export interface SubDivisionData {
  lobName: string;
  lobCode: string;
  location: string[];
  hrbpId: string;
  hrbpHeadId: string;
  divisionHeadId: string;
  divisionErId: string;
  shiftTime: string;
}

export interface DivisionFormSubmission {
  company: CompanyData;
  subDivisions: SubDivisionData[];
  feeConfiguration: FeeConfiguration;
}

// Validation errors type
export interface ValidationErrors {
  company: string[];
  subDivisions: string[];
  fees: string[];
}

// Constants
export const PERIODICITY_OPTIONS: FeePeriodicity[] = [
  "One Time",
  "Monthly",
  "Annual",
];

export const FEE_CATEGORIES: FeeCategory[] = ["local", "expat", "both"];
export const CURRENCY_TYPES: FeeCurrencyType[] = ["USD", "PERCENTAGE"];

// Fixed fee types
export const FIXED_FEES = [
  { type: "Registration", required: true },
  { type: "Service Fee", required: true },
  { type: "Security Deposit", required: true },
  { type: "Commercial Handling", required: false },
];

// Local employee fees
export const LOCAL_FEES = [
  { type: "Onboarding Fee", required: true },
  { type: "HR Management", required: true },
];

// Expat employee fees
export const EXPAT_FEES = [
  { type: "Onboarding Fee", required: true },
  { type: "HR Management", required: true },
  { type: "Visa Processing", required: true },
];

// Helper functions for type conversion
export function formatPeriodicityForAPI(periodicity: FeePeriodicity): string {
  const periodicityMap: Record<FeePeriodicity, string> = {
    "One Time": "ONE_TIME",
    Monthly: "MONTHLY",
    Annual: "ANNUAL",
  };
  return periodicityMap[periodicity] || "ONE_TIME";
}

export function formatCurrencyTypeForAPI(
  currencyType: FeeCurrencyType
): string {
  return currencyType === "PERCENTAGE" ? "PERCENTAGE" : "USD";
}

// Validation helper types
export interface FieldValidation {
  field: string;
  isValid: boolean;
  message: string;
}

export interface SectionValidation {
  section: string;
  isValid: boolean;
  errors: FieldValidation[];
}
