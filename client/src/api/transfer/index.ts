import { fetchData } from "..";

// ─── Types ────────────────────────────────────────────────────────────────────

export type TransferStatus = "IN_PROGRESS" | "APPROVED" | "REJECTED" | "CANCELLED";

export type TransferStage =
  | "APPROVAL_CHAIN"
  | "AWAITING_LETTER_GENERATION"
  | "AWAITING_FINAL_APPROVAL"
  | "AWAITING_MOVE_OUT"
  | "AWAITING_MOVE_OUT_APPROVAL"
  | "AWAITING_MOVE_IN"
  | "AWAITING_ACTIVATION"
  | "COMPLETED";

export const TRANSFER_STAGE_LABELS: Record<TransferStage, string> = {
  APPROVAL_CHAIN: "Pending HRBP Head Approval",
  AWAITING_LETTER_GENERATION: "Awaiting Letter Generation",
  AWAITING_FINAL_APPROVAL: "Awaiting Final Approval",
  AWAITING_MOVE_OUT: "Awaiting Move-Out",
  AWAITING_MOVE_OUT_APPROVAL: "Awaiting Move-Out Approval",
  AWAITING_MOVE_IN: "Awaiting Move-In",
  AWAITING_ACTIVATION: "Awaiting Activation",
  COMPLETED: "Completed",
};


export type TransferMoveOutStatus = "PENDING_CHECKLIST" | "PENDING_OLD_DIVISION_HEAD_APPROVAL" | "APPROVED" | "REJECTED";
export type TransferMoveInStatus = "PENDING" | "SUBMITTED" | "ACTIVATED";

export interface TransferMoveOut {
  lastWorkingDate?: string | null;
  isSalaryAllowancesVerified: boolean;
  isReimbursementsCleared: boolean;
  isAssetsReturned: boolean;
  isPipApplicable: boolean;
  isPipCompleted: boolean;
  isDisciplinaryCasesReviewed: boolean;
  isOutstandingTasksCompleted: boolean;
  remarks?: string | null;
  status: TransferMoveOutStatus;
  submittedAt?: string | null;
  approvedAt?: string | null;
  approvalComment?: string | null;
}

export interface TransferMoveIn {
  joiningDate?: string | null;
  designationId?: string | null;
  reportingManagerUserId?: string | null;
  shiftTime?: string | null;
  departmentId?: string | null;
  revisedBasicSalary?: string | null;
  revisedGrade?: string | null;
  otherInfo?: string | null;
  revisedAllowances?: { allowanceType: string; amount: string; currencyType?: string }[] | null;
  status: TransferMoveInStatus;
  submittedAt?: string | null;
}

export interface TransferApprovalTransaction {
  id: string;
  stepOrder: number;
  role: string;
  action: string;
  actedBy: string;
  comment?: string | null;
  actedAt: string;
  /** Display name for this step: the real actor once acted, or the assigned approver while pending. */
  actorName?: string | null;
}

export interface TransferEmployee {
  id: string;
  fullName: string;
  employeeNo?: string | null;
  divisionCode: string;
  subdivisionCode?: string | null;
  designationId?: string | null;
  basicSalary?: string | null;
  grade?: string | null;
  department?: { id: string; name: string } | null;
  designation?: { id: string; title: string; level?: string | null } | null;
  allowances?: { allowanceType: string; amount: string; currencyType?: string }[];
}

export interface TransferDesignation {
  id: string;
  title: string;
  level?: string | null;
  department?: { id: string; name: string } | null;
}

export interface TransferRequest {
  id: string;
  employeeId: string;
  fromSubdivisionCode: string;
  toSubdivisionCode: string;
  initiatedBy: string;
  currentStepOrder: number;
  status: TransferStatus;
  stage?: TransferStage;
  newDesignationId?: string | null;
  newDesignation?: TransferDesignation | null;
  newBasicSalary?: string | null;
  newGrade?: string | null;
  transferDate?: string | null;
  transferLetterUrl?: string | null;
  effectiveTransferDate?: string | null;
  reason?: string | null;
  remarks?: string | null;
  letterFileKey?: string | null;
  letterGeneratedAt?: string | null;
  letterApprovedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  employee: TransferEmployee;
  transactions: TransferApprovalTransaction[];
  moveOut?: TransferMoveOut | null;
  moveIn?: TransferMoveIn | null;
  /** New division's configured shift options — only populated on the Move-In form fetch. */
  toSubdivision?: { lobCode: string; lobName: string; shiftTime: string[] } | null;
  /** Old-side Division Head's name — only populated on the Move-Out form fetch, once a checklist exists. */
  oldDivisionHeadName?: string | null;
  /**
   * Everything after the HRBP Head step (letter generation -> final approval
   * -> move-out -> move-in -> activation), computed server-side since only
   * HRBP Head and Final Approver leave a row in `transactions` — see
   * buildHistorySteps in transfer.service.ts. Only populated on the
   * HRBP/HRBP Head single-transfer fetch (getById); absent elsewhere.
   */
  historySteps?: TransferHistoryStep[];
}

export interface TransferHistoryStep {
  key: string;
  label: string;
  actorRole: string;
  actorName?: string | null;
  status: "APPROVED" | "REJECTED" | "PENDING" | "UPCOMING";
  actedAt?: string | null;
  comment?: string | null;
}

// ─── HRBP (initiator) ─────────────────────────────────────────────────────────

export interface TransferFormEmployee {
  id: string;
  fullName: string;
  employeeNo?: string | null;
  employeeId?: string | null;
  subdivisionCode: string;
  divisionCode: string;
  grade?: string | null;
  basicSalary?: string | null;
  department?: { id: string; name: string } | null;
  designation?: { id: string; title: string; level?: string | null } | null;
}

export interface TransferFormSubdivision {
  lobCode: string;
  lobName: string;
  division: { productCode: string; companyName: string };
}

export interface TransferFormData {
  mySubdivisions: TransferFormSubdivision[];
  employees: TransferFormEmployee[];
  subdivisions: TransferFormSubdivision[];
}

export const getTransferFormData = async () => {
  return fetchData({
    endpoint: "/transfer/hrbp/form-data",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: TransferFormData }>;
};

export const initiateTransfer = async (data: {
  employeeId: string;
  fromSubdivisionCode: string;
  toSubdivisionCode: string;
  remarks?: string;
  effectiveTransferDate: string;
  reason: string;
  newDesignationId?: string;
  newBasicSalary?: string;
  newGrade?: string;
}) => {
  return fetchData({
    endpoint: "/transfer/hrbp",
    method: "POST",
    data,
    cache: "no-store",
  });
};

export const getMyTransfers = async () => {
  return fetchData({
    endpoint: "/transfer/hrbp",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: TransferRequest[] }>;
};

export const getTransferById = async (id: string) => {
  return fetchData({
    endpoint: `/transfer/hrbp/${id}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: TransferRequest }>;
};

// ─── HRBP Head — the only approval before the letter stage ───────────────────

export const getHrbpHeadPendingTransfers = async () => {
  return fetchData({
    endpoint: "/transfer/hrbp-head/pending",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: TransferRequest[] }>;
};

export const getHrbpHeadTransferHistory = async () => {
  return fetchData({
    endpoint: "/transfer/hrbp-head/history",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: TransferRequest[] }>;
};

export const getHrbpHeadTransferById = async (id: string) => {
  return fetchData({
    endpoint: `/transfer/hrbp-head/${id}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: TransferRequest }>;
};

export const hrbpHeadApproveTransfer = async (id: string, comment?: string) => {
  return fetchData({
    endpoint: `/transfer/hrbp-head/${id}/approve`,
    method: "POST",
    data: { comment },
    cache: "no-store",
  });
};

export const hrbpHeadRejectTransfer = async (id: string, comment: string) => {
  return fetchData({
    endpoint: `/transfer/hrbp-head/${id}/reject`,
    method: "POST",
    data: { comment },
    cache: "no-store",
  });
};

// ─── Move-Out (current/old division ER, HRBP, Division Head) ─────────────────

export const getMoveOutPending = async () => {
  return fetchData({
    endpoint: "/transfer/move-out/pending",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: TransferRequest[] }>;
};

export const getMoveOutPendingApproval = async () => {
  return fetchData({
    endpoint: "/transfer/move-out/pending-approval",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: TransferRequest[] }>;
};

export const getMoveOutHistory = async () => {
  return fetchData({
    endpoint: "/transfer/move-out/history",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: TransferRequest[] }>;
};

export const getMoveOutById = async (id: string) => {
  return fetchData({
    endpoint: `/transfer/move-out/${id}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: TransferRequest }>;
};

export const submitMoveOutChecklist = async (
  id: string,
  data: {
    lastWorkingDate: string;
    isSalaryAllowancesVerified: boolean;
    isReimbursementsCleared: boolean;
    isAssetsReturned: boolean;
    isPipApplicable: boolean;
    isPipCompleted: boolean;
    isDisciplinaryCasesReviewed: boolean;
    isOutstandingTasksCompleted: boolean;
    remarks?: string;
  },
) => {
  return fetchData({
    endpoint: `/transfer/move-out/${id}/submit`,
    method: "POST",
    data,
    cache: "no-store",
  });
};

export const approveMoveOut = async (id: string, comment?: string) => {
  return fetchData({
    endpoint: `/transfer/move-out/${id}/approve`,
    method: "POST",
    data: { comment },
    cache: "no-store",
  });
};

export const rejectMoveOut = async (id: string, comment: string) => {
  return fetchData({
    endpoint: `/transfer/move-out/${id}/reject`,
    method: "POST",
    data: { comment },
    cache: "no-store",
  });
};

// ─── Move-In (new division ER, HRBP) ──────────────────────────────────────────

export const getMoveInPending = async () => {
  return fetchData({
    endpoint: "/transfer/move-in/pending",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: TransferRequest[] }>;
};

export const getMoveInHistory = async () => {
  return fetchData({
    endpoint: "/transfer/move-in/history",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: TransferRequest[] }>;
};

export const getMoveInById = async (id: string) => {
  return fetchData({
    endpoint: `/transfer/move-in/${id}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: TransferRequest }>;
};

export const submitMoveInForm = async (
  id: string,
  data: {
    joiningDate?: string;
    designationId?: string;
    reportingManagerUserId?: string;
    shiftTime?: string;
    departmentId?: string;
    revisedBasicSalary?: string;
    revisedGrade?: string;
    otherInfo?: string;
    revisedAllowances?: { allowanceType: string; amount: string; currencyType?: string }[];
  },
) => {
  return fetchData({
    endpoint: `/transfer/move-in/${id}/submit`,
    method: "POST",
    data,
    cache: "no-store",
  });
};

// ─── Internal Transfer Letter — Super Admin settings ─────────────────────────

export const ELIGIBLE_LETTER_APPROVER_ROLES = [
  "GM",
  "CEO",
  "COO",
  "SENIOR_MANAGER_HR",
  "GENERAL_HR_MANAGER",
] as const;

export interface InternalTransferLetterSettings {
  id: string;
  approverRole: string;
  updatedAt: string;
}

export const getInternalTransferLetterSettings = async () => {
  return fetchData({
    endpoint: "/transfer/settings",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: InternalTransferLetterSettings }>;
};

export const updateInternalTransferLetterSettings = async (approverRole: string) => {
  return fetchData({
    endpoint: "/transfer/settings",
    method: "PUT",
    data: { approverRole },
    cache: "no-store",
  }) as Promise<{ success: boolean; data: InternalTransferLetterSettings }>;
};

// ─── Internal Transfer Letter — HR Ops generation ─────────────────────────────

export const getPendingLetterGeneration = async () => {
  return fetchData({
    endpoint: "/transfer/hr-ops/letters/pending",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: TransferRequest[] }>;
};

export const getAllInternalTransferLetters = async () => {
  return fetchData({
    endpoint: "/transfer/hr-ops/letters/all",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: TransferRequest[] }>;
};

export const generateInternalTransferLetter = async (id: string) => {
  return fetchData({
    endpoint: `/transfer/hr-ops/letters/${id}/generate`,
    method: "POST",
    cache: "no-store",
  });
};

// ─── Internal Transfer Letter — Final approval (configured role) ─────────────

export const getPendingLetterFinalApproval = async () => {
  return fetchData({
    endpoint: "/transfer/final-approval/pending",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: TransferRequest[] }>;
};

export const getFinalApprovalHistory = async () => {
  return fetchData({
    endpoint: "/transfer/final-approval/history",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: TransferRequest[] }>;
};

export const approveInternalTransferLetter = async (id: string, signatureFile?: File) => {
  const { submitFormData } = await import("..");
  const formData = new FormData();
  if (signatureFile) formData.append("signature", signatureFile);
  const res = await submitFormData({
    endpoint: `/transfer/final-approval/${id}/approve`,
    formData,
  });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(res.data?.message ?? "Failed to approve letter");
  }
  return res.data;
};

export const rejectInternalTransferLetter = async (id: string, comment: string) => {
  return fetchData({
    endpoint: `/transfer/final-approval/${id}/reject`,
    method: "POST",
    data: { comment },
    cache: "no-store",
  });
};
