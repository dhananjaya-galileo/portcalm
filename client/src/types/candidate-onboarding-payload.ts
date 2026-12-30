export type CandidateOnboardingPayload = {
  employeeId: string;
  employeeNo?: string;
  hrNo?: string;

  positionAppliedFor?: string;
  howDidYouHear?: string;

  fullName: string;
  nameWithInitials?: string;
  calledName?: string;
  preferredName?: string;

  dateOfBirth: string;
  placeOfBirth?: string;
  countryOfBirth?: string;

  gender: "MALE" | "FEMALE";
  maritalStatus?: string;
  religion?: string;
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
  divisionCode: string;
  subdivisionCode: string;

  employmentType: string;
  commencementDate: string;
  probationPeriod?: string;
  shiftTime?: string;
  workLocation?: string;

  basicSalary?: number;
  allowance?: number;
  epfEtfDeduction?: number;
  otherAllowance?: number;
  currencyType?: string;

  bankName?: string;
  bankAccountNumber?: string;
  accountHolderName?: string;
  bankBranch?: string;
  branchCode?: string;
  swiftCode?: string;

  emergencyContacts?: Array<{
    contactPersonName: string;
    relationship: string;
    address?: string;
    emailAddress?: string;
    officeNumber?: string;
    mobileNumber?: string;
  }>;

  languageSkills?: Array<{
    language: string;
    speak: string;
    read: string;
    write: string;
  }>;
  majorIllnesses: string;
  majorIllnessDetails?: string;
  physicalDisability: string;
  physicalDisabilityDetails?: string;

  computerSkills?: Array<{
    skillName: string;
    proficiency: string;
  }>;

  employmentHistory?: Array<{
    companyName: string;
    headSupervisor?: string;
    employmentFrom?: string;
    employmentTo?: string;
    telephoneNumber?: string;
    positionHeld?: string;
    salaryDrawn?: number;
    reasonForLeaving?: string;
  }>;
};
