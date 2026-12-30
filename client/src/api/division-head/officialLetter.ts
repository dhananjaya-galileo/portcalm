import { fetchData } from "..";
import { OfficialLetterRequest, OfficialLetterType } from "../employee/officialLetter";

/** Fetch active letter types for the raise-for-employee form (filtered to Division Head-allowed types) */
export const getActiveLetterTypesForDivisionHead = async (): Promise<{
  success: boolean;
  data: OfficialLetterType[];
}> => {
  return fetchData({
    endpoint: "/official-letter/types?onlyActive=true",
    method: "GET",
    cache: "no-store",
  }) as any;
};

/** Division Head fetches ALL official letter requests from their division (read-only) */
export const getAllOfficialLetterRequests = async (): Promise<{
  success: boolean;
  data: OfficialLetterRequest[];
}> => {
  return fetchData({
    endpoint: "/official-letter/er/all",
    method: "GET",
    cache: "no-store",
  }) as any;
};

/** Division Head raises a request on behalf of an employee */
export const raiseRequestForEmployee = async (data: {
  employeeId: string;
  letterTypeId: string;
  reason?: string;
}): Promise<{ success: boolean; message: string; data: OfficialLetterRequest }> => {
  return fetchData({
    endpoint: "/official-letter/raise-for-employee",
    method: "POST",
    data,
    cache: "no-store",
  }) as any;
};

/** Division Head: pending and decided cancel / withdraw requests in their scope */
export const getLetterCancelWithdrawals = async (): Promise<{
  success: boolean;
  data: OfficialLetterRequest[];
}> => {
  return fetchData({
    endpoint: "/official-letter/cancel-withdrawals",
    method: "GET",
    cache: "no-store",
  }) as any;
};

/** Division Head approves or rejects a pending cancel / withdraw request */
export const decideLetterCancelWithdraw = async (
  requestId: string,
  action: "approve" | "reject",
  comment?: string,
): Promise<{ success: boolean; message: string; data: OfficialLetterRequest }> => {
  return fetchData({
    endpoint: `/official-letter/${requestId}/cancel-withdraw/${action}`,
    method: "PATCH",
    data: { comment },
    cache: "no-store",
  }) as any;
};
