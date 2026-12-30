import { fetchData } from "@/api";

function stripEmpty<T extends Record<string, unknown>>(params?: T) {
  const result: Record<string, unknown> = {};
  if (!params) return result;
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "" || value === "all") {
      continue;
    }
    if (Array.isArray(value) && value.length === 0) continue;
    result[key] = value;
  }
  return result;
}

export type HrMasterDateRangeParams = {
  fromDate?: string;
  toDate?: string;
};

export type HrMasterEmployeeExportParams = HrMasterDateRangeParams & {
  search?: string;
  divisionCode?: string;
  subDivisionCode?: string;
  employmentStatus?: string;
  department?: string;
  designation?: string;
  activeCarder?: boolean;
  isExpat?: boolean;
  dateField?: "commencementDate" | "updatedAt";
  employeeNos?: string[];
  employeeIds?: string[];
};

export type HrMasterJoinedExportParams = HrMasterDateRangeParams & {
  search?: string;
  divisionCode?: string;
  subDivisionCode?: string;
  employmentType?: string;
  candidateType?: string;
  candidateIds?: string[];
};

export type HrMasterCandidateExportParams = HrMasterDateRangeParams & {
  search?: string;
  divisionCode?: string;
  subDivisionCode?: string;
  candidateType?: "LOCAL" | "EXPAT";
  status?: string;
  commencementDate?: string;
  stepOrders?: number[];
  currentRole?: string;
  excludeStatus?: string;
  offerLetterStatus?: string;
  onboardingStatus?: string;
  // Local / Expat onboarding: "Offer Letter Status" + "Onboarding Status"
  // columns instead of "Status of Employee"
  splitStatusColumns?: boolean;
  createdFrom?: string;
  createdTo?: string;
  workLocation?: string;
  slaFilter?: string;
  sheetName?: string;
  filenamePrefix?: string;
  employeeNos?: string[];
  candidateIds?: string[];
};

async function fetchHrMasterExport(
  endpoint: string,
  params: Record<string, unknown>,
): Promise<Blob> {
  return (await fetchData({
    endpoint,
    method: "POST",
    params,
    cache: "no-store",
    responseType: "blob",
  })) as Blob;
}

export function exportHrbpEmployeesMasterExcel(
  params?: HrMasterEmployeeExportParams,
) {
  return fetchHrMasterExport(
    "/onboarding/hrbp/employees/export",
    stripEmpty(params),
  );
}

export function exportHrbpJoinedMasterExcel(
  params?: HrMasterJoinedExportParams,
) {
  return fetchHrMasterExport(
    "/onboarding/hrbp/candidates-joined/export",
    stripEmpty(params),
  );
}

export function exportHrbpCandidatesMasterExcel(
  params?: HrMasterCandidateExportParams,
) {
  return fetchHrMasterExport(
    "/onboarding/hrbp/candidates/export",
    stripEmpty(params),
  );
}

export function exportHrbpHeadEmployeesMasterExcel(
  params?: HrMasterEmployeeExportParams,
) {
  return fetchHrMasterExport(
    "/onboarding/hrbp-head/employees/export",
    stripEmpty(params),
  );
}

export function exportHrbpHeadCandidatesMasterExcel(
  params?: HrMasterCandidateExportParams,
) {
  return fetchHrMasterExport(
    "/onboarding/hrbp-head/candidates/export",
    stripEmpty(params),
  );
}
