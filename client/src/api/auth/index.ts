import { fetchData } from "..";

export const userLogin = async (
  email: string,
  password: string,
  rememberMe: boolean,
  turnstileToken?: string,
) => {
  try {
    const res = await fetchData({
      endpoint: "/users/auth/login",
      params: {
        email: email,
        password: password,
        rememberMe,
        ...(turnstileToken ? { turnstileToken } : {}),
      },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const checkZohoLoginHint = async (email: string) => {
  try {
    const res = await fetchData({
      endpoint: "/users/auth/check-zoho-login-hint",
      params: { email },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const userForgotPassword = async (email: string) => {
  try {
    const res = await fetchData({
      endpoint: "/users/auth/forgot-password",
      params: {
        email: email,
      },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const userResetPassword = async (token: string, newPassword: string) => {
  try {
    const res = await fetchData({
      endpoint: "/users/auth/reset-password",
      params: {
        token: token,
        newPassword: newPassword,
      },
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const fetchUserMail = async (token: string) => {
  try {
    const res = await fetchData({
      endpoint: `/users/auth/fetch-email/${token}`,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error(error);
    throw error;
  }
};


export const fetchAuthMe = async () => {
  try {
    const res = await fetchData({
      endpoint: `/users/auth/me`,
      method: "GET",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error("FETCH ME ERROR:", error);
    throw error;
  }
};

export const userLogout = async () => {
  try {
    const res = await fetchData({
      endpoint: "/users/auth/logout",
      method: "POST",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error("LOGOUT ERROR:", error);
    throw error;
  }
};

export const sessionHeartbeat = async () => {
  try {
    const res = await fetchData({
      endpoint: "/users/auth/session-heartbeat",
      method: "POST",
      cache: "no-store",
    });
    return res;
  } catch (error) {
    console.error("SESSION HEARTBEAT ERROR:", error);
    throw error;
  }
};
