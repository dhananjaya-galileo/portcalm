import { AsyncLocalStorage } from "async_hooks";

export type DeviceInfo = {
  browser?: string;
  browserVersion?: string;
  os?: string;
  osVersion?: string;
  deviceType?: string; // "mobile" | "tablet" | "desktop"
  deviceVendor?: string;
  deviceModel?: string;
};

export type LocationInfo = {
  country?: string;
  region?: string;
  city?: string;
  timezone?: string;
  ll?: [number, number]; // [latitude, longitude]
};

export type RequestContextStore = {
  user?: {
    id?: string;
    email?: string;
    role?: string;
  };
  ip?: string;
  userAgent?: string;
  referer?: string;
  path?: string;
  method?: string;
  deviceInfo?: DeviceInfo;
  location?: LocationInfo;
};

export const requestContext = new AsyncLocalStorage<RequestContextStore>();
