import { fetchData } from "..";
import { OfficialLetterRequest } from "../employee/officialLetter";

/** Fetch official letter requests pending approval for the caller's role */
export const getPendingApprovalRequests = async (): Promise<{
  success: boolean;
  data: OfficialLetterRequest[];
}> => {
  return fetchData({
    endpoint: "/official-letter/pending-approval",
    method: "GET",
    cache: "no-store",
  }) as any;
};

/** Fetch all official letters (pending + approved) for the caller's approver role */
export const getAllApproverRoleRequests = async (): Promise<{
  success: boolean;
  data: OfficialLetterRequest[];
}> => {
  return fetchData({
    endpoint: "/official-letter/approver/all",
    method: "GET",
    cache: "no-store",
  }) as any;
};

/** Reject a letter at the approval step; the reason is mandatory and the initiator is told */
export const rejectOfficialLetterAtApproval = async (
  requestId: string,
  reason: string,
): Promise<{ success: boolean; message: string; data: OfficialLetterRequest }> => {
  return fetchData({
    endpoint: `/official-letter/${requestId}/reject`,
    method: "PATCH",
    data: { reason },
    cache: "no-store",
  }) as any;
};

/** Approve a generated official letter — marks it COMPLETED and notifies the employee */
export const approveOfficialLetter = async (
  requestId: string,
): Promise<{ success: boolean; message: string; data: OfficialLetterRequest }> => {
  return fetchData({
    endpoint: `/official-letter/${requestId}/approve`,
    method: "PATCH",
    cache: "no-store",
  }) as any;
};
