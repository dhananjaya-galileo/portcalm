import { fetchData } from "..";

export type OnboardingAllowanceReview = {
  candidateId: string;
  fullName: string;
  email: string;
  employeeId: string | null;
  employeeNo: string | null;
  designation: string;
  department: string;
  allowances: { type: string; amount: number }[];
  totalAllowance: number;
  basicSalary: number;
  combinedTotal: number;
  approverSignatory: string | null;
  documentFileKey: string | null;
  documentFileName: string | null;
  /** Set while HR Ops has rejected this review and the Division ER / Head has not resubmitted */
  openRejection?: { reason: string; rejectedByRole: string; rejectedAt: string } | null;
};

export type AllowanceRejection = {
  id: string;
  candidateId: string;
  candidateName: string;
  reason: string;
  rejectedByRole: string;
  rejectedAt: string;
};

/** HR Ops fetches joined candidates with pending allowance reviews */
export const getPendingOnboardingAllowanceReviews = async (search?: string): Promise<{
  success: boolean;
  data: OnboardingAllowanceReview[];
}> => {
  const sp = new URLSearchParams();
  if (search && search.trim()) sp.set("search", search.trim());
  const qs = sp.toString();
  return fetchData({
    endpoint: `/onboarding/hr-ops/pending${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: OnboardingAllowanceReview[] }>;
};

/** HR Ops confirms allowance review and triggers letter generation */
export const confirmOnboardingAllowanceReview = async (
  candidateId: string,
): Promise<{ success: boolean; message: string; data: unknown }> => {
  return fetchData({
    endpoint: `/onboarding/hr-ops/${candidateId}/confirm-allowance-review`,
    method: "POST",
    cache: "no-store",
  }) as Promise<{ success: boolean; message: string; data: unknown }>;
};

/** HR Ops rejects the allowance review (reason mandatory): no letter is generated, ER and Head are told */
export const rejectOnboardingAllowanceReview = async (
  candidateId: string,
  reason: string,
): Promise<{ success: boolean; message: string; data: unknown }> => {
  return fetchData({
    endpoint: `/onboarding/hr-ops/${candidateId}/reject-allowance-review`,
    method: "POST",
    data: { reason },
    cache: "no-store",
  }) as Promise<{ success: boolean; message: string; data: unknown }>;
};

/** Division ER / Head: rejected allowance reviews in their scope */
export const getAllowanceRejections = async (): Promise<{
  success: boolean;
  data: AllowanceRejection[];
}> => {
  return fetchData({
    endpoint: "/onboarding/hr-ops/allowance-rejections",
    method: "GET",
    cache: "no-store",
  }) as Promise<{ success: boolean; data: AllowanceRejection[] }>;
};

/** Division ER / Head: allowances corrected, send the review back to HR Ops */
export const resubmitOnboardingAllowanceReview = async (
  candidateId: string,
): Promise<{ success: boolean; message: string; data: unknown }> => {
  return fetchData({
    endpoint: `/onboarding/hr-ops/${candidateId}/resubmit-allowance-review`,
    method: "POST",
    cache: "no-store",
  }) as Promise<{ success: boolean; message: string; data: unknown }>;
};
