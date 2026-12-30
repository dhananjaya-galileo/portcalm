import { create } from "zustand";
import { persist } from "zustand/middleware";
import { mapPermissions } from "@/lib/auth/permission-mapper";
import { AUTH_STORE_KEY, clearClientAuth } from "@/lib/auth/session";
import { userLogout } from "@/api/auth";

/** Set when persist has rehydrated from localStorage; used to avoid redirecting to login before auth is available. */
let __authRehydrated = false;
export function isAuthStoreRehydrated(): boolean {
  return __authRehydrated;
}

interface AuthStore {
  auth: {
    tokenExpiresAt: number;
    user: any;
    permissions: Record<string, { canRead: boolean; canWrite: boolean }>;
    userExistInDivision: boolean;
  } | null;
  isLoggingOut: boolean;

  setAuthFromLogin: (response: any) => void;
  setAuthFromMe: (meResponse: any) => void;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      auth: null,
      isLoggingOut: false,

      // 🔹 LOGIN RESPONSE (UNCHANGED)
      setAuthFromLogin: (response) =>
        set({
          auth: {
            tokenExpiresAt: response.data.tokenExpiresAt,
            user: response.data.user,
            permissions: mapPermissions(response.data.modules || []),
            userExistInDivision: response.data.userExistInDivision ?? false,
          },
        }),

      setAuthFromMe: (meResponse) =>
        set((state) => {
          if (!state.auth) return state;

          return {
            auth: {
              ...state.auth,
              user: meResponse,
            },
          };
        }),

      logout: async () => {
        set({ isLoggingOut: true });

        const user = useAuthStore.getState().auth?.user;
        if (user) {
          try {
            // Hits the backend, which clears the httpOnly auth cookie.
            await userLogout();
          } catch {
            // Client logout proceeds even if the server call fails.
          }
        }

        clearClientAuth();
        set({ auth: null, isLoggingOut: false });
        window.location.href = "/login";
      },
    }),
    {
      name: AUTH_STORE_KEY,
      partialize: (state) => ({ auth: state.auth }),
      onRehydrateStorage: () => () => {
        __authRehydrated = true;
      },
    },
  ),
);
