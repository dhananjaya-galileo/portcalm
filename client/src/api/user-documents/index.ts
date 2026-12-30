import { fetchData, submitFormData } from "..";

/**
 * Field name for user sign file upload (must match backend multer single() field).
 * Backend typically uses DOCUMENT_TYPES.USER_SIGN or "userSign".
 */
export const USER_SIGN_FIELD = "userSign";

export type UserDocument = {
  id: string;
  documentType?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  uploadedAt?: string;
  notes?: string;
  fileUrl?: string | null;
};

/**
 * List all user documents (sign, etc.) for the authenticated user.
 * Requires: VISA_TEAM, VISA_TEAM_HEAD, COO, CEO, SENIOR_MANAGER_HR, GM
 */
export const listUserDocuments = async () => {
  const res = await fetchData({
    endpoint: "/users/documents",
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/**
 * Upload a new user sign (PNG) document.
 * Requires: VISA_TEAM, VISA_TEAM_HEAD, COO, CEO, SENIOR_MANAGER_HR, GM
 */
export const uploadUserSign = async (file: File) => {
  const formData = new FormData();
  formData.append(USER_SIGN_FIELD, file);
  const res = await submitFormData({
    endpoint: "/users/documents/upload",
    formData,
    responseType: "json",
  });
  return res;
};

/**
 * Get a signed view URL for a document.
 * Returns the URL string or null. Backend returns { success, data: { document, url } }.
 * Requires: VISA_TEAM, VISA_TEAM_HEAD, COO, CEO, SENIOR_MANAGER_HR, GM
 */
export const getUserDocumentViewUrl = async (
  documentId: string
): Promise<string | null> => {
  const res = await fetchData({
    endpoint: `/users/documents/${documentId}/view`,
    method: "GET",
    cache: "no-store",
  });
  const data = res as {
    url?: string;
    signedUrl?: string;
    data?: { url?: string; signedUrl?: string; document?: unknown };
  };
  // Backend returns { success: true, data: { document, url } }
  return (
    data?.data?.url ??
    data?.data?.signedUrl ??
    data?.url ??
    data?.signedUrl ??
    null
  );
};

/**
 * Update/replace a user document (e.g. replace sign PNG).
 * Requires: VISA_TEAM, VISA_TEAM_HEAD, COO, CEO, SENIOR_MANAGER_HR, GM
 */
export const updateUserDocument = async (documentId: string, file: File) => {
  const formData = new FormData();
  formData.append(USER_SIGN_FIELD, file);
  const BASE_URL = process.env.NEXT_PUBLIC_API_URL;
  const response = await fetch(`${BASE_URL}/users/documents/${documentId}`, {
    method: "PUT",
    body: formData,
    credentials: "include",
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      (errorData as { message?: string })?.message || response.statusText
    );
  }
  return response.json();
};
