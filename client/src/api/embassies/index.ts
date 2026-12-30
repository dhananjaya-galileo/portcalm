import { fetchData } from "..";

export type Embassy = {
  id: string;
  country: string;
  name: string;
  addressLine1: string;
  addressLine2: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type EmbassyInput = {
  country: string;
  name: string;
  addressLine1: string;
  addressLine2?: string | null;
};

const query = (params: Record<string, string | boolean | undefined>) => {
  const qs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join("&");
  return qs ? `?${qs}` : "";
};

/** Dropdown: active embassies of one country (Visa Team, Visa Team Head, Super Admin, Division ER/Head). */
export const getActiveEmbassies = async (country: string): Promise<Embassy[]> => {
  const res = await fetchData({
    endpoint: `/embassies/active${query({ country })}`,
    method: "GET",
    cache: "no-store",
  });
  return Array.isArray(res?.data) ? res.data : [];
};

/** Maintenance list (Visa Team, Visa Team Head, Super Admin). */
export const listEmbassies = async (params?: {
  country?: string;
  includeInactive?: boolean;
}): Promise<Embassy[]> => {
  const res = await fetchData({
    endpoint: `/embassies${query({ country: params?.country, includeInactive: params?.includeInactive })}`,
    method: "GET",
    cache: "no-store",
  });
  return Array.isArray(res?.data) ? res.data : [];
};

export const createEmbassy = async (input: EmbassyInput): Promise<Embassy> => {
  const res = await fetchData({ endpoint: "/embassies", method: "POST", params: input });
  if (!res?.success) throw new Error(res?.message ?? "Failed to add embassy");
  return res.data;
};

export const updateEmbassy = async (
  id: string,
  input: Partial<EmbassyInput> & { isActive?: boolean },
): Promise<Embassy> => {
  const res = await fetchData({ endpoint: `/embassies/${id}`, method: "PATCH", params: input });
  if (!res?.success) throw new Error(res?.message ?? "Failed to update embassy");
  return res.data;
};
