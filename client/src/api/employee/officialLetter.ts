import { fetchData } from "..";

export type OfficialLetterStatus =
  | "PENDING_GENERATION"
  | "PENDING_APPROVAL"
  | "COMPLETED"
  | "REJECTED"
  | "CANCELLED"
  | "PENDING" // legacy
  | "PENDING_ER_APPROVAL" // legacy
  | "PENDING_HRBP_APPROVAL"; // legacy

export type OfficialLetterType = {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
  allowedRoles: string[];
  approverRole: string | null;
};

export type OfficialLetterRequest = {
  id: string;
  employeeId: string;
  letterTypeId: string;
  letterType: OfficialLetterType;
  employee?: {
    fullName: string;
    employeeId: string;
    employeeNo?: string;
  };
  divisionCode: string;
  subdivisionCode: string;
  reason?: string;
  initiatedBy?: string | null;
  initiatedByRole?: string | null;
  status: OfficialLetterStatus;
  // ER approval
  erApprovedBy?: string;
  erApprovedAt?: string;
  erApprovedByName?: string | null;
  // HRBP approval
  hrbpApprovedBy?: string;
  hrbpApprovedAt?: string;
  hrbpApprovedByName?: string | null;
  // HR Ops generation
  fileKey?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  uploadedAt?: string;
  uploadedBy?: string;
  uploadedByName?: string | null;
  fileUrl?: string | null;
  // Approval (dynamic role — set by super admin on letter type)
  approvedBy?: string | null;
  approvedAt?: string | null;
  // Rejection (HR Ops at generation or the approver at approval)
  rejectedBy?: string | null;
  rejectedByRole?: string | null;
  rejectedAt?: string | null;
  rejectionReason?: string | null;
  // Cancel / withdraw (decided by the Division Head)
  cancelWithdrawType?: "CANCEL" | "WITHDRAW" | null;
  cancelWithdrawStatus?: "NONE" | "PENDING_APPROVAL";
  cancelWithdrawReason?: string | null;
  cancelWithdrawRequestedByRole?: string | null;
  cancelWithdrawRequestedAt?: string | null;
  cancelWithdrawDecisionAt?: string | null;
  cancelWithdrawDecisionComment?: string | null;
  cancelWithdrawRequestedByName?: string | null;
  cancelWithdrawDecisionByName?: string | null;
  // Employee acknowledgement
  isAcknowledged?: boolean;
  acknowledgedAt?: string | null;
  createdAt: string;
};

/** Fetch active letter types — shown to employee in the request form dropdown */
export const getActiveLetterTypes = async (): Promise<{
  success: boolean;
  data: OfficialLetterType[];
}> => {
  return fetchData({
    endpoint: "/official-letter/types?onlyActive=true",
    method: "GET",
    cache: "no-store",
  }) as any;
};

/** Employee raises a new official letter request */
export const raiseOfficialLetterRequest = async (data: {
  letterTypeId: string;
  reason?: string;
}): Promise<{ success: boolean; message: string; data: OfficialLetterRequest }> => {
  return fetchData({
    endpoint: "/official-letter/request",
    method: "POST",
    data,
    cache: "no-store",
  }) as any;
};

/** Employee fetches their own requests */
export const getMyOfficialLetterRequests = async (): Promise<{
  success: boolean;
  data: OfficialLetterRequest[];
}> => {
  return fetchData({
    endpoint: "/official-letter/my-requests",
    method: "GET",
    cache: "no-store",
  }) as any;
};

/** Employee acknowledges a completed letter */
export const acknowledgeOfficialLetterRequest = async (
  requestId: string,
): Promise<{ success: boolean; message: string; data: OfficialLetterRequest }> => {
  return fetchData({
    endpoint: `/official-letter/${requestId}/acknowledge`,
    method: "PATCH",
    cache: "no-store",
  }) as any;
};

/** Requester (employee, Division ER, HRBP, HRBP Head, Division Head) cancels or withdraws a request that is not completed */
export const cancelOrWithdrawOfficialLetter = async (
  requestId: string,
  type: "CANCEL" | "WITHDRAW",
  reason: string,
): Promise<{ success: boolean; message: string; data: OfficialLetterRequest }> => {
  return fetchData({
    endpoint: `/official-letter/${requestId}/cancel-or-withdraw`,
    method: "POST",
    data: { type, reason },
    cache: "no-store",
  }) as any;
};
