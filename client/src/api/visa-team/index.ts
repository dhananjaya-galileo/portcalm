import { fetchData, submitFormData } from "..";

export type VisaTeamStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "RETURNED"
  | "CANCELLED";

export type VisaTeamCandidate = {
  id: string;
  fullName: string;
  employeeId?: string;
  email?: string;
  contactNumber?: string;
  positionAppliedFor?: string;
  designation?: string;
  nationality?: string;
  entryType?: string;
  isExpat?: boolean;
  employmentType?: string;
  status?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  passportNo?: string;
  visaType?: string;
  createdAt?: string;
  updatedAt?: string;
};

/** Get all candidates for Visa Team (VISA_TEAM role) */
export const getVisaTeamCandidates = async (
  status?: VisaTeamStatus
): Promise<{
  success: boolean;
  data?: VisaTeamCandidate[];
  message?: string;
}> => {
  const endpoint = status
    ? `/visa/visa-team/get-all-candidates?status=${encodeURIComponent(status)}`
    : "/visa/visa-team/get-all-candidates";

  try {
    const res = await fetchData({
      endpoint,
      method: "GET",
      cache: "no-store",
    });

    if (res?.success && Array.isArray(res.data)) {
      return {
        success: true,
        data: res.data,
      };
    }

    return {
      success: false,
      message: res?.message || "Failed to load candidates",
    };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : "Failed to load candidates",
    };
  }
};

/** Get visa team candidates with server-side pagination and filtering (VISA_TEAM role). */
export const getVisaTeamCandidatesPaginated = async (
  status?: VisaTeamStatus,
  page: number = 1,
  pageSize: number = 10,
  pendingPoliceClearance: boolean = false,
  filters?: {
     search?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  nationality?: string;
  employmentType?: string;
  createdFrom?: string;
  createdTo?: string;
  stageFilter?: string;
  statsCard?: string;
  statsDate?: string;
  },
) => {
  try {
    const params = new URLSearchParams();
    if (filters?.statsCard && filters.statsDate) {
      params.set("statsCard", filters.statsCard);
      params.set("statsDate", filters.statsDate);
    }
    if (status?.trim()) params.set("status", status.trim());
    params.set("page", String(page));
    params.set("pageSize", String(pageSize));
    if (pendingPoliceClearance) params.set("pendingPoliceClearance", "true");
    if (filters?.search?.trim()) params.set("search", filters.search.trim());
    if (filters?.divisionCode && filters.divisionCode !== "all") params.set("divisionCode", filters.divisionCode);
    if (filters?.subdivisionCode && filters.subdivisionCode !== "all") params.set("subdivisionCode", filters.subdivisionCode);
    if (filters?.nationality && filters.nationality !== "all") params.set("nationality", filters.nationality);
    if (filters?.employmentType && filters.employmentType !== "all") params.set("employmentType", filters.employmentType);
    if (filters?.createdFrom) params.set("createdFrom", filters.createdFrom);
    if (filters?.createdTo) params.set("createdTo", filters.createdTo);
    if (filters?.stageFilter && filters.stageFilter !== "all") {
  params.set("stageFilter", filters.stageFilter);
}
    const res = await fetchData({
      endpoint: `/visa/visa-team/get-all-candidates?${params.toString()}`,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/** Update LE payment slip for a specific dependant (visa immigration record) */
export const updateDependantLePayment = async (
  candidateId: string,
  visaImmigrationId: string,
  landingEndorsementIssuedDate: string,
  paymentSlip: File,
): Promise<{ success: boolean; data?: unknown; message?: string }> => {
  const formData = new FormData();
  formData.append("landingEndorsementIssuedDate", landingEndorsementIssuedDate);
  formData.append("paymentSlip", paymentSlip);

  try {
    const res = await submitFormData({
      endpoint: `/visa/${candidateId}/visa-team/update-le-payment/visa-immigration/${visaImmigrationId}`,
      formData,
      responseType: "json",
    });

    if (res && typeof res === "object" && "data" in res) {
      const payload = res.data as { success?: boolean; message?: string };
      const ok = (res as { status?: number }).status === 200;
      return {
        success: ok && (payload?.success ?? true),
        data: res.data,
        message: payload?.message || (ok ? undefined : "Upload failed"),
      };
    }
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : "Upload failed",
    };
  }

  return { success: false, message: "Upload failed" };
};

/** Update LE (Landing Endorsement) payment slip and issue date */
export const updateLePayment = async (
  candidateId: string,
  landingEndorsementIssuedDate: string,
  paymentSlip: File,
  leCoverLetter?: File,
): Promise<{ success: boolean; data?: unknown; message?: string }> => {
  const formData = new FormData();
  formData.append("landingEndorsementIssuedDate", landingEndorsementIssuedDate);
  formData.append("paymentSlip", paymentSlip);
  if (leCoverLetter) formData.append("leCoverLetter", leCoverLetter);

  try {
    const res = await submitFormData({
      endpoint: `/visa/${candidateId}/visa-team/update-le-payment`,
      formData,
      responseType: "json",
    });

    if (res && typeof res === "object" && "data" in res) {
      const payload = res.data as { success?: boolean; message?: string };
      const ok = (res as { status?: number }).status === 200;
      return {
        success: ok && (payload?.success ?? true),
        data: res.data,
        message: payload?.message || (ok ? undefined : "Upload failed"),
      };
    }
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : "Upload failed",
    };
  }

  return {
    success: false,
    message: "Upload failed",
  };
};

/** Upload LE cover letter for a specific dependant (visa immigration record) */
export const uploadDependantLeCoverLetter = async (
  candidateId: string,
  visaImmigrationId: string,
  leCoverLetter: File,
): Promise<{ success: boolean; data?: unknown; message?: string }> => {
  const formData = new FormData();
  formData.append("leCoverLetter", leCoverLetter);

  try {
    const res = await submitFormData({
      endpoint: `/visa/${candidateId}/visa-team/upload-le-cover-letter/visa-immigration/${visaImmigrationId}`,
      formData,
      responseType: "json",
    });

    if (res && typeof res === "object" && "data" in res) {
      const payload = res.data as { success?: boolean; message?: string };
      const ok = (res as { status?: number }).status === 200;
      return {
        success: ok && (payload?.success ?? true),
        data: res.data,
        message: payload?.message || (ok ? undefined : "Upload failed"),
      };
    }
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : "Upload failed",
    };
  }

  return { success: false, message: "Upload failed" };
};

/** Upload LE cover letter before generating the invitation letter */
export const uploadLeCoverLetter = async (
  candidateId: string,
  leCoverLetter: File,
): Promise<{ success: boolean; data?: unknown; message?: string }> => {
  const formData = new FormData();
  formData.append("leCoverLetter", leCoverLetter);

  try {
    const res = await submitFormData({
      endpoint: `/visa/${candidateId}/visa-team/upload-le-cover-letter`,
      formData,
      responseType: "json",
    });

    if (res && typeof res === "object" && "data" in res) {
      const payload = res.data as { success?: boolean; message?: string };
      const ok = (res as { status?: number }).status === 200;
      return {
        success: ok && (payload?.success ?? true),
        data: res.data,
        message: payload?.message || (ok ? undefined : "Upload failed"),
      };
    }
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : "Upload failed",
    };
  }

  return {
    success: false,
    message: "Upload failed",
  };
};

const HC_BOOKING_FIELD = "HC-BOOKING";

/** Upload HCU booking details document */
export const uploadHcuBookingDetails = async (
  candidateId: string,
  file: File,
  scope?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT",
  /** Must be one of Division ER's proposed HH:MM slots */
  bookedAppointmentTime?: string,
): Promise<{ success: boolean; data?: unknown; message?: string }> => {
  const formData = new FormData();
  formData.append(HC_BOOKING_FIELD, file);
  if (scope) formData.append("scope", scope);
  if (bookedAppointmentTime?.trim()) {
    formData.append("bookedAppointmentTime", bookedAppointmentTime.trim());
  }

  const res = await submitFormData({
    endpoint: `/visa/${candidateId}/visa-team/upload-hcu-booking-details`,
    formData,
    responseType: "json",
  });

  if (res && typeof res === "object" && "data" in res) {
    const status = (res as { status?: number }).status ?? 0;
    const ok = status >= 200 && status < 300;
    return {
      success: ok,
      data: res.data,
      message: (res.data as { message?: string })?.message,
    };
  }
  return { success: false, message: "Upload failed" };
};

/** Mark HCU slot not available – sends candidate back to Div ER */
export const markHcuSlotNotAvailable = async (
  candidateId: string,
  batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT",
): Promise<{ success: boolean }> => {
  const res = await fetchData({
    endpoint: `/visa/visa-team/not-available-hcu-appointment-confirm/${candidateId}`,
    method: "PUT",
    params: { batchType },
  });
  return {
    success: (res as { success?: boolean })?.success ?? false,
  };
};

export type HcuStatusOption = "APPROVED" | "REJECTED";

/** Update HCU status for a dependant visa immigration record */
export const updateDependantHcuStatus = async (
  visaImmigrationId: string,
  healthCheckResultStatus: HcuStatusOption,
  files: { passedReport?: File; healthCheckReceipt?: File },
  batchType?: "CANDIDATE" | "EMPLOYEE",
  healthCheckPassedDate?: string,
): Promise<{ success: boolean; data?: unknown; message?: string }> => {
  const formData = new FormData();
  formData.append("healthCheckResultStatus", healthCheckResultStatus);
  if (files.passedReport) formData.append("passedReport", files.passedReport);
  if (files.healthCheckReceipt)
    formData.append("healthCheckReceipt", files.healthCheckReceipt);
  if (batchType) formData.append("batchType", batchType);
  if (healthCheckPassedDate) formData.append("healthCheckPassedDate", healthCheckPassedDate);

  const res = await submitFormData({
    endpoint: `/visa/visa-team/update-hcu-status/visa-immigration/${visaImmigrationId}`,
    formData,
    responseType: "json",
  });

  if (res && typeof res === "object" && "data" in res) {
    const status = (res as { status?: number }).status ?? 0;
    return {
      success: status >= 200 && status < 300,
      data: res.data,
      message: (res.data as { message?: string })?.message,
    };
  }
  return { success: false, message: "Update failed" };
};

/** Update HCU status with passed report and health check receipt */
export const updateHcuStatus = async (
  candidateId: string,
  healthCheckResultStatus: HcuStatusOption,
  files: { passedReport?: File; healthCheckReceipt?: File },
  batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT",
  healthCheckPassedDate?: string,
): Promise<{ success: boolean; data?: unknown; message?: string }> => {
  const formData = new FormData();
  formData.append("healthCheckResultStatus", healthCheckResultStatus);
  if (files.passedReport) formData.append("passedReport", files.passedReport);
  if (files.healthCheckReceipt)
    formData.append("healthCheckReceipt", files.healthCheckReceipt);
  if (batchType) formData.append("batchType", batchType);
  if (healthCheckPassedDate) formData.append("healthCheckPassedDate", healthCheckPassedDate);

  const res = await submitFormData({
    endpoint: `/visa/${candidateId}/visa-team/update-hcu-status`,
    formData,
    responseType: "json",
  });

  if (res && typeof res === "object" && "data" in res) {
    const status = (res as { status?: number }).status ?? 0;
    return {
      success: status >= 200 && status < 300,
      data: res.data,
      message: (res.data as { message?: string })?.message,
    };
  }
  return { success: false, message: "Update failed" };
};
