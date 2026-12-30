import { fetchData, submitFormData } from "..";

export type DependantStatusFilter =
  | "pending"
  | "approved"
  | "reverted"
  | "corrections"
  | "total";

export const addDependant = async (employeeId: string, data: Record<string, any>) => {
  return fetchData({
    endpoint: `/onboarding/employees/${employeeId}/dependants`,
    method: "POST",
    data,
  });
};

export const getDependants = async (employeeId: string) => {
  return fetchData({
    endpoint: `/onboarding/employees/${employeeId}/dependants`,
    method: "GET",
    cache: "no-store",
  });
};

/** Uploads a single file against a specific document type slot (e.g. "MARRIAGE-CERT").
 * The field name IS the document type — the backend stores `documentType = file.fieldname`,
 * same convention the main candidate onboarding upload already uses. */
export const uploadDependantDocument = async (visaImmigrationId: string, documentType: string, file: File) => {
  const formData = new FormData();
  formData.append(documentType, file);
  return submitFormData({
    endpoint: `/onboarding/dependants/${visaImmigrationId}/documents`,
    formData,
  });
};

export const initiateDependantOnboarding = async (employeeId: string) => {
  return fetchData({
    endpoint: `/onboarding/employees/${employeeId}/dependants/initiate-onboarding`,
    method: "POST",
  });
};

export const listDependantOnboarding = async (params: {
  status: DependantStatusFilter;
  search?: string;
  page?: number;
  limit?: number;
}) => {
  const query = new URLSearchParams({ status: params.status });
  if (params.search) query.set("search", params.search);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  return fetchData({
    endpoint: `/onboarding/dependant-onboarding?${query.toString()}`,
    method: "GET",
    cache: "no-store",
  });
};

export const getDependantOnboardingDetail = async (formId: string) => {
  return fetchData({
    endpoint: `/onboarding/dependant-onboarding/${formId}`,
    method: "GET",
    cache: "no-store",
  });
};

export const approveDependantOnboarding = async (formId: string, comment?: string) => {
  return fetchData({
    endpoint: `/onboarding/dependant-onboarding/${formId}/approve`,
    method: "POST",
    data: { comment },
  });
};

export const rejectDependantOnboarding = async (formId: string, comment: string) => {
  return fetchData({
    endpoint: `/onboarding/dependant-onboarding/${formId}/reject`,
    method: "POST",
    data: { comment },
  });
};

export const requestDependantOnboardingCorrection = async (formId: string, comment: string) => {
  return fetchData({
    endpoint: `/onboarding/dependant-onboarding/${formId}/request-correction`,
    method: "POST",
    data: { comment },
  });
};

export const updateDependant = async (id: string, data: Record<string, any>) => {
  return fetchData({
    endpoint: `/onboarding/dependants/${id}`,
    method: "PATCH",
    data,
  });
};

export const resolveDependantOnboardingCorrection = async (formId: string) => {
  return fetchData({
    endpoint: `/onboarding/dependant-onboarding/${formId}/resolve-correction`,
    method: "POST",
  });
};
