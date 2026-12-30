import { fetchData, submitFormData } from "..";

/** Document type field names for candidate uploads (must match backend). */
export const CANDIDATE_DOC_TYPES = {
  BANK_DETAILS: "bankDetails",
  ADDRESS_PROOF: "addressProof",
  POLICE_CLEARANCE: "policeClearance",
  OTHER_DOCUMENTS: "otherDocuments",
  POLICE_CLEARANCE_SPOUSE: "POL-CLEAR-SPOUSE",
  POLICE_CLEARANCE_CHILD: "POL-CLEAR-CHILD",
  POLICE_CLEARANCE_DEPENDENT: "POL-CLEAR-DEP",
  BIRTH_CERTIFICATE: "birthCertificate",
  EDUCATION_CERTIFICATE: "educationCertificate",
  GRAMASEVAKA: "gramasevaka",
} as const;

/** GET all documents for a candidate (requires candidateId from getCandidateByEmail). */
export const getCandidateDocuments = async (candidateId: string) => {
  const res = await fetchData({
    endpoint: `/onboarding/candidate/${candidateId}/documents`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

//update candidate profile photo by employee
export const updateCandidateProfilePhoto = async (
  documentId: string,
  file: File,
) => {
  const formData = new FormData();
  formData.append("file", file);

  return submitFormData({
    endpoint: `/onboarding/candidate/documents/profile-photo/${documentId}`,
    method: "PUT",
    formData,
    responseType: "json",
  });
};

/** GET dependents for the logged-in candidate (visa immigration records excluding SELF). */
export const getDependents = async () => {
  const res = await fetchData({
    endpoint: "/onboarding/candidate/dependents",
    method: "GET",
    cache: "no-store",
  });
  return res;
};

export type UploadCandidateFilesInput = Partial<Record<string, File>>;

/** GET file as blob for inline viewing (streams through backend with auth). */
export const viewCandidateFile = async (s3Key: string): Promise<Blob> => {
  const blob = await fetchData({
    endpoint: `/file/view?key=${encodeURIComponent(s3Key)}`,
    method: "GET",
    responseType: "blob",
    cache: "no-store",
  });
  return blob as Blob;
};

/** GET file as blob for download (streams through backend with auth). */
export const downloadCandidateFile = async (s3Key: string): Promise<Blob> => {
  const blob = await fetchData({
    endpoint: `/file/download?key=${encodeURIComponent(s3Key)}`,
    method: "GET",
    responseType: "blob",
    cache: "no-store",
  });
  return blob as Blob;
};

/** POST upload entry visa with embassy stamp (multipart). */
export const uploadEntryVisaEmbassyStamp = async (
  files: Record<string, File>
) => {
  const formData = new FormData();
  for (const [key, file] of Object.entries(files)) {
    formData.append(key, file);
  }
  const res = await submitFormData({
    endpoint: "/onboarding/candidate/upload-entry-visa-embassy-stamp",
    formData,
    responseType: "json",
  });
  return res;
};

/** POST upload candidate documents (multipart). */
export const uploadCandidateDocuments = async (
  files: UploadCandidateFilesInput,
  bodyFields?: Record<string, string>
) => {
  const formData = new FormData();
  for (const [key, file] of Object.entries(files)) {
    if (file) formData.append(key, file);
  }
  if (bodyFields) {
    for (const [key, value] of Object.entries(bodyFields)) {
      formData.append(key, value);
    }
  }
  const res = await submitFormData({
    endpoint: "/onboarding/candidate/uploads",
    formData,
    responseType: "json",
  });
  return res;
};

export const offerApprove = async (
  signatureFile?: File,
  comment?: string,
): Promise<{ success: boolean; message?: string; data?: unknown }> => {
  try {
    const formData = new FormData();
    if (signatureFile) formData.append("signature", signatureFile);
    if (comment) formData.append("comment", comment);

    const res = await submitFormData({
      endpoint: "/onboarding/candidate/approve",
      method: "POST",
      formData,
    });
    const payload = (res as { data?: { success?: boolean; message?: string } })
      ?.data;
    return (payload as { success: boolean; message?: string; data?: unknown }) ?? {
      success: false,
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const offerReject = async (comment: string) => {
  try {
    const res = await fetchData({
      endpoint: "/onboarding/candidate/reject",
      method: "POST",
      params: { comment },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Fetches application status (offer status, workflow steps, onboarding progress) for the logged-in candidate. */
export const getApplicationStatus = async () => {
  try {
    const res = await fetchData({
      endpoint: "/onboarding/candidate/application-status",
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Fetches candidate details for the logged-in candidate (uses profile/session email). */
export const getCandidateByEmail = async () => {
  try {
    const res = await fetchData({
      endpoint: "/onboarding/candidate/get-candidate-by-email",
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Update candidate form (emergency contacts, skills, bank details, education, etc.). */
export const updateCandidateForm = async (payload: Record<string, unknown>) => {
  try {
    const res = await fetchData({
      endpoint: "/onboarding/candidate/update-form",
      method: "PUT",
      params: payload,
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Fetches offer letter PDF for the currently logged-in candidate. Returns blob. */
export const getOfferLetterPdf = async (): Promise<Blob> => {
  try {
    const blob = await fetchData({
      endpoint: "/onboarding/candidate/get-offer-letter",
      method: "GET",
      responseType: "blob",
      cache: "no-store",
    });
    return blob as Blob;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export type CancelOrWithdrawType = "CANCEL" | "WITHDRAW";

/** Cancel or withdraw an onboarding candidate (local or expat). Deactivates the candidate account. */
export const cancelOrWithdrawCandidate = async (
  candidateId: string,
  payload: { reason: string; type?: CancelOrWithdrawType },
): Promise<{ success: boolean; message?: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/candidate/${candidateId}/cancel-or-withdraw`,
    method: "POST",
    params: payload,
  });
  if (!res?.success) {
    throw new Error(res?.message ?? "Failed to cancel or withdraw candidate");
  }
  return res;
};

/** Restores or submits a request to reopen a cancelled/withdrawn application. */
export const restoreCandidate = async (
  candidateId: string,
  reason?: string,
): Promise<{ success: boolean; message?: string }> => {
  const res = await fetchData({
    endpoint: `/onboarding/candidate/${candidateId}/restore`,
    method: "POST",
    params: reason ? { reason } : undefined,
  });
  if (!res?.success) {
    throw new Error(res?.message ?? "Failed to restore candidate application");
  }
  return res;
};

/** Submits a request to reopen a withdrawn or cancelled application for approval. */
export const reopenCandidate = async (
  candidateId: string,
  reason: string,
): Promise<{ success: boolean; message?: string; data?: any }> => {
  const res = await fetchData({
    endpoint: `/onboarding/candidate/${candidateId}/reopen`,
    method: "POST",
    params: { reason },
  });
  if (!res?.success) {
    throw new Error(res?.message ?? "Failed to submit reopen request");
  }
  return res;
};
