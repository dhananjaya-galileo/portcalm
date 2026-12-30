// src/types/candidate.ts

export type CandidateStatus = "active" | "inactive";
export type CandidateStage = "Pending HR" | "HR Verified";
export type AllowanceType = 'CONVEYANCE' | 'ATTENDANCE' | 'NIGHT_SHIFT' | 'LANGUAGE';
export interface Candidate {
  timeline: any;
  /** Onboarding stage stepper (Timeline tab): computed, not stored. */
  onboardingTimeline?: {
    stages: Array<{
      key: string;
      label: string;
      pendingWith: string;
      status: "done" | "current" | "upcoming";
      internal?: boolean;
      statusLabel?: string | null;
      completedAt?: string | null;
    }>;
    tags: Array<{ key: string; label: string }>;
    exception: {
      key: string;
      label: string;
      pendingWith: string;
      comment?: string | null;
    } | null;
  } | null;
  id: string;

  employeeId: string;
  employeeNo: string | null;
  hrNo: string | null;

  positionAppliedFor: string | null;
  howDidYouHear: string | null;

  fullName: string;
  nameWithInitials: string | null;
  calledName: string | null;

  dateOfBirth: string | null;
  placeOfBirth: string | null;
  countryOfBirth?: string | null;

  gender: string | null;
  maritalStatus: string | null;
  religion: string | null;
  otherReligion?: string | null;
  nationality: string | null;

  nicOrPassport: string | null;
  tinNumber: string | null;

  contactNumber: string | null;
  email: string | null;

  permanentAddress: string | null;
  residentialAddress: string | null;

  countryOfResidence: string | null;
  province: string | null;
  provinceOrState?: string | null;

  isExpat: boolean;

  entryType?: string | null;
  residencyType?: string | null;

  divisionCode: string | null;
  subdivisionCode: string | null;

  designation: string | null;
  grade: string | null;

  employmentType: string | null;
  commencementDate: string | null;
  contractEndDate: string | null;

  probationPeriod: string | null;
  shiftTime: string | null;
  workLocation: string | null;

  basicSalary: string | number | null;
  allowance: string | number | null;
  epfEtfDeduction: string | number | null;
  otherAllowance: string | number | null;

  currencyType: string | null;

  bankName: string | null;
  bankAccountNumber: string | null;
  accountHolderName: string | null;
  bankBranch: string | null;
  branchCode: string | null;
  swiftCode: string | null;
  bankCode: string | null;

  currentCompanyName: string | null;
  currentHeadOrSupervisor: string | null;
  currentEmploymentPeriod: string | null;
  currentTelephoneNumber: string | null;
  currentPositionHeld: string | null;
  currentSalaryDrawn: string | number | null;
  currentReasonOfLeaving: string | null;

  physicalDisability: string | null;
  majorIllnesses: string | null;
  majorIllnessDetails: string | null;
  physicalDisabilityDetails: string | null;

  pcbDateOfAppointment: string | null;
  pcbPosition: string | null;
  pcbDivision: string | null;

  policeClearanceCertificate: boolean | null;
  nicOrPassportDoc: boolean | null;

  createdAt: string;
  updatedAt: string;

  // relations
  visaImmigration: any[];
  emergencyContacts: any[];
  languageSkills: any[];
  computerSkills: any[];
  previousEmployments: any[];
  educations: any[];
  personalReferences: any[];
  documents: any[];

  // UI computed fields (optional)
  __status?: CandidateStatus;
  __stage?: CandidateStage;

  variableAmounts:any;
  allowanceAmounts:any;

    allowanceTypes?: {
    CONVEYANCE?: boolean;
    ATTENDANCE?: boolean;
    NIGHT_SHIFT?: boolean;
    LANGUAGE?: boolean;
  };


  variableTypes?: {
    INCENTIVE?: boolean;
    ATTENDANCE?: boolean;
    CS_BONUS?: boolean;
    POSITION_BONUS?: boolean;
  };


  
}

export interface GetAllCandidatesResponse {
  success: boolean;
  data: Candidate[];
}
