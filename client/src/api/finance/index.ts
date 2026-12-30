import { fetchData } from "..";
import { extractId } from "@/utils/slug-id";

/** Finance Head dashboard summary response. */
export type FinanceHeadDashboardSummary = {
  pettyCash: {
    pendingForApproval: number;
    pending: number;
    issued: number;
    settled: number;
    rejected: number;
    overdue: number;
    totalRequestedThisMonth: number;
    totalSettledThisMonth: number;
    byWorkOrderType: Array<{ workOrderType: string; count: number; amountLkr: number }>;
  };
  ledgerBalance: number;
  divisionsCount: number;
  fxRate: {
    rate: number;
    date: string;
    fromCurrency: string;
    toCurrency: string;
  } | null;
  trustReceiptsThisMonth: number;
  recentActivity: Array<{
    id: string;
    pettyCashRefNo: string;
    action: string;
    amountLkr: number;
    workOrderType: string;
    actedBy: { id: string; name: string } | null;
    actedAt: string;
  }>;
  lastUpdated: string;
};

export const getFinanceHeadDashboardSummary = async (): Promise<{
  success: boolean;
  data?: FinanceHeadDashboardSummary;
  message?: string;
}> => {
  try {
    const res = await fetchData({
      endpoint: "/users/finance/dashboard-summary",
      method: "GET",
      cache: "no-store",
    });
    return res as { success: boolean; data?: FinanceHeadDashboardSummary };
  } catch (error) {
    console.error("getFinanceHeadDashboardSummary error:", error);
    throw error;
  }
};

/** GET Finance Head sidebar stats (pending petty cash counts). */
export const getFinanceSidebarStats = async () => {
  try {
    const res = await fetchData({
      endpoint: "/users/finance/sidebar-stats",
      method: "GET",
      cache: "no-store",
    });
    return res as { success: boolean; data?: { pendingPettyCash: number } };
  } catch (error) {
    console.error("getFinanceSidebarStats error:", error);
    throw error;
  }
};

export const getFinanceDivisions = async (params?: {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
  subDivisions?: string;
}) => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.pageSize) query.set("pageSize", String(params.pageSize));
  if (params?.search?.trim()) query.set("search", params.search.trim());
  if (params?.status && params.status !== "all") query.set("status", params.status);
  if (params?.subDivisions && params.subDivisions !== "all") query.set("subDivisions", params.subDivisions);

  const qs = query.toString();
  return await fetchData({
    endpoint: `/users/finance/get-divisions${qs ? `?${qs}` : ""}`,
    method: "GET",
    cache: "no-store",
  });
};

//get division by id
export const getFinanceDivisionById = async (divisionId: string) => {
  const id = extractId(divisionId);
  return await fetchData({
    endpoint: `/users/finance/get-division/${id}`,
    method: "GET",
    cache: "no-store",
  });
};

// Update division (divisionId can be slug "name--uuid" or raw uuid)
export const updateFinanceDivision = async (
  divisionId: string,
  payload: any
) => {
  const id = extractId(divisionId);
  return fetchData({
    endpoint: `/users/finance/update-division/${id}`,
    method: "PUT",
    cache: "no-store",
    params: payload,
  });
};

export const createFinanceDivision = async (payload: any) => {
  return await fetchData({
    endpoint: "/users/finance/create-division",
    method: "POST",
    cache: "no-store",
    params: payload,
  });
};

export const getUserRoleByFinance = async (role: string) => {
  try {
    return await fetchData({
      endpoint: `/users/finance/get-users-by-role/${role}`,
      method: "GET",
      cache: "no-store",
    });
  } catch (error) {
    throw error;
  }
};
