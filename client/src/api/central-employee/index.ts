import { fetchData } from "..";

export interface CentralEmployeeListParams {
  page?: number;
  limit?: number;
  employeeStatus?: "ACTIVE" | "INACTIVE" | "TERMINATED" | "ONBOARDING";
  search?: string;
}

export interface CentralEmployeeListResponse {
  employees: any[];
  totalCount: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** GET central employee list (paginated, read-only) */
export const getCentralEmployeeList = async (
  params?: CentralEmployeeListParams
): Promise<{ success: boolean; data: CentralEmployeeListResponse }> => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.employeeStatus) searchParams.set("employeeStatus", params.employeeStatus);
  if (params?.search) searchParams.set("search", params.search);

  const query = searchParams.toString();
  const endpoint = query
    ? `/central-employee/list?${query}`
    : "/central-employee/list";

  const res = await fetchData({
    endpoint,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: CentralEmployeeListResponse };
};

/** GET central employee by ID */
export const getCentralEmployeeById = async (
  id: string
): Promise<{ success: boolean; data: any }> => {
  const res = await fetchData({
    endpoint: `/central-employee/${id}`,
    method: "GET",
    cache: "no-store",
  });
  return res as { success: boolean; data: any };
};

/** PUT update central employee by ID */
export const updateCentralEmployee = async (
  id: string,
  data: Record<string, any>
): Promise<{ success: boolean; message: string; data: any }> => {
  const res = await fetchData({
    endpoint: `/central-employee/${id}`,
    method: "PUT",
    data,
  });
  return res as { success: boolean; message: string; data: any };
};
