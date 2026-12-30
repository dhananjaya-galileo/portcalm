import { fetchData } from "..";
import { OfficialLetterRequest, OfficialLetterType } from "../employee/officialLetter";

/** Fetch active letter types for the raise-for-employee form (filtered to ER-allowed types) */
export const getActiveLetterTypesForEr = async (): Promise<{
  success: boolean;
  data: OfficialLetterType[];
}> => {
  return fetchData({
    endpoint: "/official-letter/types?onlyActive=true",
    method: "GET",
    cache: "no-store",
  }) as any;
};

/** Division ER fetches ALL official letter requests from their division (read-only) */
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

/** Division ER raises a request on behalf of an employee */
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
