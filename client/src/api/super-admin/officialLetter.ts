import { fetchData } from "..";
import { OfficialLetterType } from "../employee/officialLetter";

/** Super Admin: fetch all letter types */
export const getAllLetterTypes = async (): Promise<{
  success: boolean;
  data: OfficialLetterType[];
}> => {
  return fetchData({
    endpoint: "/official-letter/types",
    method: "GET",
    cache: "no-store",
  }) as any;
};

/** Super Admin: create a new letter type with allowed requester roles */
export const createLetterType = async (data: {
  name: string;
  code: string;
  allowedRoles: string[];
  approverRole?: string | null;
}): Promise<{ success: boolean; data: OfficialLetterType }> => {
  return fetchData({
    endpoint: "/official-letter/types",
    method: "POST",
    data,
    cache: "no-store",
  }) as any;
};

/** Super Admin: enable or disable a letter type */
export const toggleLetterType = async (
  id: string,
  isActive: boolean,
): Promise<{ success: boolean; data: OfficialLetterType }> => {
  return fetchData({
    endpoint: `/official-letter/types/${id}/toggle`,
    method: "PATCH",
    data: { isActive },
    cache: "no-store",
  }) as any;
};

/** Super Admin: update which roles can request a letter type */
export const updateLetterTypeRoles = async (
  id: string,
  allowedRoles: string[],
): Promise<{ success: boolean; data: OfficialLetterType }> => {
  return fetchData({
    endpoint: `/official-letter/types/${id}/roles`,
    method: "PATCH",
    data: { allowedRoles },
    cache: "no-store",
  }) as any;
};

/** Super Admin: update who approves (and signs) a letter type */
export const updateLetterTypeApprover = async (
  id: string,
  approverRole: string | null,
): Promise<{ success: boolean; data: OfficialLetterType }> => {
  return fetchData({
    endpoint: `/official-letter/types/${id}/approver`,
    method: "PATCH",
    data: { approverRole },
    cache: "no-store",
  }) as any;
};
