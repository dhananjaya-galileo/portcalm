import { fetchData, submitFormData } from "..";

export type FxRateType = "GENERAL" | "HCU";

export type FxRate = {
  id: string;
  date: string;
  type: FxRateType;
  rate: number;
  fromCurrency: string;
  toCurrency: string;
  fileKey?: string | null;
  uploadedBy: string;
  uploadedAt: string;
  locked: boolean;
};

export type ForexRateLatestResponse = {
  success: boolean;
  data: FxRate;
};

export type ForexRateListResponse = {
  success: boolean;
  data: {
    items: FxRate[];
    totalCount: number;
    page: number;
    limit: number;
    totalPages: number;
  };
};

/** GET latest FX rate - no role required (authenticated) */
export const getForexRateLatest = async (type: FxRateType = "GENERAL"): Promise<ForexRateLatestResponse> => {
  return fetchData({
    endpoint: `/forex-rate/latest?type=${type}`,
    method: "GET",
    cache: "no-store",
  });
};

/** POST create new FX rate (multipart — file is optional) */
export const createForexRate = async (payload: {
  date: string;
  rate: number;
  type?: FxRateType;
  fromCurrency?: string;
  toCurrency?: string;
  file?: File | null;
}): Promise<{ success: boolean; message?: string; data?: FxRate }> => {
  const formData = new FormData();
  formData.append("date", payload.date);
  formData.append("rate", String(payload.rate));
  if (payload.type) formData.append("type", payload.type);
  if (payload.fromCurrency) formData.append("fromCurrency", payload.fromCurrency);
  if (payload.toCurrency) formData.append("toCurrency", payload.toCurrency);
  if (payload.file) formData.append("FX-EMAIL", payload.file);

  const res = await submitFormData({ endpoint: "/forex-rate", formData });

  if (res.status >= 400) {
    const err = new Error(
      res.data?.message || res.statusText || "Failed to create FX rate",
    ) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return res.data;
};

/** GET paginated list of FX rates */
export const getForexRateList = async (params?: {
  page?: number;
  limit?: number;
  fromDate?: string;
  toDate?: string;
  type?: FxRateType;
}): Promise<ForexRateListResponse> => {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.limit) searchParams.set("limit", String(params.limit));
  if (params?.fromDate) searchParams.set("fromDate", params.fromDate);
  if (params?.toDate) searchParams.set("toDate", params.toDate);
  if (params?.type) searchParams.set("type", params.type);

  const query = searchParams.toString();
  const endpoint = query
    ? `/forex-rate/list?${query}`
    : "/forex-rate/list";

  return fetchData({
    endpoint,
    method: "GET",
    cache: "no-store",
  });
};
