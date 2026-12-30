// app/(dashboard)/executive/candidate-details/[id]/components/types.ts
export interface TimelineEntry {
  id: string;
  stepOrder: number;
  role: string;
  action: string;
  comment: string | null;
  actedAt: string;
  actedBy: {
    id: string;
    name: string;
    email: string;
  };
  pendingWith?: { id?: string; name?: string | null; email?: string }[];
}

export interface Document {
  id: string;
  candidateId?: string;
  documentType?: string;
  fileName?: string;
  fileUrl?: string;
  fileKey?: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
  notes: string | null;
}

export interface VisaImmigration {
  id: string;
  candidateId?: string;
  relationWithCandidate?: string | null;
  departureCountry?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  passportNumber: string;
  passportPlaceIssued?: string | null;
  passportDateIssued?: string | null;
  passportDateExpiry?: string | null;
  passportNationality?: string | null;
  passportFullName?: string | null;
  passportComments?: string | null;
  naturalizationDate?: string | null;
  naturalizationPlace?: string | null;
  formerNationality?: string | null;
  applicantHeight?: number | null;
  identificationMarks?: string | null;
  landingEndorsementType?: string | null;
  landingEndorsementIssuedDate?: string | null;
  landingEndorsementReissuedDate?: string | null;
  leHistories?: { id: string; leIssueDate: string }[];
  entryVisaIssuedDate?: string | null;
  entryVisaReissuedDate?: string | null;
  poeaClearanceDate?: string | null;
  arrivalDateToSriLanka?: string | null;
  healthCheckAppointment?: string | null;
  healthCheckAppointmentTime?: string | null;
  hcuBookedAppointmentTime?: string | null;
  healthCheckResultStatus?: string | null;
  residenceVisaApplicationType?: string | null;
  residenceVisaIssuedDate?: string | null;
  residenceVisaValidityPeriod?: string | null;
  residenceVisaExpiryDate?: string | null;
  residenceVisaNumber?: string | null;
  employmentVisaReferences?: Array<{
    countryOfEmployment?: string | null;
    visaReferenceNumber?: string | null;
  }> | null;
}

export interface Candidate {
  id: string;
  employeeId: string;
  profilePhotoUrl?: string | null;
  employeeNo: string | null;
  fullName: string;
  nameWithInitials: string;
  calledName?: string | null;
  email: string;
  workEmail?: string | null;
  contactNumber: string;
  positionAppliedFor: string;
  designation: string;
  divisionCode: string;
  subdivisionCode: string;
  subdivisionName?: string;
  employmentType: string;
  entryType?: string | null;
  nationality: string;
  isExpat: boolean;
  pcecCoverLetter?: {
    uploaded?: boolean;
    isApproved?: boolean;
    approvalStatus?: "PENDING" | "APPROVED" | "REJECTED" | null;
    isHold?: boolean;
  } | null;
  activeCarder?: boolean | null;
  commencementDate: string;
  joiningDate?: string | null;
  createdAt: string;
  updatedAt: string;
  status: string;
  gender?: string;
  dateOfBirth?: string;
  placeOfBirth?: string;
  maritalStatus?: string;
  religion?: string;
  otherReligion?: string | null;
  nicOrPassport?: string;
  isPassport?: boolean;
  tinNumber?: string;
  grade?: string;
  contractEndDate?: string;
  probationPeriod?: string;
  shiftTime?: string;
  workLocation?: string;
  permanentAddress?: string;
  residentialAddress?: string;
  countryOfResidence?: string;
  province?: string;
  documents?: Document[];
  timeline?: TimelineEntry[];

  // Current employment (for applicants)
  currentCompanyName?: string | null;
  currentHeadOrSupervisor?: string | null;
  currentEmploymentPeriod?: string | null;
  currentTelephoneNumber?: string | null;
  currentPositionHeld?: string | null;
  currentSalaryDrawn?: string | null;
  currentReasonOfLeaving?: string | null;

  // PCB previous employment
  pcbDateOfAppointment?: string | null;
  pcbPosition?: string | null;
  pcbDivision?: string | null;

  // Health information
  physicalDisability?: string | null;
  majorIllnesses?: string | null;

  // Flight & travel details
  flightNumber?: string | null;
  departureDateTime?: string | null;
  arrivalDateTime?: string | null;
  departureLocation?: string | null;
  arrivalLocation?: string | null;

  // Structured profile data
  emergencyContacts?: Array<{
    id?: string;
    emergencyContactName?: string | null;
    emergencyRelationship?: string | null;
    emergencyMobileNo?: string | null;
    emergencyOfficeNo?: string | null;
    emergencyEmail?: string | null;
    emergencyAddress?: string | null;
  }>;
  languageSkills?: Array<{
    id?: string;
    language?: string | null;
    speak?: string | null;
    speakLevel?: string | null;
    read?: string | null;
    readLevel?: string | null;
    write?: string | null;
    writeLevel?: string | null;
  }>;
  computerSkills?: Array<{
    id?: string;
    skillName?: string | null;
    proficiency?: string | null;
  }>;
  previousEmployments?: Array<{
    id?: string;
    companyName?: string | null;
    employmentPeriod?: string | null;
    reasonOfLeaving?: string | null;
  }>;
  educations?: Array<{
    id?: string;
    educationType?: string | null;
    institution?: string | null;
    yearFrom?: string | null;
    yearTo?: string | null;
  }>;
  personalReferences?: Array<{
    id?: string;
    name?: string | null;
    designation?: string | null;
    contactNo?: string | null;
    emailAddress?: string | null;
    isFormerEmployer?: boolean | null;
  }>;
  currentStep?: {
    id: string;
    stepOrder: number;
    role: string;
    conditionField: string;
    conditionValue: string;
  };
  /** Candidate's response to offer: PENDING | ACCEPTED | REJECTED */
  offerStatus?: "PENDING" | "ACCEPTED" | "REJECTED";
  /** True when offer letter (expat or local) has been generated. Sr Mgr cannot approve until this is true. */
  hasOfferLetterGenerated?: boolean;

  // Salary fields
  basicSalary?: string | number | null;
  allowance?: string | number | null;
  epfEtfDeduction?: string | number | null;
  otherAllowance?: string | number | null;
  currencyType?: string | null;

  // Bank details
  bankName?: string | null;
  bankAccountNumber?: string | null;
  accountHolderName?: string | null;
  bankBranch?: string | null;
  branchCode?: string | null;
  swiftCode?: string | null;
  bankCode?: string | null;

  // Structured allowances and variable pays
  allowances?: Array<{ id?: string; allowanceType?: string; amount?: number | string; currencyType?: string }>;
  variablePays?: Array<{ id?: string; variableType?: string; amount?: number | string; currencyType?: string }>;

  // Visa & Immigration (expat only)
  visaImmigration?: VisaImmigration[];
}
