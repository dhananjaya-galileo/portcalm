import { fetchData } from "..";
import { OfficialLetterRequest } from "../employee/officialLetter";

/** HRBP fetches all official letter requests in their scope (read-only) */
export const getAllHrbpOfficialLetterRequests = async (): Promise<{
  success: boolean;
  data: OfficialLetterRequest[];
}> => {
  return fetchData({
    endpoint: "/official-letter/hrbp/all",
    method: "GET",
    cache: "no-store",
  }) as any;
};

/** HRBP raises a request on behalf of an employee */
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
