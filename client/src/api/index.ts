import { fetchDataProps, submitFormDataProps } from "@/types/api";
import { getStatusMessage } from "@/utils/api-response-code";
import { clearClientAuth } from "@/lib/auth/session";

export const BASE_URL: any = process.env.NEXT_PUBLIC_API_URL;
const SESSION_TIMEOUT_EVENT_KEY = "session-timeout-event";

function clearClientAuthState() {
  clearClientAuth();
}

function broadcastSessionTimeout(reason: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(
    SESSION_TIMEOUT_EVENT_KEY,
    JSON.stringify({ reason, at: Date.now() }),
  );
}

function redirectToLoginIfNeeded() {
  if (typeof window === "undefined") return;
  if (window.location.pathname !== "/login") {
    window.location.href = "/login";
  }
}

export async function fetchData({
  endpoint,
  cache = "force-cache",
  headers,
  mode = "cors",
  params,
  data,
  responseType = "json",
  method = "POST",
}: fetchDataProps) {
  try {
    const defaultHeaders: any = {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...headers,
    };

    const options: RequestInit = {
      method: method,
      mode: mode,
      credentials: "include",
      headers: defaultHeaders,
      body: data ? JSON.stringify(data) : undefined,
    };

    if (method !== "GET" && params !== undefined) {
      options.body = JSON.stringify(params);
    }

    const response = await fetch(`${BASE_URL}${endpoint}`, options);

    if (responseType === "json") {
      let data: any;
      try {
        data = await response.json();
      } catch {
        data = null;
      }
      if (!response.ok) {
        if (
          response.status === 401 &&
          (data?.errorCode === "SESSION_IDLE_TIMEOUT" ||
            data?.errorCode === "SESSION_ABSOLUTE_TIMEOUT" ||
            data?.errorCode === "SESSION_REVOKED")
        ) {
          clearClientAuthState();
          broadcastSessionTimeout(data.errorCode);
          redirectToLoginIfNeeded();
        }
        const err = new Error(
          (data && typeof data.message === "string" ? data.message : null) ||
          response.statusText ||
          "Request failed",
        ) as Error & { status?: number };
        err.status = response.status;
        throw err;
      }
      return data;
    } else if (responseType === "blob") {
      if (!response.ok) {
        let errorMessage: string | undefined;
        try {
          const errData = await response.json();
          errorMessage =
            typeof errData?.message === "string" ? errData.message : undefined;
        } catch {
          // ignore parse failure
        }
        const err = new Error(
          errorMessage ||
          response.statusText ||
          `Request failed with status ${response.status}`,
        ) as Error & { status?: number };
        err.status = response.status;
        throw err;
      }
      const data = await response.blob();
      return data;
    } else {
      throw new Error(`Unsupported responseType: ${responseType}`);
    }
  } catch (error) {
    console.error(error);
    throw error;
  }
}

export async function submitFormData(props: {
  endpoint: string;
  method?: string;
  formData: FormData;
  responseType?: "json" | "blob";
}) {
  const {
    endpoint,
    formData,
    method = "POST",
    responseType = "json",
  } = props;
  try {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      method: method,
      body: formData,
      credentials: "include",
    });

    // Accept any 2xx status (upload endpoints often return 201)
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return {
        data: errorData,
        status: response.status,
        statusText: response.statusText || getStatusMessage(response.status),
      };
    }

    if (responseType === "json") {
      const data = await response.json();
      return {
        data,
        status: response.status,
        statusText: response.statusText || getStatusMessage(response.status),
      };
    }

    if (responseType === "blob") {
      const data = await response.blob();
      return {
        data,
        status: response.status,
        statusText: response.statusText || getStatusMessage(response.status),
      };
    }

    throw new Error(`Unsupported responseType: ${responseType}`);
  } catch (error) {
    console.error("submitFormData error:", error);
    throw error;
  }
}
