import { fetchData, submitFormData } from "@/api";

/* -------------------------------------------------------------------------- */
/*                                  TYPES                                     */
/* -------------------------------------------------------------------------- */

export type PayrollStatus =
  | "DRAFT"
  | "ATTENDANCE_REVIEW"
  | "PAYROLL_PROCESSING"
  | "DIVISION_HEAD_REVIEW"
  | "PAYROLL_HEAD_REVIEW"
  | "SENIOR_MANAGER_REVIEW"
  | "FINANCE_CONTROLLER_REVIEW"
  | "CEO_REVIEW"
  | "APPROVED"
  | "PAID";

export type PayrollCycle = {
  id: string;
  month: number;
  year: number;
  subdivisionCode: string;
  cycleStartDay?: number | null;
  cycleEndDay?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  status: PayrollStatus;
  createdAt: string;
  updatedAt: string;
  subdivision?: { lobCode: string; lobName: string };
};

export type PayrollApproval = {
  id: string;
  cycleId: string;
  stage: PayrollStatus;
  action: "APPROVED" | "REJECTED";
  actorId: string;
  comment?: string;
  createdAt: string;
};

export type PayrollAttendance = {
  id: string;
  employeeId: string;
  cycleId: string;
  noPayDays: number;
  otHours: number;
  doubleOtHours: number;
  phDays: number;
  edpDays: number;
  daysPresent?: number;
  daysAbsent?: number;
  leavePaid?: number;
  leaveUnpaid?: number;
  lateMinutes?: number;
  earlyMinutes?: number;
  lateDeductionAmount?: number;
  timeIn?: string;
  timeOut?: string;
  loanDeduction?: number;
  mercantileDays?: number;
  poyaDays?: number;
  offDaysWorked?: number;
  incentiveAmount?: number;
  variableAllowanceAmount?: number;
  conveyanceAllowanceAmount?: number;
  stampDutyOverride?: number | null;
  salaryAdjustmentArrears?: number;
  noPayArrears?: number;
  createdAt: string;
  employee?: {
    id: string;
    fullName: string;
    employeeId: string;
    employeeNo: string;
    nicOrPassport?: string;
    basicSalary: string;
    shiftTime?: string;
    isExpat?: boolean;
    commencementDate?: string | null;
    bankAccountNumber?: string | null;
    bankName?: string | null;
    bankBranch?: string | null;
    bankCode?: string | null;
    branchCode?: string | null;
    accountHolderName?: string | null;
    epfEtfDeduction?: boolean;
    allowances?: { type: string; amount: string }[];
    variablePays?: { type: string; amount: string }[];
    documents?: { id: string; documentType: string; fileKey: string; uploadedAt: string }[];
  };
};

export type AttendanceValidationIssue = {
  employeeId: string;
  employeeNo: string;
  fullName: string;
  issues: string[];
};

export type AttendanceValidationResult = {
  valid: boolean;
  issues: AttendanceValidationIssue[];
  expectedWorkingDays: number | null;
  totalEmployees: number;
  attendanceSubmitted: number;
  missingEmployees: string[];
};

export type Roster = {
  id: string;
  subdivisionCode: string;
  shiftStartTime: string;
  shiftEndTime: string;
  workingDays: number[];
  phTreatment: string;
  brandName?: string;
  logoUrl?: string;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
};

export type PayrollEarning = { id: string; type: string; amount: string };
export type PayrollDeduction = { id: string; type: string; amount: string };
export type PayrollAdjustment = {
  id: string;
  payrollId: string;
  field: string;
  oldValue: string;
  newValue: string;
  reason: string;
  adjustedBy: string;
  createdAt: string;
};

export type Payroll = {
  id: string;
  employeeId: string;
  cycleId: string;
  ruleId?: string;
  basicSalary: string;
  proRateFactor: number;
  grossSalary: string;
  netSalary: string;
  epfEmployee: string;
  epfEmployer: string;
  etfEmployer: string;
  stampDuty: string;
  totalDeduction: string;
  createdAt: string;
  updatedAt: string;
  employee?: {
    id: string;
    fullName: string;
    employeeId: string;
    employeeNo: string;
    basicSalary: string;
    divisionCode?: string;
  };
  cycle?: PayrollCycle;
  earnings: PayrollEarning[];
  deductions: PayrollDeduction[];
  adjustments?: PayrollAdjustment[];
  confirmation?: { id: string; confirmedAt: string } | null;
};

export type PaginatedResponse<T> = {
  items: T[];
  totalCount: number;
  page: number;
  limit: number;
  totalPages: number;
};

export type EpfReport = {
  employeeId: string;
  employeeNo: string;
  fullName: string;
  basicSalary: string;
  epfEmployee: string;
  epfEmployer: string;
  totalEpf: string;
  isExpat: boolean;
  resignationDate: string | null;
};

export type EtfReport = {
  employeeId: string;
  employeeNo: string;
  fullName: string;
  basicSalary: string;
  etfEmployer: string;
  isExpat: boolean;
  resignationDate: string | null;
};

export type NoPayReport = {
  employeeId: string;
  employeeNo: string;
  fullName: string;
  noPayAmount: string;
  isExpat: boolean;
  resignationDate: string | null;
};

export type BankFileRow = {
  division: string;
  employeeNo: string;
  fullName: string;
  nicOrPassport: string;
  address: string;
  bankName: string | null;
  bankCode: string | null;
  branchName: string | null;
  branchCode: string | null;
  swiftCode: string | null;
  accountNo: string | null;
};

export type HeadCountRow = {
  division: string;
  employeeNo: string;
  fullName: string;
  nicOrPassport: string;
  isExpat: boolean;
  groupDateOfJoin: string | null;
  resignationDate: string | null;
};

export type ExpatLocalRow = {
  division: string;
  expatCount: number;
  localCount: number;
  totalCount: number;
};

export type VarFixedPayInputRow = {
  payItem: string;
  kind: "Fixed" | "Variable";
  headCount: number;
  amount: string;
};

export type ResignationReportRow = {
  division: string;
  employeeNo: string | null;
  fullName: string | null;
  designation: string | null;
  dateOfResignation: string | null;
  inactivationType: "Resignation" | "Termination" | "VOP";
  reason: string | null;
};

export type NewRecruitmentRow = {
  division: string;
  employeeNo: string;
  nameWithInitials: string | null;
  fullName: string;
  permanentAddress: string | null;
  residentialAddress: string | null;
  dateOfBirth: string | null;
  nicNumber: string | null;
  passportNumber: string | null;
  gender: string | null;
  civilStatus: string | null;
  email: string | null;
  mobileNumber: string | null;
  dateOfJoin: string | null;
  probationEndDate: string | null;
  designation: string | null;
  basicSalary: string;
  attendanceAllowancePerDay: string;
  conveyanceAllowanceFixed: string;
  otherAllowances: string | null;
};

export type IncrementReportRow = {
  division: string;
  epfNo: string | null;
  nameWithInitials: string | null;
  groupJoinDate: string | null;
  previousDesignation: string | null;
  revisedDesignation: string | null;
  previousBasic: string;
  incrementAmount: string;
  revisedBasic: string;
  effectiveDate: string | null;
};

export type BankPaymentSummaryReport = {
  usd: { total: string; count: number };
  lkr: { total: string; count: number };
  usdSampath: { total: string; count: number };
  usdOther: { total: string; count: number };
  cashMode: { total: string; count: number };
  zeroSalaryCount: number;
  totalBankTransfers: { total: string; count: number };
};

export type SummaryDivisionRow = {
  division: string;
  headCount: number;
  basicSalary: string;
  conveyanceAllowance: string;
  conveyanceAdj: string;
  noPay: string;
  phOt: string;
  salaryAdjustment: string;
  overTime: string;
  edpIncentive: string;
  additionalDayPayment: string;
  epfEmployee: string;
  stampDuty: string;
  grossSalary: string;
  totalDeduction: string;
  netSalary: string;
  totalEpf: string;
  epfEmployer: string;
  etfEmployer: string;
};

export type SummaryReport = {
  cycle: PayrollCycle;
  divisions: SummaryDivisionRow[];
  totals: Omit<SummaryDivisionRow, "division">;
};

export type DivisionRule = {
  id: string;
  version: number;
  status: "ACTIVE" | "SUPERSEDED";
  effectiveDate: string;
  otMultiplier: number;
  doubleOtMultiplier: number;
  phMultiplier: number;
  edpMultiplier: number;
  mercantileMultiplier: number;
  poyaMultiplier: number;
  offDayMultiplier: number;
  workingDaysPerMonth: number;
  workingHoursPerMonth: number;
  gracePeriodMinutes: number;
  lateDeductionMode: "NO_DEDUCTION" | "PER_MINUTE" | "FIXED";
  lateDeductionValue: number;
  earlyDeductionMode: "NO_DEDUCTION" | "PER_MINUTE" | "FIXED";
  earlyDeductionValue: number;
  epfEmployeeRate: number;
  epfEmployerRate: number;
  etfEmployerRate: number;
  roundingMode: string;
  createdBy: string;
  createdAt: string;
};

export type BankFile = {
  id: string;
  cycleId: string;
  fileName: string;
  fileVersion: number;
  bankName?: string;
  generatedBy: string;
  filePath?: string;
  createdAt: string;
};

/* -------------------------------------------------------------------------- */
/*                        NEW WORKFLOW TYPES                                   */
/* -------------------------------------------------------------------------- */

export type ChecklistItemKey =
  | "RECRUITMENT_CHANGES"
  | "RESIGNATION_TERMINATION"
  | "MASTER_DATA_UPDATES"
  | "SALARY_INCREMENTS"
  | "ALLOWANCE_CHANGES"
  | "LOAN_DEDUCTIONS";

export type ChecklistStatus = "PENDING" | "VERIFIED" | "FLAGGED";

export type PayrollReviewChecklist = {
  id: string;
  cycleId: string;
  item: ChecklistItemKey;
  status: ChecklistStatus;
  note?: string;
  updatedBy?: string;
  updatedAt: string;
};

export type ReviewerAssignment = {
  id: string;
  subdivisionCode: string;
  reviewerId: string;
  assignedBy: string;
  createdAt: string;
  reviewer?: { id: string; name: string; email: string };
};

export type ExceptionType = "DISCREPANCY" | "MISSING_PAYROLL";
export type ExceptionStatus = "OPEN" | "RESOLVED";

export type PayrollException = {
  id: string;
  cycleId: string;
  employeeId: string;
  type: ExceptionType;
  description: string;
  status: ExceptionStatus;
  raisedBy: string;
  resolvedBy?: string;
  resolvedAt?: string;
  resolutionNote?: string;
  createdAt: string;
  employee?: { id: string; fullName: string; employeeNo: string };
};

export type PayrollConfirmation = {
  id: string;
  payrollId: string;
  employeeId: string;
  cycleId: string;
  confirmedAt?: string;
  reminderSentAt?: string;
  reminderCount: number;
  escalatedAt?: string;
  createdAt: string;
};

/* -------------------------------------------------------------------------- */
/*                        PAYROLL CYCLE SCHEDULE APIs                         */
/* -------------------------------------------------------------------------- */

export type PayrollCycleSchedule = {
  lobCode: string;
  lobName: string;
  cycleStartDay: number | null;
  cycleEndDay: number | null;
};

export const setPayrollCycleSchedule = async (data: {
  cycleStartDay: number;
  cycleEndDay: number;
  subdivisionCode?: string;
}) =>
  fetchData({
    endpoint: "/payroll-cycles/schedule",
    method: "POST",
    cache: "no-store",
    data,
  }) as Promise<{ success: boolean; data: PayrollCycleSchedule }>;

export const getPayrollCycleSchedule = async (subdivisionCode?: string) =>
  fetchData({
    endpoint: `/payroll-cycles/schedule${subdivisionCode ? `?subdivisionCode=${encodeURIComponent(subdivisionCode)}` : ""}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: PayrollCycleSchedule | null }>;

export const removePayrollCycleSchedule = async (subdivisionCode?: string) =>
  fetchData({
    endpoint: "/payroll-cycles/schedule",
    method: "DELETE",
    data: subdivisionCode ? { subdivisionCode } : undefined,
  }) as Promise<{ success: boolean; data: PayrollCycleSchedule }>;

/* -------------------------------------------------------------------------- */
/*                            PAYROLL CYCLE APIs                              */
/* -------------------------------------------------------------------------- */

export const createPayrollCycle = async (month: number, year: number, subdivisionCode?: string, cycleStartDay?: number, cycleEndDay?: number) =>
  fetchData({
    endpoint: "/payroll-cycles",
    method: "POST",
    cache: "no-store",
    data: {
      month,
      year,
      ...(subdivisionCode && { subdivisionCode }),
      ...(cycleStartDay && { cycleStartDay }),
      ...(cycleEndDay && { cycleEndDay }),
    },
  }) as Promise<{ success: boolean; data: PayrollCycle }>;

export const listPayrollCycles = async (params?: {
  page?: number;
  limit?: number;
  status?: PayrollStatus;
  month?: number;
  year?: number;
  subdivisionCode?: string;
}) => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.status) query.set("status", params.status);
  if (params?.month) query.set("month", String(params.month));
  if (params?.year) query.set("year", String(params.year));
  if (params?.subdivisionCode) query.set("subdivisionCode", params.subdivisionCode);
  return fetchData({
    endpoint: `/payroll-cycles?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: PaginatedResponse<PayrollCycle> }>;
};

export const getPayrollCycleById = async (id: string) =>
  fetchData({
    endpoint: `/payroll-cycles/${id}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: PayrollCycle }>;

export const getCurrentCycleStartDate = async (month?: number, year?: number, subdivisionCode?: string) => {
  const query = new URLSearchParams();
  if (month) query.set("month", String(month));
  if (year) query.set("year", String(year));
  if (subdivisionCode) query.set("subdivisionCode", subdivisionCode);
  return fetchData({
    endpoint: `/payroll-cycles/current-start-date?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: { startDate: string | null } }>;
};

export const advancePayrollCycle = async (
  id: string,
  action: "APPROVED" | "REJECTED",
  comment?: string,
) =>
  fetchData({
    endpoint: `/payroll-cycles/${id}/advance`,
    method: "POST",
    cache: "no-store",
    data: { action, comment },
  }) as Promise<{ success: boolean; data: PayrollCycle }>;

export const markCycleAsPaid = async (id: string) =>
  fetchData({
    endpoint: `/payroll-cycles/${id}/mark-paid`,
    method: "POST",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: PayrollCycle }>;

export const updatePayPeriod = async (id: string, startDate: string, endDate: string) =>
  fetchData({
    endpoint: `/payroll-cycles/${id}/pay-period`,
    method: "PATCH",
    cache: "no-store",
    data: { startDate, endDate },
  }) as Promise<{ success: boolean; data: PayrollCycle }>;

export type SubdivisionOption = {
  id: string;
  lobCode: string;
  lobName: string;
  divisionId: string;
  shiftTime?: string[];
  division?: { companyName: string; productCode: string };
};

export const getPayrollSubdivisions = async () =>
  fetchData({
    endpoint: "/payroll-cycles/subdivisions",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: SubdivisionOption[] }>;

export function exportHealthCheckCompletionReport(params: {
  subdivisionCode: string;
  fromDate?: string;
  toDate?: string;
}) {
  const qs = new URLSearchParams();
  qs.set("subdivisionCode", params.subdivisionCode);
  if (params.fromDate) qs.set("fromDate", params.fromDate);
  if (params.toDate) qs.set("toDate", params.toDate);
  return fetchData({
    endpoint: `/payroll/reports/health-check-completion/export?${qs.toString()}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  }) as Promise<Blob>;
}

export function previewHealthCheckCompletionReport(params: {
  subdivisionCode: string;
  fromDate?: string;
  toDate?: string;
}) {
  const qs = new URLSearchParams();
  qs.set("subdivisionCode", params.subdivisionCode);
  if (params.fromDate) qs.set("fromDate", params.fromDate);
  if (params.toDate) qs.set("toDate", params.toDate);
  return fetchData({
    endpoint: `/payroll/reports/health-check-completion/preview?${qs.toString()}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: HealthCheckCompletionPreviewRow[] }>;
}

export interface HealthCheckCompletionPreviewRow {
  subdivision: string;
  employeeNo: string;
  fullName: string;
  nicOrPassport: string;
  appointmentDate: string;
  appointmentTime: string;
}

export type InternalTransferReportStatusFilter = "COMPLETED" | "IN_PROGRESS" | "ALL";

export interface InternalTransferReportRow {
  id: string;
  source: "TRANSFER_REQUEST" | "TRANSFER_HISTORY";
  status: "Completed" | "In Progress";
  employeeNo: string;
  fullName: string;
  nicOrPassport: string;
  employmentStatus: string;
  currentDivision: string;
  currentClientLob: string;
  currentSubdivision: string;
  currentDepartment: string;
  currentDesignation: string;
  currentReportingManager: string;
  newDivision: string;
  newClientLob: string;
  newSubdivision: string;
  newDepartment: string;
  newDesignation: string;
  newReportingManager: string;
  effectiveDate: string;
  requestDate: string;
  reason: string;
  transferType: string;
}

export interface InternalTransferReportParams {
  month: number;
  year: number;
  divisionId?: string;
  subdivisionCode?: string;
  status?: InternalTransferReportStatusFilter;
}

function buildInternalTransferQueryString(params: InternalTransferReportParams): string {
  const qs = new URLSearchParams();
  qs.set("month", String(params.month));
  qs.set("year", String(params.year));
  if (params.divisionId && params.divisionId !== "__ALL__") {
    qs.set("divisionId", params.divisionId);
  }
  if (params.subdivisionCode && params.subdivisionCode !== "__ALL__") {
    qs.set("subdivisionCode", params.subdivisionCode);
  }
  if (params.status) {
    qs.set("status", params.status);
  }
  return qs.toString();
}

export function previewInternalTransfersReport(params: InternalTransferReportParams) {
  return fetchData({
    endpoint: `/payroll/reports/internal-transfers/preview?${buildInternalTransferQueryString(params)}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: InternalTransferReportRow[] }>;
}

export function exportInternalTransfersReport(params: InternalTransferReportParams) {
  return fetchData({
    endpoint: `/payroll/reports/internal-transfers/export?${buildInternalTransferQueryString(params)}`,
    method: "GET",
    cache: "no-store",
    responseType: "blob",
  }) as Promise<Blob>;
}

export const getCycleApprovals = async (id: string) =>
  fetchData({
    endpoint: `/payroll-cycles/${id}/approvals`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: PayrollApproval[] }>;

/* -------------------------------------------------------------------------- */
/*                          PAYROLL ATTENDANCE APIs                           */
/* -------------------------------------------------------------------------- */

export const submitAttendance = async (
  cycleId: string,
  attendances: {
    employeeId: string;
    noPayDays: number;
    otHours: number;
    doubleOtHours: number;
    phDays: number;
    edpDays: number;
    daysPresent?: number;
    daysAbsent?: number;
    leavePaid?: number;
    leaveUnpaid?: number;
    lateMinutes?: number;
    earlyMinutes?: number;
    lateDeductionAmount?: number;
    mercantileDays?: number;
    poyaDays?: number;
    offDaysWorked?: number;
    incentiveAmount?: number;
    variableAllowanceAmount?: number;
    conveyanceAllowanceAmount?: number;
    balanceAnnualLeaveDays?: number;
    earnedLeaveDays?: number;
    stampDutyOverride?: number;
    salaryAdjustmentArrears?: number;
    noPayArrears?: number;
    timeIn?: string;
    timeOut?: string;
    loanDeduction?: number;
  }[],
) =>
  fetchData({
    endpoint: "/payroll-attendance",
    method: "POST",
    cache: "no-store",
    data: { cycleId, attendances },
  }) as Promise<{ success: boolean; data: PayrollAttendance[] }>;

export const getAttendanceByCycle = async (cycleId: string) =>
  fetchData({
    endpoint: `/payroll-attendance?cycleId=${cycleId}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: PayrollAttendance[] }>;

export type CycleEmployee = {
  id: string;
  employeeId: string | null;
  employeeNo: string | null;
  fullName: string;
  nicOrPassport: string;
  basicSalary: string;
  commencementDate: string;
  dateOfInactive: string | null;
  shiftTime: string;
  proRateFactor: number;
  bankAccountNumber: string | null;
  bankName: string | null;
  bankCode: string | null;
  branchCode: string | null;
  accountHolderName: string | null;
};

export const getEmployeesForCycle = async (cycleId: string) =>
  fetchData({
    endpoint: `/payroll-attendance/employees?cycleId=${cycleId}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: CycleEmployee[] }>;

export const validateAttendance = async (cycleId: string) =>
  fetchData({
    endpoint: `/payroll-attendance/validate/${cycleId}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: AttendanceValidationResult }>;

export const uploadAttendanceCsv = async (cycleId: string, file: File) => {
  const formData = new FormData();
  formData.append("file", file);
  const res = await submitFormData({
    endpoint: `/payroll-attendance/upload/${cycleId}`,
    formData,
  });
  if (!res.data?.success) throw new Error(res.data?.message || "Upload failed");
  return res.data as {
    success: boolean;
    data: {
      parsed: {
        employeeId: string;
        employeeNo: string;
        fullName: string;
        nicOrPassport: string;
        shiftTime?: string | null;
        bankAccountNumber?: string | null;
        noPayDays: number;
        otHours: number;
        doubleOtHours: number;
        phDays: number;
        edpDays: number;
        daysPresent?: number;
        daysAbsent?: number;
        leavePaid?: number;
        leaveUnpaid?: number;
        lateMinutes?: number;
        earlyMinutes?: number;
        lateDeductionAmount?: number;
        timeIn?: string;
        timeOut?: string;
      }[];
      skippedNicOrPassports: string[];
    };
  };
};

/* -------------------------------------------------------------------------- */
/*                            PAYROLL CALC APIs                               */
/* -------------------------------------------------------------------------- */

export const calculatePayroll = async (cycleId: string) =>
  fetchData({
    endpoint: `/payroll/calculate/${cycleId}`,
    method: "POST",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: any[] }>;

export const getPayrollsByCycle = async (
  cycleId: string,
  params?: { page?: number; limit?: number },
) => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  return fetchData({
    endpoint: `/payroll/by-cycle/${cycleId}?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: PaginatedResponse<Payroll> }>;
};

export const getPayrollById = async (id: string) =>
  fetchData({
    endpoint: `/payroll/${id}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: Payroll }>;

export const getPayslipByEmployee = async (
  employeeId: string,
  params?: { page?: number; limit?: number },
) => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  return fetchData({
    endpoint: `/payroll/payslip/${employeeId}?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: Payroll[] }>;
};

export const deletePayroll = async (id: string) =>
  fetchData({
    endpoint: `/payroll/${id}`,
    method: "DELETE",
    cache: "no-store",
  }) as Promise<{ success: boolean; message: string }>;

export const downloadPayslipPdf = async (payrollId: string): Promise<Blob> => {
  const BASE_URL = process.env.NEXT_PUBLIC_API_URL;
  const res = await fetch(`${BASE_URL}/payroll/payslip-pdf/${payrollId}`, {
    method: "GET",
    credentials: "include",
  });
  if (!res.ok) throw new Error(`PDF download failed: ${res.statusText}`);
  return res.blob();
};

export const getHrisChanges = async (cycleId: string) =>
  fetchData({
    endpoint: `/payroll-cycles/${cycleId}/hris-changes`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: { employeeId: string; fullName: string; employeeNo: string; changedAt: string }[] }>;

/* -------------------------------------------------------------------------- */
/*                         PAYROLL ADJUSTMENT APIs                            */
/* -------------------------------------------------------------------------- */

export const createAdjustment = async (data: {
  payrollId: string;
  field: string;
  newValue: string;
  reason: string;
}) =>
  fetchData({
    endpoint: "/payroll-adjustments",
    method: "POST",
    cache: "no-store",
    data,
  }) as Promise<{ success: boolean; data: PayrollAdjustment }>;

export const getAdjustmentsByPayroll = async (payrollId: string) =>
  fetchData({
    endpoint: `/payroll-adjustments/${payrollId}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: PayrollAdjustment[] }>;

/* -------------------------------------------------------------------------- */
/*                          DIVISION RULE APIs                                */
/* -------------------------------------------------------------------------- */

export const createDivisionRule = async (data: {
  effectiveDate: string;
  otMultiplier?: number;
  doubleOtMultiplier?: number;
  phMultiplier?: number;
  edpMultiplier?: number;
  mercantileMultiplier?: number;
  poyaMultiplier?: number;
  offDayMultiplier?: number;
  workingDaysPerMonth?: number;
  workingHoursPerMonth?: number;
  gracePeriodMinutes?: number;
  lateDeductionMode?: string;
  lateDeductionValue?: number;
  earlyDeductionMode?: string;
  earlyDeductionValue?: number;
  epfEmployeeRate?: number;
  epfEmployerRate?: number;
  etfEmployerRate?: number;
  roundingMode?: string;
}) =>
  fetchData({
    endpoint: "/payroll-rules",
    method: "POST",
    cache: "no-store",
    data,
  }) as Promise<{ success: boolean; data: DivisionRule }>;

export const getAllRules = async (params?: { page?: number }) => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  return fetchData({
    endpoint: `/payroll-rules?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: { items: DivisionRule[]; total: number; page: number; limit: number } }>;
};

export const getActiveRule = async () =>
  fetchData({
    endpoint: "/payroll-rules/active",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: DivisionRule }>;

export const getRuleById = async (id: string) =>
  fetchData({
    endpoint: `/payroll-rules/${id}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: DivisionRule }>;

/* -------------------------------------------------------------------------- */
/*                            BANK FILE APIs                                  */
/* -------------------------------------------------------------------------- */

export type BankFormat = "GENERIC" | "BOC" | "SAMPATH" | "HNB" | "PEOPLES";

export const generateBankFile = async (cycleId: string, bankName?: string, format: BankFormat = "GENERIC") =>
  fetchData({
    endpoint: "/payroll-bank-files/generate",
    method: "POST",
    cache: "no-store",
    data: { cycleId, bankName, format },
    responseType: "blob",
  }) as Promise<Blob>;

export const getBankFilesByCycle = async (cycleId: string) =>
  fetchData({
    endpoint: `/payroll-bank-files/cycle/${cycleId}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: BankFile[] }>;

/* -------------------------------------------------------------------------- */
/*                            REPORTS APIs                                    */
/* -------------------------------------------------------------------------- */

export const getPayrollReport = async (
  cycleId: string,
  type: "EPF" | "ETF" | "NoPay" | "Summary" | "HeadCount" | "BankFile" | "BankPaymentSummary" | "VarFixedPayInputs" | "ExpatLocal" | "NewRecruitment" | "Resignation",
) =>
  fetchData({
    endpoint: `/payroll/reports/${cycleId}?type=${type}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{
    success: boolean;
    data: EpfReport[] | EtfReport[] | NoPayReport[] | SummaryReport | BankPaymentSummaryReport | VarFixedPayInputRow[] | ExpatLocalRow[] | NewRecruitmentRow[] | ResignationReportRow[];
  }>;

export const getCompanyPayrollReport = async (
  divisionId: string,
  month: number,
  year: number,
  type: "EPF" | "ETF" | "NoPay" | "Summary" | "HeadCount" | "BankPaymentSummary" | "VarFixedPayInputs" | "ExpatLocal" | "NewRecruitment" | "IncrementReport",
) =>
  fetchData({
    endpoint: `/payroll/reports/company?divisionId=${divisionId}&month=${month}&year=${year}&type=${type}`,
    method: "GET",
    cache: "no-store",
  });

/* -------------------------------------------------------------------------- */
/*                              ROSTER APIs                                   */
/* -------------------------------------------------------------------------- */

export const upsertRoster = async (
  subdivisionCode: string,
  data: {
    shiftStartTime: string;
    shiftEndTime: string;
    workingDays: number[];
    phTreatment: string;
    brandName?: string;
    logoUrl?: string;
  },
) =>
  fetchData({
    endpoint: `/payroll-rosters/${subdivisionCode}`,
    method: "PUT",
    cache: "no-store",
    data,
  }) as Promise<{ success: boolean; data: Roster }>;

export const getRoster = async (subdivisionCode: string) =>
  fetchData({
    endpoint: `/payroll-rosters/${subdivisionCode}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: Roster }>;

/* -------------------------------------------------------------------------- */
/*                      REVIEWER ASSIGNMENT APIs                               */
/* -------------------------------------------------------------------------- */

export const listPayrollReviewers = async () =>
  fetchData({
    endpoint: "/payroll-cycles/reviewers/list",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: { id: string; name: string; email: string }[] }>;

export const assignReviewer = async (subdivisionCode: string, reviewerUserId: string) =>
  fetchData({
    endpoint: "/payroll-cycles/reviewer-assignments",
    method: "POST",
    cache: "no-store",
    data: { subdivisionCode, reviewerId: reviewerUserId },
  }) as Promise<{ success: boolean; data: ReviewerAssignment }>;

export const getReviewerAssignment = async (subdivisionCode: string) =>
  fetchData({
    endpoint: `/payroll-cycles/reviewer-assignments/${subdivisionCode}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: ReviewerAssignment | null }>;

/* -------------------------------------------------------------------------- */
/*                        REVIEW CHECKLIST APIs                                */
/* -------------------------------------------------------------------------- */

export const updateChecklistItem = async (
  cycleId: string,
  item: ChecklistItemKey,
  status: ChecklistStatus,
  note?: string,
) =>
  fetchData({
    endpoint: `/payroll-cycles/${cycleId}/checklist`,
    method: "PUT",
    cache: "no-store",
    data: { item, status, note },
  }) as Promise<{ success: boolean; data: PayrollReviewChecklist }>;

export const getChecklist = async (cycleId: string) =>
  fetchData({
    endpoint: `/payroll-cycles/${cycleId}/checklist`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: { cycleId: string; isComplete: boolean; items: PayrollReviewChecklist[] } }>;

/* -------------------------------------------------------------------------- */
/*                         PAYROLL SHEET PDF API                              */
/* -------------------------------------------------------------------------- */

export const downloadPayrollSheet = async (cycleId: string): Promise<Blob> => {
  const BASE_URL = process.env.NEXT_PUBLIC_API_URL;
  const res = await fetch(`${BASE_URL}/payroll/sheet/${cycleId}`, {
    method: "GET",
    credentials: "include",
  });
  if (!res.ok) throw new Error(`Payroll sheet download failed: ${res.statusText}`);
  return res.blob();
};

export const downloadPayrollSheetExcel = async (cycleId: string): Promise<Blob> => {
  const BASE_URL = process.env.NEXT_PUBLIC_API_URL;
  const res = await fetch(`${BASE_URL}/payroll/sheet-excel/${cycleId}`, {
    method: "GET",
    credentials: "include",
  });
  if (!res.ok) throw new Error(`Payroll sheet Excel download failed: ${res.statusText}`);
  return res.blob();
};

/* -------------------------------------------------------------------------- */
/*                      PAYROLL CONFIRMATION APIs                              */
/* -------------------------------------------------------------------------- */

export const confirmPayroll = async (payrollId: string) =>
  fetchData({
    endpoint: `/payroll-exceptions/confirm/${payrollId}`,
    method: "POST",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: PayrollConfirmation }>;

export const getConfirmationStatus = async (cycleId: string) =>
  fetchData({
    endpoint: `/payroll-exceptions/confirmation-status/${cycleId}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{
    success: boolean;
    data: {
      total: number;
      confirmed: number;
      unconfirmed: number;
      confirmations: PayrollConfirmation[];
    };
  }>;

/* -------------------------------------------------------------------------- */
/*                        PAYROLL EXCEPTION APIs                               */
/* -------------------------------------------------------------------------- */

export const raiseException = async (data: {
  cycleId: string;
  employeeId: string;
  type: ExceptionType;
  description: string;
}) =>
  fetchData({
    endpoint: "/payroll-exceptions",
    method: "POST",
    cache: "no-store",
    data,
  }) as Promise<{ success: boolean; data: PayrollException }>;

export const getExceptionsByCycle = async (cycleId: string) =>
  fetchData({
    endpoint: `/payroll-exceptions/cycle/${cycleId}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: PayrollException[] }>;

export const resolveException = async (id: string, resolutionNote: string) =>
  fetchData({
    endpoint: `/payroll-exceptions/${id}/resolve`,
    method: "PATCH",
    cache: "no-store",
    data: { resolutionNote },
  }) as Promise<{ success: boolean; data: PayrollException }>;

export const getPayrollSidebarStats = async () =>
  fetchData({
    endpoint: "/payroll/sidebar-stats",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: { pendingDiscontinuations: number } }>;
