import { fetchData, submitFormData } from "..";
import { CandidateOnboardingStatus } from "@/types/candidate-onboarding-status";
import { extractId } from "@/utils/slug-id";
import type { Candidate } from "@/types/candidate";

/** Get departments with designations (for division ER onboarding) */
export const getDepartments = async () => {
  try {
    const res = await fetchData({
      endpoint: "/onboarding/division/get-department",
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Get subdivision data by LOB code (including shiftTime options) */
export const getSubdivisionByLobCode = async (lobCode: string) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/division/subdivisions/lob/${encodeURIComponent(lobCode)}`,
      method: "GET",
      cache: "no-store",
    });
    return res as { success: boolean; data: { shiftTime?: string[]; location?: string; [key: string]: any } };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Get banks with branches (for division ER onboarding compensation step) */
export const getBanksWithBranches = async () => {
  try {
    const res = await fetchData({
      endpoint: "/onboarding/division/banks?includeBranches=true",
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const candidateOnboarding = async (formData: FormData) => {
  try {
    const res = await submitFormData({
      endpoint: "/onboarding/candidate/division/registration",
      formData: formData,
    });

    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export type CandidateStatus = "PENDING" | "APPROVED" | "RETURNED";

export const getAllCandidateByDivision = async (
  status?: CandidateOnboardingStatus,
  activeCarder?: boolean
) => {
  try {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (activeCarder) params.set("activeCarder", "true");
    const query = params.toString();
    const endpoint = query
      ? `/onboarding/division/get-all-candidates?${query}`
      : `/onboarding/division/get-all-candidates`;

    const res = await fetchData({
      endpoint,
      method: "GET",
      cache: "no-store",
    });

    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const getCandidateIdByDivision = async (candidateId: string) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/division/get-candidate/${extractId(candidateId)}`,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const getCandidateReviewById = async (id: string) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/division/get-candidate/${id}`,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const reviewCandidateByDivisionHead = async (id: string) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/candidate/${id}`,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const approveCandidateByDivisionHead = async (
  id: string,
  comment: string
) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/${id}/division-head/approve`,
      method: "POST",
      cache: "no-store",
      params: {
        comment: comment || "",
      },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const requestCorrectiopnByDivisionHead = async (
  id: string,
  comment: string
) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/${id}/division-head/request-correction`,
      method: "POST",
      cache: "no-store",
      params: {
        comment: comment || "",
      },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const updateLocalCandidate = async (id: string, data: Candidate) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/candidate/${id}`, // Local candidate endpoint
      method: "PUT",
      cache: "no-store",
      params: data, // Use params instead of data
    });
    return res;
  } catch (error) {
    console.error("Error updating local candidate:", error);
    throw error;
  }
};

export const updateExpatCandidate = async (id: string, data: Candidate) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/candidate/${id}`, // Expat candidate endpoint (same as local based on your example)
      method: "PUT",
      cache: "no-store",
      params: data, // Use params instead of data
    });
    return res;
  } catch (error) {
    console.error("Error updating expat candidate:", error);
    throw error;
  }
};

// Or create a generic update function
export const updateCandidateIdByDivision = async (
  id: string,
  data: Candidate
) => {
  try {
    const res = await fetchData({
      endpoint: `/onboarding/candidate/${id}`,
      method: "PUT",
      cache: "no-store",
      params: data, // Use params instead of data
    });
    return res;
  } catch (error) {
    console.error("Error updating candidate:", error);
    throw error;
  }
};



// onboarding-division edit API 

/** GET employees by department (for assign supervisor) */
export const getCandidatesByDepartment = async (departmentId: string) => {
  const res = await fetchData({
    endpoint: `/onboarding/division/employees-by-department?departmentId=${encodeURIComponent(departmentId)}`,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** GET assigned supervisors – employees who already have a supervisor
 *  Supports optional pagination & search filters.
 */
export const getAssignedSupervisors = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}) => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.append("page", String(params.page));
  if (params?.limit) searchParams.append("limit", String(params.limit));
  if (params?.search) searchParams.append("search", params.search);

  const query = searchParams.toString();
  const endpoint = `/onboarding/division/assigned-supervisors${
    query ? `?${query}` : ""
  }`;

  const res = await fetchData({
    endpoint,
    method: "GET",
    cache: "no-store",
  });
  return res;
};

/** POST assign supervisor to subordinates */
export const assignSupervisor = async (payload: {
  supervisorEmail: string;
  subordinateIds: string[];
  departmentId: string;
}) => {
  const res = await fetchData({
    endpoint: "/onboarding/division/assign-supervisor",
    method: "POST",
    cache: "no-store",
    params: payload,
  });
  return res;
};

export const getCandidateDocuments = async (candidateId: string) => {
  return fetchData({
    endpoint: `/onboarding/candidate/${candidateId}/documents`,
    method: "GET",
    cache: "no-store",
  });
};


export const uploadCandidateDocument = async (
  candidateId: string,
  formData: FormData,
  documentType: string
) => {
  formData.append("documentType", documentType);

  return submitFormData({
    endpoint: `/onboarding/candidate/${candidateId}/documents`,
    formData,
  });
};



export const resolveDocumentCorrection = async (candidateId: string) => {
  return fetchData({
    endpoint: `/onboarding/division/division-er/resolve-correction/${candidateId}`,
    method: "POST",
    cache: "no-store",
  });
};

export const updateCandidateDocument = async (
  candidateId: string,
  documentId: string,
  formData: FormData,
  documentType: string
) => {
  try {
    formData.append("documentType", documentType);
const BASE_URL: any = process.env.NEXT_PUBLIC_API_URL;

    const response = await fetch(
      `${BASE_URL}/onboarding/candidate/${candidateId}/documents/${documentId}`,
      {
        method: "PUT",
        body: formData,
        credentials: "include",
      }
    );

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw error;
    }

    return await response.json();
  } catch (error) {
    console.error("Failed to update document:", error);
    throw error;
  }
};






