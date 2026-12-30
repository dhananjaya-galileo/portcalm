/** Clears the non-sensitive route-guard cookies set at login (see login/page.tsx). */
export function clearAuthCookies() {
  document.cookie = "role=; path=/; max-age=0";
  document.cookie = "token_exp=; path=/; max-age=0";
}

// Key of the persisted login state (zustand `persist` name in store/auth/auth.store.ts).
export const AUTH_STORE_KEY = "auth-store";

/**
 * Removes everything the browser keeps about the login: the persisted auth store and
 * the auth cookies. The single place for this, used by logout, the session guard and
 * the API layer. Callers still reset the in-memory store and redirect themselves.
 */
export function clearClientAuth() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(AUTH_STORE_KEY);
  clearAuthCookies();
}
