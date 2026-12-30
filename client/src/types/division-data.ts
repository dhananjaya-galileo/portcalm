export interface DivisionFee {
  id: string;
  amount: number;
  feeName?: string;
  periodicity: string;
  currencyType: string;
}

export interface FixedFees {
  customFees: DivisionFee[];
  serviceFee: DivisionFee;
  registration: DivisionFee;
  securityDeposit: DivisionFee;
}

export interface EmployeeFees {
  hrManagement: DivisionFee;
  onboardingFee: DivisionFee;
  visaProcessing?: DivisionFee; // Only for expat
}

export interface FeeStructure {
  id: string;
  divisionId: string;
  fixedFees: FixedFees;
  localEmployeeFees: EmployeeFees;
  expatEmployeeFees: EmployeeFees;
  createdAt: string;
  updatedAt: string;
}

export interface UserRef {
  id: string;
  name: string;
}

export interface SubDivision {
  id: string;
  divisionId: string;

  lobCode: string;
  lobName: string;
  isActive: boolean;
  location: string | string[];
  shiftTime: string;

  employeeNoStart?: number | null;
  employeeNoEnd?: number | null;

  // HRBP
  hrbpId: string;
  hrbp?: UserRef;

  // HRBP Head
  hrbpHeadId: string;
  hrbpHead?: UserRef;

  // Client Service Head
  clientServiceHeadId?: string | null;
  clientServiceHead?: UserRef | null;

  // Client Service Team (legacy single member; see clientServiceTeamMembers)
  clientServiceTeamId?: string | null;
  clientServiceTeam?: UserRef | null;

  // Client Service Team members (multiple per sub-division)
  clientServiceTeamMembers?: { userId: string; user: UserRef }[];

  // HRBPs (multiple per sub-division; hrbpId is the primary one)
  hrbpMembers?: { userId: string; user: UserRef }[];

  // Division ER
  divisionErId?: string;
  divisionEr?: UserRef;

  // Division Head
  divisionHeadId?: string;
  divisionHead?: UserRef;

  createdAt: string;
  updatedAt: string;
}

export interface UserDivisionScope {
  id: string;
  userId: string;
  divisionId: string;
  scopeLevel: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApiDivision {
  id: string;
  companyName: string;
  productCode: string;
  subDivisionId: string | null;
  isActive: boolean;
  tags?: string[];
  phone: string;
  email: string;
  ownerName: string;
  registrationNumber: string;
  address: string;
  countryName?: string;
  signedDate?: string | null;
  agreementValidityPeriod?: string | null;
  createdAt: string;
  updatedAt: string;
  subDivisions: SubDivision[];
  userDivisionScopes: UserDivisionScope[];
  feeStructure: FeeStructure[];
}

export type DivisionStatus =
  | "active"
  | "inactive"
  | "pending"
  | "approved"
  | "rejected";
