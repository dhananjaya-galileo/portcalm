import { fetchData, submitFormData } from "..";
import { OfficialLetterRequest, OfficialLetterType } from "../employee/officialLetter";

/** HR Ops fetches requests approved by HRBP, awaiting letter generation */
export const getPendingGenerationRequests = async (): Promise<{
  success: boolean;
  data: OfficialLetterRequest[];
}> => {
  return fetchData({
    endpoint: "/official-letter/hr-ops/pending",
    method: "GET",
    cache: "no-store",
  }) as any;
};

/** HR Ops fetches ALL official letter requests across all divisions */
export const getAllOfficialLetterRequests = async (): Promise<{
  success: boolean;
  data: OfficialLetterRequest[];
}> => {
  return fetchData({
    endpoint: "/official-letter/hr-ops/all",
    method: "GET",
    cache: "no-store",
  }) as any;
};

/** HR Ops uploads/generates the letter manually — marks as COMPLETED and notifies employee */
export const generateOfficialLetter = async (
  requestId: string,
  file: File,
): Promise<{ success: boolean; message: string; data: OfficialLetterRequest }> => {
  const formData = new FormData();
  formData.append("letter", file);
  return submitFormData({
    endpoint: `/official-letter/${requestId}/upload`,
    formData,
  }) as any;
};

/** HR Ops auto-generates letter from the matching docx template — no file needed */
export const generateOfficialLetterFromTemplate = async (
  requestId: string,
): Promise<{ success: boolean; message: string; data: OfficialLetterRequest }> => {
  return fetchData({
    endpoint: `/official-letter/${requestId}/generate`,
    method: "POST",
    cache: "no-store",
  }) as any;
};

/** HR Ops (or the approver, see api/executives/officialLetter) rejects a request; the reason is mandatory */
export const rejectOfficialLetter = async (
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

/** HR Ops fetches all active letter types for the generate dialog */
export const getHrOpsLetterTypes = async (): Promise<{
  success: boolean;
  data: OfficialLetterType[];
}> => {
  return fetchData({
    endpoint: "/official-letter/types?onlyActive=true",
    method: "GET",
    cache: "no-store",
  }) as any;
};

/** HR Ops raises a letter request on behalf of an employee */
export const raiseLetterForEmployee = async (data: {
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
