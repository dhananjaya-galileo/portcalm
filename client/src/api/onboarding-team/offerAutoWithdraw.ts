import { fetchData } from "../index";

export interface OfferAutoWithdrawActor {
  id: string;
  name?: string | null;
  email?: string | null;
}

export interface OfferAutoWithdrawSettings {
  enabled: boolean;
  withdrawCalendarDays: number;
  noResponseWindowDays: number;
  source: "database" | "default";
  updatedAt: string | null;
  updatedBy: OfferAutoWithdrawActor | null;
}

export interface UpdateOfferAutoWithdrawSettingsPayload {
  enabled: boolean;
  withdrawCalendarDays: number;
}

export const getOfferAutoWithdrawSettings = () =>
  fetchData({
    endpoint: "/onboarding/offer-auto-withdrawal-settings",
    method: "GET",
    cache: "no-store",
  }) as Promise<{
    success: boolean;
    message: string;
    data: OfferAutoWithdrawSettings;
  }>;

export const updateOfferAutoWithdrawSettings = (
  data: UpdateOfferAutoWithdrawSettingsPayload,
) =>
  fetchData({
    endpoint: "/onboarding/offer-auto-withdrawal-settings",
    method: "PUT",
    data,
  }) as Promise<{
    success: boolean;
    message: string;
    data: OfferAutoWithdrawSettings;
  }>;
