import { ReactNode } from "react";
import { fetchData } from "..";
import type { CandidateSummary } from "../hrbp";
import type { HrbpStatsCardParams } from "@/api/hrbp";

export type { CandidateSummary };

// ==================== Type Definitions ====================

export type HrbpHeadCandidateStatus = "IN_PROGRESS" | "APPROVED" | "PENDING" | "all";
export type HrbpHeadCandidateRole = "DIVISION_ER" | "DIVISION_HEAD" | "HRBP" | "HRBP_HEAD";

export interface HrbpHeadCandidate {
  division: string;
  divisionCode: string;
  divisionName?: string | null;
  subDivisionCode?: string | null;
  subDivisionName?: string | null;
  id: string;
  candidateName: string;
  email?: string | null;
  contactNumber?: string | null;
  candidateType: "LOCAL" | "EXPAT";
  nationality?: string | null;
  status: "IN_PROGRESS" | "APPROVED" | "PENDING" | "REJECTED";
  currentStepOrder: number;
  currentRole: HrbpHeadCandidateRole;
  employeeId?: string | null;
  employeeNo?: string | null;
  hrNo?: string | null;
  commencementDate?: string | null;
  divisionHeadApprovedAt?: string | null;
}

export interface HrbpHeadCandidatesResponse {
  success: boolean;
  message: string;
  data:
    | HrbpHeadCandidate[]
    | {
        items: HrbpHeadCandidate[];
        total: number;
        page: number;
        limit: number;
        summary?: CandidateSummary;
      };
}

export interface HrbpHeadCandidateDetails {
  id: string;
  employeeId: string | null;
  employeeNo: string | null;
  hrNo: string | null;
  positionAppliedFor: string;
  howDidYouHear: string | null;
  fullName: string;
  nameWithInitials: string;
  calledName: string;
  dateOfBirth: string;
  placeOfBirth: string;
  gender: "MALE" | "FEMALE" | "OTHER";
  maritalStatus: "SINGLE" | "MARRIED" | "DIVORCED" | "WIDOWED";
  religion: string;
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
  divisionCode: string;
  subdivisionCode: string;
  subdivisionName:string;
  departmentId: string;
  designationId: string;
  grade: string;
  employmentType: string;
  commencementDate: string;
  contractEndDate?: string;
  probationPeriod: string;
  shiftTime: string;
  workLocation: string;
  workEmail: string | null;
  basicSalary: string;
  epfEtfDeduction: string;
  otherAllowance: string | null;
  currencyType: string;
  bankName: string;
  bankAccountNumber: string;
  accountHolderName: string;
  bankBranch: string;
  bankCode: string;
  branchCode: string;
  swiftCode: string;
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
  isRvIssued: boolean;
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
  visaImmigration: any[];
  emergencyContacts: EmergencyContact[];
  languageSkills: LanguageSkill[];
  computerSkills: ComputerSkill[];
  previousEmployments: PreviousEmployment[];
  educations: Education[];
  personalReferences: PersonalReference[];
  documents: Document[];
  allowances: Allowance[];
  variablePays: VariablePay[];
}

export interface EmergencyContact {
  id: string;
  name: string;
  relationship: string;
  contactNumber: string;
}

export interface LanguageSkill {
  id: string;
  language: string;
  proficiency: string;
}

export interface ComputerSkill {
  id: string;
  skill: string;
  proficiency: string;
}

export interface PreviousEmployment {
  id: string;
  companyName: string;
  position: string;
  period: string;
  reasonForLeaving: string;
}

export interface Education {
  id: string;
  institution: string;
  qualification: string;
  fieldOfStudy: string;
  yearOfCompletion: string;
}

export interface PersonalReference {
  id: string;
  name: string;
  position: string;
  company: string;
  contactNumber: string;
  email: string;
}

export interface Document {
  fileUrl: any;
  id: string;
  candidateId: string;
  employeeId?: string;
  documentType: string;
  fileName: string;
  fileKey: string;
  fileSize: number;
  mimeType: string | null;
  uploadedAt: string;
  isApproved: boolean;
  notes: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
}

export interface Allowance {
  id: string;
  name: string;
  amount: number;
  currency: string;
}

export interface VariablePay {
  id: string;
  name: string;
  amount: number;
  currency: string;
}

export interface HrbpHeadCandidateDetailsResponse {
  success: boolean;
  message: string;
  data: HrbpHeadCandidateDetails;
}

export interface TimelineActor {
  id: string;
  name: string;
  email: string;
}

export interface TimelineItem {
  id: string;
  stepOrder: number;
  role: HrbpHeadCandidateRole;
  action: "APPROVED" | "REJECTED" | "RETURNED" | "PENDING" | "APPROVED";
  comment: string | null;
  actedAt: string;
  actedBy: TimelineActor;
}

export interface WorkflowInfo {
  id: string;
  code: string;
  name: string;
}

export interface HrbpHeadWorkflow {
  id: string;
  candidateName: string;
  candidateType: "LOCAL" | "EXPAT";
  status: "IN_PROGRESS" | "APPROVED" | "PENDING" | "REJECTED";
  currentStepOrder: number;
  currentRole: HrbpHeadCandidateRole;
  timeline: TimelineItem[];
  workflow: WorkflowInfo;
}

export interface HrbpHeadWorkflowResponse {
  success: boolean;
  message: string;
  data: HrbpHeadWorkflow;
}

// ==================== Employee List Types ====================

export interface HrbpHeadEmployeeListItem {
  id: string;
  employeeId: string | null;
  employeeNo: string | null;
  name: string;
  email: string;
  contactNumber: string;
  divisionCode: string;
  divisionName:string;
  subDivisionCode: string;
  subDivisionName:string;
  employmentStatus: string;
  employmentType: string;
  /** When true, employee is an expat; otherwise treated as local. */
  isExpat?: boolean;
  nationality?: string | null;
  department: string;
  designation: string;
  commencementDate: string;
  activeCarder: boolean;
  lastWorkingDate: string | null;
}

export interface HrbpHeadEmployeeListFilterOptions {
  divisions: string[];
  subdivisions: string[];
  employmentStatuses: string[];
  departments: string[];
  designations: string[];
}

export interface HrbpHeadEmployeeListStats {
  total: number;
  confirmed: number;
  probation: number;
  inactive: number;
}

export interface HrbpHeadEmployeesListPaginatedData {
  items: HrbpHeadEmployeeListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  stats?: HrbpHeadEmployeeListStats;
  filterOptions?: HrbpHeadEmployeeListFilterOptions;
}

export interface HrbpHeadEmployeesListResponse {
  success: boolean;
  message: string;
  data: HrbpHeadEmployeeListItem[] | HrbpHeadEmployeesListPaginatedData;
}

// ==================== Employee Details Types ====================

export interface HrbpHeadDepartment {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface HrbpHeadDesignation {
  id: string;
  title: string;
  level: string;
  departmentId: string;
  createdAt: string;
  updatedAt: string;
}

export interface HrbpHeadEmployeeDetails {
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
  department: HrbpHeadDepartment;
  designation: HrbpHeadDesignation;
  emergencyContacts: EmergencyContact[];
  languageSkills: LanguageSkill[];
  computerSkills: ComputerSkill[];
  previousEmployments: PreviousEmployment[];
  educations: Education[];
  personalReferences: PersonalReference[];
  documents: Document[];
  allowances: Allowance[];
  variablePays: VariablePay[];
  visaImmigration: any[];
}

export interface HrbpHeadEmployeeDetailsResponse {
  success: boolean;
  message: string;
  data: HrbpHeadEmployeeDetails;
}

// ==================== API Functions ====================

/** GET HRBP Head candidates with optional server-side filters */
export const getHrbpHeadCandidates = async (params?: HrbpStatsCardParams & {
  status?: HrbpHeadCandidateStatus;
  page?: number;
  limit?: number;
  search?: string;
  divisionCode?: string;
  subDivisionCode?: string;
  candidateType?: "LOCAL" | "EXPAT" | "all";
  commencementDate?: string;
  fromDate?: string;
  toDate?: string;
  createdFrom?: string;
  createdTo?: string;
  stepOrders?: number[];
  excludeStatus?: string;
  summaryScope?: "filtered" | "unfiltered";
  currentRole?: string;
  /** Local/Expat onboarding timeline stage key (see onboardingTimeline.ts's
   *  LOCAL_TIMELINE_STAGES / EXPAT_TIMELINE_STAGES on the backend). */
  stageKey?: string;
  /** Honoured by the Client Service endpoint only. */
  nationality?: string;
}) => {
  try {
    const searchParams = new URLSearchParams();
    if (params?.statsCard && params.statsDate) {
      searchParams.set("statsCard", params.statsCard);
      searchParams.set("statsDate", params.statsDate);
      if (params.statsDivisionCode)
        searchParams.set("statsDivisionCode", params.statsDivisionCode);
      if (params.statsSubdivisionCode)
        searchParams.set("statsSubdivisionCode", params.statsSubdivisionCode);
    }
    if (params?.status?.trim() && params.status !== "all") {
      searchParams.set("status", params.status.trim());
    }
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
    if (params?.excludeStatus) {
      searchParams.set("excludeStatus", params.excludeStatus);
    }
    if (params?.summaryScope) {
      searchParams.set("summaryScope", params.summaryScope);
    }
    if (params?.currentRole && params.currentRole !== "all") {
      searchParams.set("currentRole", params.currentRole);
    }
    if (params?.stageKey && params.stageKey !== "all") {
      searchParams.set("stageKey", params.stageKey);
    }

    const query = searchParams.toString();
    const endpoint = `/onboarding/hrbp-head/candidates${query ? `?${query}` : ""}`;

    const res = await fetchData({
      endpoint,
      method: "GET",
      cache: "no-store",
    });

    return res as HrbpHeadCandidatesResponse;
  } catch (error) {
    console.error("Error fetching HRBP Head candidates:", error);
    throw error;
  }
};

/** GET HRBP Head candidate by ID */
export const getHrbpHeadCandidateById = async (candidateId: string) => {
  try {

    const res = await fetchData({
      endpoint: `/onboarding/hrbp-head/candidates/${candidateId}`,
      method: "GET",
      cache: "no-store",
    });


    if (res?.success && res?.data) {
      return res as HrbpHeadCandidateDetailsResponse;
    } else {
      console.error('Unexpected response format:', res);
      throw new Error("Invalid response format from API");
    }

  } catch (error: any) {
    console.error('Error in getHrbpHeadCandidateById:', error);
    throw new Error(`Failed to fetch candidate details: ${error.message || 'Unknown error'}`);
  }
};

/** GET HRBP Head candidate workflow */
export const getHrbpHeadCandidateWorkflow = async (candidateId: string) => {
  try {

    const res = await fetchData({
      endpoint: `/onboarding/hrbp-head/candidates/${candidateId}/workflow`,
      method: "GET",
      cache: "no-store",
    });


    if (res?.success && res?.data) {
      return res as HrbpHeadWorkflowResponse;
    } else {
      console.error('Unexpected response format:', res);
      throw new Error("Invalid response format from API");
    }

  } catch (error: any) {
    console.error('Error in getHrbpHeadCandidateWorkflow:', error);
    throw new Error(`Failed to fetch candidate workflow: ${error.message || 'Unknown error'}`);
  }
};

/** POST - Approve candidate step */
export const approveCandidateStep = async (candidateId: string, data: {
  comment?: string;
}) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/hrbp-head/candidates/${candidateId}/approve`,
      method: "POST",
      //   data: {
      //     comment: data.comment || null
      //   },
    });

    return res;
  } catch (error) {
    console.error('Error approving candidate step:', error);
    throw error;
  }
};

/** POST - Return candidate step */
export const returnCandidateStep = async (candidateId: string, data: {
  comment: string;
  stepOrder: number;
}) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/hrbp-head/candidates/${candidateId}/return`,
      method: "POST",
      //   data: {
      //     comment: data.comment,
      //     stepOrder: data.stepOrder
      //   },
    });

    return res;
  } catch (error) {
    console.error('Error returning candidate step:', error);
    throw error;
  }
};

/** GET Dashboard stats */
export const getHrbpHeadDashboardStats = async () => {
  try {
    const res = await fetchData({
      endpoint: "/onboarding/hrbp-head/dashboard-summary",
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error('Error fetching dashboard stats:', error);
    throw error;
  }
};

export type HrbpHeadPeriodCounts = {
  received: number;
  employees: number;
  inProgress: number;
  rejected: number;
  divisionErTasks: number;
  pending: number;
};

/** HRBP Head dashboard stats: counts for a date, per month of a year, per year. */
export type HrbpHeadPeriodStats = {
  /** The user's divisions / sub-divisions (filter options). */
  divisions: Array<{
    code: string;
    name: string;
    subDivisions: Array<{ code: string; name: string }>;
  }>;
  day: HrbpHeadPeriodCounts & { date: string };
  year: string;
  months: Array<HrbpHeadPeriodCounts & { month: string }>;
  years: Array<HrbpHeadPeriodCounts & { year: string }>;
  lastUpdated: string;
};

/** GET HRBP Head date-based stats. date = YYYY-MM-DD, year = YYYY; both default to today on the server. */
export const getHrbpHeadPeriodStats = async (params: {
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
    endpoint: `/onboarding/hrbp-head/dashboard-stats${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: HrbpHeadPeriodStats };
};

/** GET HRBP Head employees on probation */
export const getHrbpHeadProbationEmployees = async (
  page?: number,
  limit?: number,
  search?: string,
  department?: string,
  status?: string
) => {
  try {
    // Build query parameters
    const params = new URLSearchParams();
    if (page) params.append('page', page.toString());
    if (limit) params.append('limit', limit.toString());
    if (search) params.append('search', search);
    if (department && department !== 'all') params.append('department', department);
    if (status && status !== 'all') params.append('status', status);
    
    const queryString = params.toString();
    const endpoint = `/onboarding/hrbp-head/employees/probation${queryString ? `?${queryString}` : ''}`;
    
    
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

// ==================== NEW HRBP Head Employees API Functions ====================

/** GET HRBP Head employees list (supports pagination & filters) */
export const getHrbpHeadEmployeesList = async (params?: HrbpStatsCardParams & {
  page?: number;
  limit?: number;
  search?: string;
  divisionCode?: string;
  subDivisionCode?: string;
  employmentType?: string;
  employmentStatus?: string;
  department?: string;
  designation?: string;
  activeCarder?: boolean;
  isExpat?: boolean;
  includeFilterOptions?: boolean;
  fromDate?: string;
  toDate?: string;
  /** Honoured by the Client Service endpoint only. */
  nationality?: string;
}) => {
  try {

    const searchParams = new URLSearchParams();
    if (params?.statsCard && params.statsDate) {
      searchParams.set("statsCard", params.statsCard);
      searchParams.set("statsDate", params.statsDate);
      if (params.statsDivisionCode)
        searchParams.set("statsDivisionCode", params.statsDivisionCode);
      if (params.statsSubdivisionCode)
        searchParams.set("statsSubdivisionCode", params.statsSubdivisionCode);
    }
    if (params?.page) searchParams.append("page", String(params.page));
    if (params?.limit) searchParams.append("limit", String(params.limit));
    if (params?.search) searchParams.append("search", params.search);
    if (params?.divisionCode && params.divisionCode !== "all") {
      searchParams.append("divisionCode", params.divisionCode);
    }
    if (params?.employmentType && params.employmentType !== "all") {
      searchParams.append("employmentType", params.employmentType);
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
    if (params?.subDivisionCode && params.subDivisionCode !== "all") {
      searchParams.append("subDivisionCode", params.subDivisionCode);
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
    const endpoint = `/onboarding/hrbp-head/employees${
      query ? `?${query}` : ""
    }`;

    const res = await fetchData({
      endpoint,
      method: "GET",
      cache: "no-store",
    });
    
    
    return res as HrbpHeadEmployeesListResponse;
  } catch (error: any) {
    console.error('Error in getHrbpHeadEmployeesList:', error);
    throw new Error(`Failed to fetch HRBP Head employees list: ${error.message || 'Unknown error'}`);
  }
};

/** GET HRBP Head employee details by ID */
export const getHrbpHeadEmployeeDetailsById = async (employeeId: string) => {
  try {
    
    const res = await fetchData({
      endpoint: `/onboarding/hrbp-head/employees/${employeeId}`,
      method: "GET",
      cache: "no-store",
    });
    
    
    return res as HrbpHeadEmployeeDetailsResponse;
  } catch (error: any) {
    console.error('Error in getHrbpHeadEmployeeDetailsById:', error);
    throw new Error(`Failed to fetch HRBP Head employee details: ${error.message || 'Unknown error'}`);
  }
};

// ==================== HRBP-Head Reports (cards) ====================
export interface HrbpHeadTotalEmployeeReportRow {
  itemNo: number;
  employeeNo: string | null;
  fullName: string;
  employmentStatus: string;
  groupDateOfJoin: string | null;
  designation: string | null;
  employmentLevel: string | null;
}

export interface HrbpHeadDivisionEmployeeReportRow {
  division: string;
  itemNo: number;
  employeeNo: string | null;
  fullName: string;
  employmentStatus: string;
  groupDateOfJoin: string | null;
  designation: string | null;
}

export interface HrbpHeadVisaStampedReportRow {
  itemNo: number;
  division?: string;
  employeeType?: "EXPAT" | "LOCAL";
  employeeNo: string | null;
  fullName: string;
  visaStampedDate: string | null;
}

export interface HrbpHeadLandingEndorsementReportRow {
  itemNo: number;
  division?: string;
  employeeNo: string | null;
  fullName: string;
  landingEndorsementIssuedDate: string | null;
  employmentStatus?: string;
}

export interface HrbpHeadApprovedEmployeeReportRow {
  itemNo: number;
  employeeNo: string | null;
  fullName: string;
  confirmedOrProbation: string;
  statusOfEmployee: string;
  approvedDate: string | null;
}
export interface HrbpHeadMonthWiseVisaStampedRow {
  visaStampedDate: string | null;
  employeeNo: string | null;
  fullName: string;
}
export interface HrbpHeadLandingEndorsementExpiredRow {
  itemNo?: number;
  employeeNo: string | null;
  fullName: string;
  landingEndorsementExpiryDate: string | null;
  employmentStatus?: string;
}
export interface HrbpHeadLandingEndorsementReissuedRow {
  itemNo?: number;
  division?: string;
  employeeNo: string | null;
  fullName: string;
  landingEndorsementReissuedDate: string | null;
  employmentStatus?: string;
}

export interface HrbpHeadDivisionOfferLetterIssuedRow {
  division: string;
  itemNo?: number;
  employeeNo: string | null;
  fullName: string;
  offerLetterIssuedDate: string | null;
  candidateType?: string;
  joinedStatus?: string;
}

export interface HrbpHeadGenderWiseReportRow {
  itemNo: number;
  division: string;
  employeeNo: string | null;
  fullName: string;
  gender: string;
  employmentStatus: string;
}

export interface HrbpHeadNationalityWiseReportRow {
  itemNo: number;
  division: string;
  employeeNo: string | null;
  fullName: string;
  nationality: string;
  employmentStatus: string;
}

export interface HrbpHeadAgeWiseReportRow {
  itemNo: number;
  division: string;
  employeeNo: string | null;
  fullName: string;
  dateOfBirth: string | null;
  age: number | null;
}

export interface HrbpHeadResignationWiseReportRow {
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

export interface HrbpHeadContractIssuedReportRow {
  itemNo: number;
  division: string;
  employeeNo: string | null;
  fullName: string;
  contractType: string;
  contractIssuedDate: string | null;
}

export interface HrbpHeadContractRenewalIssuedReportRow {
  itemNo: number;
  division: string;
  employeeNo: string | null;
  fullName: string;
  status: string;
  recommendedAction: string;
  isExpatVisaRenewalRequired: boolean;
  renewalIssuedDate: string | null;
}

export interface HrbpHeadDivisionOfferLetterAcceptedRow {
  division: string;
  itemNo?: number;
  employeeNo: string | null;
  fullName: string;
  offerLetterAcceptedDate: string | null;
  candidateType?: string;
}
export interface HrbpHeadAuditTurnaroundRow {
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
export type HrbpHeadReportsResponse<T> = ReportsListResponse<T>;

const HRBP_HEAD_REPORTS = "/onboarding/hrbp-head/reports";

export const getHrbpHeadTotalEmployeesReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpHeadTotalEmployeeReportRow>(
    `${HRBP_HEAD_REPORTS}/total-employees`,
    params,
  );

export const getHrbpHeadDivisionEmployeesReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpHeadDivisionEmployeeReportRow>(
    `${HRBP_HEAD_REPORTS}/division-employees`,
    params,
  );

export const getHrbpHeadTotalVisaStampedReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpHeadVisaStampedReportRow>(
    `${HRBP_HEAD_REPORTS}/visa-stamped`,
    params,
  );

export const getHrbpHeadDivisionVisaStampedReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpHeadVisaStampedReportRow>(
    `${HRBP_HEAD_REPORTS}/division-visa-stamped`,
    params,
  );

export const getHrbpHeadTotalLandingEndorsementIssuedReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpHeadLandingEndorsementReportRow>(
    `${HRBP_HEAD_REPORTS}/landing-endorsement-issued`,
    params,
  );

export const getHrbpHeadDivisionLandingEndorsementIssuedReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpHeadLandingEndorsementReportRow>(
    `${HRBP_HEAD_REPORTS}/division-landing-endorsement-issued`,
    params,
  );

export const getHrbpHeadTotalApprovedEmployeesReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpHeadApprovedEmployeeReportRow>(
    `${HRBP_HEAD_REPORTS}/approved-employees`,
    params,
  );

export const getHrbpHeadDivisionApprovedEmployeesReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpHeadApprovedEmployeeReportRow & { division: string }>(
    `${HRBP_HEAD_REPORTS}/division-approved-employees`,
    params,
  );

export const getHrbpHeadMonthWiseVisaStampedReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpHeadMonthWiseVisaStampedRow>(
    `${HRBP_HEAD_REPORTS}/monthly-visa-stamped`,
    params,
  );

export const getHrbpHeadTotalLandingEndorsementExpiredReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpHeadLandingEndorsementExpiredRow>(
    `${HRBP_HEAD_REPORTS}/landing-endorsement-expired`,
    params,
  );

export const getHrbpHeadMonthWiseLandingEndorsementExpiredReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpHeadLandingEndorsementExpiredRow>(
    `${HRBP_HEAD_REPORTS}/monthly-landing-endorsement-expired`,
    params,
  );

export const getHrbpHeadLandingEndorsementReissuedReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpHeadLandingEndorsementReissuedRow>(
    `${HRBP_HEAD_REPORTS}/landing-endorsement-reissued`,
    params,
  );

export const getHrbpHeadDivisionLandingEndorsementReissuedReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpHeadLandingEndorsementReissuedRow>(
    `${HRBP_HEAD_REPORTS}/division-landing-endorsement-reissued`,
    params,
  );

export const getHrbpHeadAuditTurnaroundReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpHeadAuditTurnaroundRow>(
    `${HRBP_HEAD_REPORTS}/audit-turnaround`,
    params,
  );

export const getHrbpHeadDivisionOfferLetterIssuedReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpHeadDivisionOfferLetterIssuedRow>(
    `${HRBP_HEAD_REPORTS}/division-offer-letter-issued`,
    params,
  );

export const getHrbpHeadDivisionOfferLetterAcceptedReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpHeadDivisionOfferLetterAcceptedRow>(
    `${HRBP_HEAD_REPORTS}/division-offer-letter-accepted`,
    params,
  );

export const getHrbpHeadGenderWiseReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpHeadGenderWiseReportRow>(
    `${HRBP_HEAD_REPORTS}/gender-wise`,
    params,
  );

export const getHrbpHeadNationalityWiseReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpHeadNationalityWiseReportRow>(
    `${HRBP_HEAD_REPORTS}/nationality-wise`,
    params,
  );

export const getHrbpHeadAgeWiseReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpHeadAgeWiseReportRow>(
    `${HRBP_HEAD_REPORTS}/age-wise`,
    params,
  );

export const getHrbpHeadResignationWiseReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpHeadResignationWiseReportRow>(
    `${HRBP_HEAD_REPORTS}/resignation-wise`,
    params,
  );

export const getHrbpHeadContractIssuedReport = (params?: ReportListParams) =>
  fetchPaginatedReport<HrbpHeadContractIssuedReportRow>(
    `${HRBP_HEAD_REPORTS}/contract-issued`,
    params,
  );

export const getHrbpHeadContractRenewalIssuedReport = (
  params?: ReportListParams,
) =>
  fetchPaginatedReport<HrbpHeadContractRenewalIssuedReportRow>(
    `${HRBP_HEAD_REPORTS}/contract-renewal-issued`,
    params,
  );