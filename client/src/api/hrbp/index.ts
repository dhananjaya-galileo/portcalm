import { ReactNode } from "react";
import { fetchData } from "..";
import type { PaginationMeta, ReOnboardingEvent } from "@/api/division-er";

export type HrbpEmployeeStatus = "ACTIVE" | "ONBOARDING" | "PROBATION" | "CONTRACT_ENDING" | "all";

export interface HrbpEmployee {
  id: string;
  employeeId: string;
  fullName: string;
  nameWithInitials: string;
  email: string;
  contactNumber: string;
  designation: string;
  divisionCode: string;
  subdivisionCode: string;
  subDivisionCode?: string;
  employmentType: string;
  employmentStatus: string;
  status: "ACTIVE" | "INACTIVE" | "PENDING";
  commencementDate: string;
  contractEndDate?: string;
  probationEndDate?: string;
  isExpat: boolean;
  nationality: string;
  createdAt: string;
  updatedAt: string;
  divisionErMarkJoined: boolean;
  onBoardingReviewerConfirmed: boolean;
  workflowId?: string;
}

export interface CandidateSummary {
  total: number;
  byStatus: Record<string, number>;
  byCurrentRole: Record<string, number>;
  byCurrentStepOrder: Record<string, number>;
  /** Forms still in the workflow (PENDING + IN_PROGRESS) */
  activeCount: number;
  openByCurrentRole: Record<string, number>;
  openByCurrentStepOrder: Record<string, number>;
  urgentSlaCount: number;
  /** Candidates whose most recent own action is APPROVED (offer accepted) */
  offerAcceptedCount: number;
}

export interface HrbpCandidatesResponse {
  success: boolean;
  message: string;
  data:
    | HrbpEmployee[]
    | {
        items: HrbpEmployee[];
        total: number;
        page: number;
        limit: number;
        summary?: CandidateSummary;
      };
}

export interface WorkflowItem {
  id: string;
  action: string;
  performedBy: string;
  performedAt: string;
  comments?: string;
  status: string;
}

export interface WorkflowResponse {
  workflowId: string;
  candidateId: string;
  items: WorkflowItem[];
  createdAt: string;
  updatedAt: string;
}

// Contract Types
export interface Contract {
  employeeId: string;
  employeeNo?: string | null;
  employeeName: string;
  contractType: string;
  endDate: string;
  status: string;
}

export interface ContractResponse {
  success: boolean;
  message: string;
  data:
    | Contract[]
    | {
        items: Contract[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
        contractTypes?: string[];
        statuses?: string[];
      };
}

export interface SingleContractResponse {
  success: boolean;
  message: string;
  data: Contract;
}

// Division Types
export interface Division {
  companyName: ReactNode;
  lobCode: string;
  productCode: ReactNode;
  subDivisionCount: number;
  id: string;
  divisionCode: string;
  divisionName: string;
  email: string;
  phone?: string;
  ownerName?: string;
  registrationNumber?: string;
  address?: string;
  countryName?: string;
  isActive: boolean;
  subDivisionId: string | null;
  createdAt?: string;
  updatedAt?: string;
  subDivisions?: SubDivision[];
}

export interface SubDivision {
  divisionHead: any;
  divisionEr: any;
  hrbpHead: any;
  hrbp: any;
  hrbpName: string;
  id: string;
  lobCode: string;
  lobName: string;
  hrbpId: string;
  hrbpHeadId: string;
  divisionErId: string;
  divisionHeadId: string;
  shiftTime: string[];
  isActive: boolean;
}

export interface DivisionsResponse {
  success: boolean;
  message: string;
  data: Division[];
}

export interface DivisionResponse {
  success: boolean;
  message: string;
  data: Division;
}

// Employee List Types
export interface EmployeeListItem {
  id: string;
  employeeId: string | null;
  employeeNo: string | null;
  name: string;
  email: string;
  contactNumber: string;
  divisionCode: string;
  divisionName: string;
  subDivisionCode: string;
  subDivisionName: string;
  employmentStatus: string;
  employmentType: string;
  isExpat?: boolean;
  department: string;
  designation: string;
  commencementDate: string;
  activeCarder: boolean;
  lastWorkingDate: string | null;
}

export interface EmployeeListFilterOptions {
  divisions: string[];
  subdivisions: string[];
  employmentStatuses: string[];
  departments: string[];
  designations: string[];
}

export interface EmployeeListStats {
  total: number;
  confirmed: number;
  probation: number;
  inactive: number;
}

export interface EmployeesListPaginatedData {
  items: EmployeeListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  stats?: EmployeeListStats;
  filterOptions?: EmployeeListFilterOptions;
}

export interface EmployeesListResponse {
  success: boolean;
  message: string;
  data: EmployeeListItem[] | EmployeesListPaginatedData;
}

// Employee Details Types
export interface Department {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface Designation {
  id: string;
  title: string;
  level: string;
  departmentId: string;
  createdAt: string;
  updatedAt: string;
}

export interface Document {
  fileUrl: any;
  id: string;
  employeeId: string;
  documentType: string;
  fileName: string;
  fileKey: string;
  fileSize: number | null;
  mimeType: string | null;
  uploadedAt: string;
  notes: string | null;
}

export interface EmergencyContact {
  // Add fields based on API response
}

export interface LanguageSkill {
  // Add fields based on API response
}

export interface ComputerSkill {
  // Add fields based on API response
}

export interface PreviousEmployment {
  // Add fields based on API response
}

export interface Education {
  // Add fields based on API response
}

export interface PersonalReference {
  // Add fields based on API response
}

export interface Allowance {
  // Add fields based on API response
}

export interface VariablePay {
  // Add fields based on API response
}

export interface VisaImmigration {
  // Add fields based on API response
}

export interface EmployeeDetails {
  id: string;
  candidateId: string;
  employeeId: string | null;
  employeeNo: string | null;
  hrNo: string | null;
  positionAppliedFor: string;
  howDidYouHear: string | null;
  employmentStatus: string;
  fullName: string;
  nameWithInitials: string;
  calledName: string;
  dateOfBirth: string;
  placeOfBirth: string;
  gender: string;
  maritalStatus: string;
  religion: string;
  otherReligion: string | null;
  nationality: string;
  nicOrPassport: string;
  isPassport: boolean;
  tinNumber: string;
  contactNumber: string;
  email: string;
  permanentAddress: string;
  residentialAddress: string;
  countryOfResidence: string;
  province: string;
  isExpat: boolean;
  entryType: string | null;
  activeCarder: boolean;
  reasonForInactive: string | null;
  dateOfInactive: string | null;
  groupDateOfJoin: string | null;
  divisionRepresentator: string | null;
  remark: string | null;
  isSupervisor: boolean;
  divisionCode: string;
  subdivisionCode: string;
  divisionName?: string | null;
  subdivisionName?: string | null;
  departmentId: string;
  designationId: string;
  grade: string;
  employmentType: string;
  commencementDate: string;
  contractEndDate: string;
  probationPeriod: string;
  shiftTime: string;
  workLocation: string;
  workEmail: string | null;
  basicSalary: string;
  epfEtfDeduction: string | null;
  otherAllowance: string | null;
  currencyType: string;
  bankName: string | null;
  bankAccountNumber: string | null;
  accountHolderName: string | null;
  bankBranch: string | null;
  bankCode: string;
  branchCode: string | null;
  swiftCode: string | null;
  oldAccountNumber: string | null;
  oldBankCode: string | null;
  oldBranchCode: string | null;
  currentCompanyName: string | null;
  currentHeadOrSupervisor: string | null;
  currentEmploymentPeriod: string | null;
  currentTelephoneNumber: string | null;
  currentPositionHeld: string | null;
  currentSalaryDrawn: string | null;
  currentReasonOfLeaving: string | null;
  physicalDisability: string;
  majorIllnesses: string;
  pcbDateOfAppointment: string | null;
  pcbPosition: string | null;
  pcbDivision: string | null;
  policeClearanceCertificate: boolean;
  nicOrPassportDoc: boolean;
  divisionErMarkJoined: boolean;
  onBoardingReviewerConfirmed: boolean;
  requestNumber: string | null;
  isLeVisaIssued: boolean;
  isEntryVisaIssued: boolean;
  hasPoeaApproval: boolean;
  pcecReferenceNumber: string | null;
  isPcecCleared: boolean;
  isPassportHandOvered: boolean;
  isPassportCollected: boolean;
  isHcuCleared: boolean;
  hcuAppointmentConfirm: boolean;
  flightNumber: string | null;
  departureDateTime: string | null;
  arrivalDateTime: string | null;
  departureLocation: string | null;
  arrivalLocation: string | null;
  createdAt: string;
  updatedAt: string;
  department: Department;
  designation: Designation;
  emergencyContacts: EmergencyContact[];
  languageSkills: LanguageSkill[];
  computerSkills: ComputerSkill[];
  previousEmployments: PreviousEmployment[];
  educations: Education[];
  personalReferences: PersonalReference[];
  documents: Document[];
  allowances: Allowance[];
  variablePays: VariablePay[];
  visaImmigration: VisaImmigration[];
}

export interface EmployeeDetailsResponse {
  success: boolean;
  message: string;
  data: EmployeeDetails;
}

/** GET HRBP employees by status */
export const getHrbpEmployees = async (status?: HrbpEmployeeStatus) => {
  try {
    const endpoint = status?.trim() && status !== "all"
      ? `/onboarding/hrbp/candidates?status=${encodeURIComponent(status.trim())}`
      : "/onboarding/hrbp/candidates";
    const res = await fetchData({
      endpoint,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** GET HRBP employee by ID */
export const getHrbpEmployeeById = async (employeeId: string) => {
  try {
    
    const res = await fetchData({
      endpoint: `/onboarding/hrbp/candidates/${employeeId}`,
      method: "GET",
      cache: "no-store",
    });
    
    
    if (res?.success && res?.data) {
      return res.data;
    } else if (res?.success && res?.employee) {
      return res.employee;
    } else if (res?.id || res?.employeeId) {
      return res;
    } else {
      console.error('Unexpected response format:', res);
      throw new Error("Invalid response format from API");
    }
    
  } catch (error: any) {
    console.error('Error in getHrbpEmployeeById:', error);
    throw new Error(`Failed to fetch employee details: ${error.message || 'Unknown error'}`);
  }
};

/** GET HRBP onboarding candidates with optional server-side filters */
/** Dashboard stat card + day: only the records behind that number. */
export type HrbpStatsCardParams = {
  statsCard?: string;
  statsDate?: string;
  statsDivisionCode?: string;
  statsSubdivisionCode?: string;
};

const appendStatsCardParams = (
  searchParams: URLSearchParams,
  params?: HrbpStatsCardParams,
) => {
  if (!params?.statsCard || !params.statsDate) return;
  searchParams.set("statsCard", params.statsCard);
  searchParams.set("statsDate", params.statsDate);
  if (params.statsDivisionCode)
    searchParams.set("statsDivisionCode", params.statsDivisionCode);
  if (params.statsSubdivisionCode)
    searchParams.set("statsSubdivisionCode", params.statsSubdivisionCode);
};

export const getHrbpOnboardingCandidates = async (params?: HrbpStatsCardParams & {
  page?: number;
  limit?: number;
  search?: string;
  divisionCode?: string;
  subDivisionCode?: string;
  candidateType?: "LOCAL" | "EXPAT" | "all";
  status?: string;
  commencementDate?: string;
  fromDate?: string;
  toDate?: string;
  createdFrom?: string;
  createdTo?: string;
  stepOrders?: number[];
  excludeStatus?: string;
  offerLetterStatus?: string;
  onboardingStatus?: string;
  summaryScope?: "filtered" | "unfiltered";
  /** Local/Expat onboarding timeline stage key (see onboardingTimeline.ts's
   *  LOCAL_TIMELINE_STAGES / EXPAT_TIMELINE_STAGES on the backend). */
  stageKey?: string;
}) => {
  try {
    const searchParams = new URLSearchParams();
    appendStatsCardParams(searchParams, params);
    if (params?.page && params.page > 0) searchParams.set("page", String(params.page));
    if (params?.limit && params.limit > 0) searchParams.set("limit", String(params.limit));
    if (params?.search?.trim()) searchParams.set("search", params.search.trim());
    if (params?.divisionCode && params.divisionCode !== "all") {
      searchParams.set("divisionCode", params.divisionCode);
    }
    if (params?.subDivisionCode && params.subDivisionCode !== "all") {
      searchParams.set("subDivisionCode", params.subDivisionCode);
    }
    if (params?.candidateType && params.candidateType !== "all") {
      searchParams.set("candidateType", params.candidateType);
    }
    if (params?.status && params.status !== "all") {
      searchParams.set("status", params.status);
    }
    if (params?.commencementDate) {
      searchParams.set("commencementDate", params.commencementDate);
    }
    if (params?.fromDate) {
      searchParams.set("fromDate", params.fromDate);
    }
    if (params?.toDate) {
      searchParams.set("toDate", params.toDate);
    }
    if (params?.createdFrom) {
      searchParams.set("createdFrom", params.createdFrom);
    }
    if (params?.createdTo) {
      searchParams.set("createdTo", params.createdTo);
    }
    if (params?.stepOrders?.length) {
      searchParams.set("stepOrders", params.stepOrders.join(","));
    }
    if (params?.offerLetterStatus && params.offerLetterStatus !== "all") {
      searchParams.set("offerLetterStatus", params.offerLetterStatus);
    }
    if (params?.onboardingStatus && params.onboardingStatus !== "all") {
      searchParams.set("onboardingStatus", params.onboardingStatus);
    }
    if (params?.excludeStatus) {
      searchParams.set("excludeStatus", params.excludeStatus);
    }
    if (params?.summaryScope) {
      searchParams.set("summaryScope", params.summaryScope);
    }
    if (params?.stageKey && params.stageKey !== "all") {
      searchParams.set("stageKey", params.stageKey);
    }
    const query = searchParams.toString();
    const res = await fetchData({
      endpoint: `/onboarding/hrbp/candidates${query ? `?${query}` : ""}`,
      method: "GET",
      cache: "no-store",
    });
    return res as HrbpCandidatesResponse;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** GET HRBP contract ending candidates / all contracts */
export const getHrbpContractEnding = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  contractType?: string;
  status?: string;
  days?: number;
  sort?: "endDate_asc" | "endDate_desc";
}) => {
  try {
    const searchParams = new URLSearchParams();
    if (params?.page && params.page > 0) searchParams.set("page", String(params.page));
    if (params?.limit && params.limit > 0) searchParams.set("limit", String(params.limit));
    if (params?.search?.trim()) searchParams.set("search", params.search.trim());
    if (params?.contractType && params.contractType !== "all") searchParams.set("contractType", params.contractType);
    if (params?.status && params.status !== "all") searchParams.set("status", params.status);
    if (params?.days && params.days > 0) searchParams.set("days", String(params.days));
    if (params?.sort) searchParams.set("sort", params.sort);
    const query = searchParams.toString();
    const res = await fetchData({
      endpoint: `/onboarding/hrbp/contracts${query ? `?${query}` : ""}`,
      method: "GET",
      cache: "no-store",
    });
    return res as ContractResponse;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** GET HRBP contract by employee ID */
export const getHrbpContractById = async (employeeId: string) => {
  try {
    
    const res = await fetchData({
      endpoint: `/onboarding/hrbp/contracts/${employeeId}`,
      method: "GET",
      cache: "no-store",
    });
    
    
    if (res?.success && res?.data) {
      return res as SingleContractResponse;
    } else {
      console.error('Unexpected response format:', res);
      throw new Error("Invalid response format from API");
    }
    
  } catch (error: any) {
    console.error('Error in getHrbpContractById:', error);
    throw new Error(`Failed to fetch contract details: ${error.message || 'Unknown error'}`);
  }
};

/** GET employee workflow */
export const getEmployeeWorkflow = async (employeeId: string) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/hrbp/candidates/${employeeId}/workflow`,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** GET all divisions */
export const getDivisions = async () => {
  try {
    
    const res = await fetchData({
      endpoint: "/onboarding/hrbp/divisions",
      method: "GET",
      cache: "no-store",
    });
    
    
    if (res?.success && res?.data) {
      return res as DivisionsResponse;
    } else {
      console.error('Unexpected response format:', res);
      throw new Error("Invalid response format from API");
    }
    
  } catch (error: any) {
    console.error('Error in getDivisions:', error);
    throw new Error(`Failed to fetch divisions: ${error.message || 'Unknown error'}`);
  }
};

/** GET division by ID */
export const getDivisionById = async (divisionId: string) => {
  try {
    
    const res = await fetchData({
      endpoint: `/onboarding/hrbp/divisions/${divisionId}`,
      method: "GET",
      cache: "no-store",
    });
    
    
    if (res?.success && res?.data) {
      return res as DivisionResponse;
    } else {
      console.error('Unexpected response format:', res);
      throw new Error("Invalid response format from API");
    }
    
  } catch (error: any) {
    console.error('Error in getDivisionById:', error);
    throw new Error(`Failed to fetch division details: ${error.message || 'Unknown error'}`);
  }
};

/** GET HRBP employees on probation */
export const getHrbpProbationEmployees = async (
  page?: number,
  limit?: number,
  search?: string,
  department?: string,
  status?: string,
  scope?: HrbpStatsCardParams & {
    divisionCode?: string;
    subDivisionCode?: string;
  },
) => {
  try {
    // Build query parameters
    const params = new URLSearchParams();
    appendStatsCardParams(params, scope);
    if (scope?.divisionCode) params.append('divisionCode', scope.divisionCode);
    if (scope?.subDivisionCode) params.append('subDivisionCode', scope.subDivisionCode);
    if (page) params.append('page', page.toString());
    if (limit) params.append('limit', limit.toString());
    if (search) params.append('search', search);
    if (department && department !== 'all') params.append('department', department);
    if (status && status !== 'all') params.append('status', status);
    
    const queryString = params.toString();
    const endpoint = `/onboarding/hrbp/employees/probation${queryString ? `?${queryString}` : ''}`;
    
    
    const res = await fetchData({
      endpoint,
      method: "GET",
      cache: "no-store",
    });
    
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** GET HRBP employees who have joined */
export const getHrbpJoinedEmployees = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  divisionCode?: string;
  subDivisionCode?: string;
  employmentType?: string;
  candidateType?: "LOCAL" | "EXPAT" | "all";
  fromDate?: string;
  toDate?: string;
}) => {
  try {
    const searchParams = new URLSearchParams();
    if (params?.page && params.page > 0) searchParams.set("page", String(params.page));
    if (params?.limit && params.limit > 0) searchParams.set("limit", String(params.limit));
    if (params?.search?.trim()) searchParams.set("search", params.search.trim());
    if (params?.divisionCode && params.divisionCode !== "all") {
      searchParams.set("divisionCode", params.divisionCode);
    }
    if (params?.subDivisionCode && params.subDivisionCode !== "all") {
      searchParams.set("subDivisionCode", params.subDivisionCode);
    }
    if (params?.employmentType && params.employmentType !== "all") {
      searchParams.set("employmentType", params.employmentType);
    }
    if (params?.candidateType && params.candidateType !== "all") {
      searchParams.set("candidateType", params.candidateType);
    }
    if (params?.fromDate) {
      searchParams.set("fromDate", params.fromDate);
    }
    if (params?.toDate) {
      searchParams.set("toDate", params.toDate);
    }
    const query = searchParams.toString();

    const res = await fetchData({
      endpoint: `/onboarding/hrbp/candidates-joined${query ? `?${query}` : ""}`,
      method: "GET",
      cache: "no-store",
    });

    return res;
  } catch (error: any) {
    console.error('Error in getHrbpJoinedEmployees:', error);
    throw new Error(`Failed to fetch joined employees: ${error.message || 'Unknown error'}`);
  }
};

/** Confirm a joined candidate (HRBP step, after Division Head has confirmed). */
export const confirmHrbpJoined = async (candidateId: string) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/hrbp/candidates-joined/${candidateId}/confirm`,
      method: "PATCH",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

// NEW API FUNCTIONS - HRBP Employees endpoints

/** GET HRBP employees list (supports pagination & filters) */
export const getHrbpEmployeesList = async (params?: HrbpStatsCardParams & {
  page?: number;
  limit?: number;
  search?: string;
  divisionCode?: string;
  subDivisionCode?: string;
  employmentStatus?: string;
  department?: string;
  designation?: string;
  activeCarder?: boolean;
  isExpat?: boolean;
  includeFilterOptions?: boolean;
  fromDate?: string;
  toDate?: string;
}) => {
  try {
    const searchParams = new URLSearchParams();
    appendStatsCardParams(searchParams, params);
    if (params?.page) searchParams.append("page", String(params.page));
    if (params?.limit) searchParams.append("limit", String(params.limit));
    if (params?.search) searchParams.append("search", params.search);
    if (params?.divisionCode && params.divisionCode !== "all") {
      searchParams.append("divisionCode", params.divisionCode);
    }
    if (params?.subDivisionCode && params.subDivisionCode !== "all") {
      searchParams.append("subDivisionCode", params.subDivisionCode);
    }
    if (params?.employmentStatus && params.employmentStatus !== "all") {
      searchParams.append("employmentStatus", params.employmentStatus);
    }
    if (params?.department && params.department !== "all") {
      searchParams.append("department", params.department);
    }
    if (params?.designation && params.designation !== "all") {
      searchParams.append("designation", params.designation);
    }
    if (params?.activeCarder !== undefined) {
      searchParams.append("activeCarder", String(params.activeCarder));
    }
    if (params?.isExpat !== undefined) {
      searchParams.append("isExpat", String(params.isExpat));
    }
    if (params?.includeFilterOptions) {
      searchParams.append("includeFilterOptions", "true");
    }
    if (params?.fromDate) {
      searchParams.append("fromDate", params.fromDate);
    }
    if (params?.toDate) {
      searchParams.append("toDate", params.toDate);
    }

    const query = searchParams.toString();
    const endpoint = `/onboarding/hrbp/employees${query ? `?${query}` : ""}`;

    const res = await fetchData({
      endpoint,
      method: "GET",
      cache: "no-store",
    });

    return res as EmployeesListResponse;
  } catch (error: any) {
    console.error("Error in getHrbpEmployeesList:", error);
    throw new Error(
      `Failed to fetch HRBP employees list: ${error.message || "Unknown error"}`,
    );
  }
};

/** GET HRBP employee details by ID */
export const getHrbpEmployeeDetailsById = async (employeeId: string) => {
  try {
    
    const res = await fetchData({
      endpoint: `/onboarding/hrbp/employees/${employeeId}`,
      method: "GET",
      cache: "no-store",
    });
    
    
    return res as EmployeeDetailsResponse;
  } catch (error: any) {
    console.error('Error in getHrbpEmployeeDetailsById:', error);
    throw new Error(`Failed to fetch HRBP employee details: ${error.message || 'Unknown error'}`);
  }
};

// ==================== HRBP Reports (cards) ====================
export interface HrbpTotalEmployeeReportRow {
  itemNo: number;
  employeeNo: string | null;
  fullName: string;
  employmentStatus: string;
  groupDateOfJoin: string | null;
  designation: string | null;
  employmentLevel: string | null;
}

export interface HrbpDivisionEmployeeReportRow {
  division: string;
  itemNo: number;
  employeeNo: string | null;
  fullName: string;
  employmentStatus: string;
  groupDateOfJoin: string | null;
  designation: string | null;
}

export interface HrbpVisaStampedReportRow {
  itemNo: number;
  division?: string;
  employeeType?: "EXPAT" | "LOCAL";
  employeeNo: string | null;
  fullName: string;
  visaStampedDate: string | null;
}

export interface HrbpLandingEndorsementReportRow {
  itemNo: number;
  division?: string;
  employeeNo: string | null;
  fullName: string;
  landingEndorsementIssuedDate: string | null;
  employmentStatus?: string;
}

export interface HrbpApprovedEmployeeReportRow {
  itemNo: number;
  employeeNo: string | null;
  fullName: string;
  confirmedOrProbation: string;
  statusOfEmployee: string;
  approvedDate: string | null;
}
export interface HrbpMonthWiseVisaStampedRow {
  visaStampedDate: string | null;
  employeeNo: string | null;
  fullName: string;
}
export interface HrbpLandingEndorsementExpiredRow {
  itemNo?: number;
  employeeNo: string | null;
  fullName: string;
  landingEndorsementExpiryDate: string | null;
  employmentStatus?: string;
}
export interface HrbpLandingEndorsementReissuedRow {
  itemNo?: number;
  division?: string;
  employeeNo: string | null;
  fullName: string;
  landingEndorsementReissuedDate: string | null;
  employmentStatus?: string;
}

export interface HrbpDivisionOfferLetterIssuedRow {
  division: string;
  itemNo?: number;
  employeeNo: string | null;
  fullName: string;
  offerLetterIssuedDate: string | null;
  candidateType?: string;
  joinedStatus?: string;
}

export interface HrbpGenderWiseReportRow {
  itemNo: number;
  division: string;
  employeeNo: string | null;
  fullName: string;
  gender: string;
  employmentStatus: string;
}

export interface HrbpNationalityWiseReportRow {
  itemNo: number;
  division: string;
  employeeNo: string | null;
  fullName: string;
  nationality: string;
  employmentStatus: string;
}

export interface HrbpAgeWiseReportRow {
  itemNo: number;
  division: string;
  employeeNo: string | null;
  fullName: string;
  dateOfBirth: string | null;
  age: number | null;
}

export interface HrbpResignationWiseReportRow {
  itemNo: number;
  division: string;
  employeeNo: string | null;
  fullName: string;
  reason: string;
  status: string;
  proposedLwd: string | null;
  confirmedLwd: string | null;
  effectiveDate: string | null;
}

export interface HrbpContractIssuedReportRow {
  itemNo: number;
  division: string;
  employeeNo: string | null;
  fullName: string;
  contractType: string;
  contractIssuedDate: string | null;
}

export interface HrbpContractRenewalIssuedReportRow {
  itemNo: number;
  division: string;
  employeeNo: string | null;
  fullName: string;
  status: string;
  recommendedAction: string;
  isExpatVisaRenewalRequired: boolean;
  renewalIssuedDate: string | null;
}

export interface HrbpDivisionOfferLetterAcceptedRow {
  division: string;
  itemNo?: number;
  employeeNo: string | null;
  fullName: string;
  offerLetterAcceptedDate: string | null;
  candidateType?: string;
}
export interface HrbpAuditTurnaroundRow {
  itemNo: number;
  employeeProfile: string;
  division: string;
  taskProcess: string;
  submittedDate: string;
  completionDate: string;
  turnaroundHours: number;
  workedBy: string;
}

export type { ReportListParams, ReportsListResponse } from "@/api/reportListParams";
import {
  fetchPaginatedReport,
  type ReportListParams,
  type ReportsListResponse,
} from "@/api/reportListParams";

/** @deprecated Use ReportsListResponse — report APIs return paginated payloads. */
export type HrbpReportsResponse<T> = ReportsListResponse<T>;

const HRBP_REPORTS = "/onboarding/hrbp/reports";

export const getHrbpTotalEmployeesReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpTotalEmployeeReportRow>(
    `${HRBP_REPORTS}/total-employees`,
    params,
  );

export const getHrbpDivisionEmployeesReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpDivisionEmployeeReportRow>(
    `${HRBP_REPORTS}/division-employees`,
    params,
  );

export const getHrbpTotalVisaStampedReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpVisaStampedReportRow>(
    `${HRBP_REPORTS}/visa-stamped`,
    params,
  );

export const getHrbpDivisionVisaStampedReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpVisaStampedReportRow>(
    `${HRBP_REPORTS}/division-visa-stamped`,
    params,
  );

export const getHrbpTotalLandingEndorsementIssuedReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpLandingEndorsementReportRow>(
    `${HRBP_REPORTS}/landing-endorsement-issued`,
    params,
  );

export const getHrbpDivisionLandingEndorsementIssuedReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpLandingEndorsementReportRow>(
    `${HRBP_REPORTS}/division-landing-endorsement-issued`,
    params,
  );

export const getHrbpTotalApprovedEmployeesReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpApprovedEmployeeReportRow>(
    `${HRBP_REPORTS}/approved-employees`,
    params,
  );

export const getHrbpDivisionApprovedEmployeesReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpApprovedEmployeeReportRow & { division: string }>(
    `${HRBP_REPORTS}/division-approved-employees`,
    params,
  );

export const getHrbpMonthWiseVisaStampedReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpMonthWiseVisaStampedRow>(
    `${HRBP_REPORTS}/monthly-visa-stamped`,
    params,
  );

export const getHrbpTotalLandingEndorsementExpiredReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpLandingEndorsementExpiredRow>(
    `${HRBP_REPORTS}/landing-endorsement-expired`,
    params,
  );

export const getHrbpMonthWiseLandingEndorsementExpiredReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpLandingEndorsementExpiredRow>(
    `${HRBP_REPORTS}/monthly-landing-endorsement-expired`,
    params,
  );

export const getHrbpLandingEndorsementReissuedReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpLandingEndorsementReissuedRow>(
    `${HRBP_REPORTS}/landing-endorsement-reissued`,
    params,
  );

export const getHrbpDivisionLandingEndorsementReissuedReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpLandingEndorsementReissuedRow>(
    `${HRBP_REPORTS}/division-landing-endorsement-reissued`,
    params,
  );

export const getHrbpAuditTurnaroundReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpAuditTurnaroundRow>(
    `${HRBP_REPORTS}/audit-turnaround`,
    params,
  );

export const getHrbpDivisionOfferLetterIssuedReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpDivisionOfferLetterIssuedRow>(
    `${HRBP_REPORTS}/division-offer-letter-issued`,
    params,
  );

export const getHrbpDivisionOfferLetterAcceptedReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpDivisionOfferLetterAcceptedRow>(
    `${HRBP_REPORTS}/division-offer-letter-accepted`,
    params,
  );

export const getHrbpGenderWiseReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpGenderWiseReportRow>(
    `${HRBP_REPORTS}/gender-wise`,
    params,
  );

export const getHrbpNationalityWiseReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpNationalityWiseReportRow>(
    `${HRBP_REPORTS}/nationality-wise`,
    params,
  );

export const getHrbpAgeWiseReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpAgeWiseReportRow>(
    `${HRBP_REPORTS}/age-wise`,
    params,
  );

export const getHrbpResignationWiseReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpResignationWiseReportRow>(
    `${HRBP_REPORTS}/resignation-wise`,
    params,
  );

export const getHrbpContractIssuedReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpContractIssuedReportRow>(
    `${HRBP_REPORTS}/contract-issued`,
    params,
  );

export const getHrbpContractRenewalIssuedReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpContractRenewalIssuedReportRow>(
    `${HRBP_REPORTS}/contract-renewal-issued`,
    params,
  );

// ==================== HRBP Rejoin Approvals ====================

export type RejoinApprovalCandidate = {
  id: string;
  candidateId: string;
  candidateName: string;
  email: string | null;
  contactNumber: string | null;
  divisionCode: string | null;
  subDivisionCode: string | null;
  previousSubdivisionCode: string | null;
  candidateType: string;
  status: string;
  isRejoin: boolean;
  isHrbpRequired: boolean;
  hrbpAction: string | null;
  hrbpComment: string | null;
  hrbpActedAt: string | null;
};

/** GET rejoin approvals scoped to this HRBP's previous subdivision, filtered by tab. */
export const getRejoinPendingCandidates = async (
  tab: "pending" | "approved" | "rejected" = "pending",
): Promise<{ success: boolean; data: RejoinApprovalCandidate[] }> => {
  const res = await fetchData({
    endpoint: `/onboarding/hrbp/rejoin-approvals?tab=${tab}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** POST approve a rejoin candidate (HRBP of previous subdivision). */
export const approveRejoinCandidate = async (
  candidateId: string,
  comment?: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/hrbp/rejoin/${candidateId}/approve`,
    method: "POST",
    params: comment ? { comment } : undefined,
  });
  return res as any;
};

/** POST reject a rejoin candidate (HRBP of previous subdivision). Requires a comment. */
export const rejectRejoinCandidate = async (
  candidateId: string,
  comment: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/hrbp/rejoin/${candidateId}/reject`,
    method: "POST",
    params: { comment },
  });
  return res as any;
};

/* -------------------------------------------------------------------------- */
/*                     RE-ONBOARDING APPROVAL WORKFLOW                        */
/* -------------------------------------------------------------------------- */

/** GET re-onboarding events pending approval at the HRBP role. */
export const getReOnboardingEventsForApproval = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{ success: boolean; events: ReOnboardingEvent[]; pagination: PaginationMeta }> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search) query.set("search", params.search);
  const res = await fetchData({
    endpoint: `/onboarding/division/re-onboarding-events/pending-approval?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

export const getReOnboardingApprovalHistory = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{ success: boolean; events: ReOnboardingEvent[]; pagination: PaginationMeta }> => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search) query.set("search", params.search);
  const res = await fetchData({
    endpoint: `/onboarding/division/re-onboarding-events/history?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
  return res as any;
};

/** POST approve or reject a re-onboarding event approval step. */
export const actOnReOnboardingApproval = async (
  eventId: string,
  action: "APPROVE" | "REJECT",
  comment?: string,
): Promise<{ success: boolean; message: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/division/re-onboarding-events/${eventId}/act`,
    method: "POST",
    params: { action, comment },
  });
  return res as any;
};
export type HrbpPeriodCounts = {
  activeEmployees: number;
  openOnboarding: number;
  probation: number;
  offers: number;
  pendingReviews: number;
  pendingPips: number;
  pendingConfirmations: number;
};

/** HRBP dashboard stats: counts for a date, per month of a year, per year. */
export type HrbpPeriodStats = {
  /** The user's divisions / sub-divisions (filter options). */
  divisions: Array<{
    code: string;
    name: string;
    subDivisions: Array<{ code: string; name: string }>;
  }>;
  day: HrbpPeriodCounts & { date: string };
  year: string;
  months: Array<HrbpPeriodCounts & { month: string }>;
  years: Array<HrbpPeriodCounts & { year: string }>;
  lastUpdated: string;
};

/** GET HRBP date-based stats. date = YYYY-MM-DD, year = YYYY; both default to today on the server. */
export const getHrbpPeriodStats = async (params: {
  date?: string;
  year?: string;
  divisionCode?: string;
  subdivisionCode?: string;
}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  const qs = query.toString();
  const res = await fetchData({
    endpoint: `/onboarding/hrbp/dashboard-stats${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: HrbpPeriodStats };
};
