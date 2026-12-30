"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore, isAuthStoreRehydrated } from "@/store/auth/auth.store";
import { clearClientAuth } from "@/lib/auth/session";
import { sessionHeartbeat, userLogout } from "@/api/auth";
import { Role } from "@/constants/roles";

const PUBLIC_PATHS = ["/", "/login", "/forgot-password", "/reset-password", "/unauthorized", "/404"];
const SESSION_TIMEOUT_EVENT_KEY = "session-timeout-event";
const SESSION_ACTIVITY_EVENT_KEY = "session-activity-event";
const IDLE_TIMEOUT_MINUTES = Number(
  process.env.NEXT_PUBLIC_SESSION_IDLE_TIMEOUT_MINUTES || 30,
);
const PRESENCE_HEARTBEAT_INTERVAL_MS = Number(
  process.env.NEXT_PUBLIC_SESSION_PRESENCE_HEARTBEAT_INTERVAL_MS || 45_000,
);

const SINGLE_SESSION_ROLES = new Set<Role>([
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
]);

function requiresSingleSession(role: string | undefined): boolean {
  return !!role && SINGLE_SESSION_ROLES.has(role as Role);
}

function isSessionExpired(tokenExpiresAt: number | undefined): boolean {
  if (typeof tokenExpiresAt !== "number") return false;
  return tokenExpiresAt <= Date.now();
}

function clearClientAuthState() {
  clearClientAuth();
  useAuthStore.setState({ auth: null, isLoggingOut: false });
}

/**
 * Guards dashboard routes against unauthenticated access.
 *
 * Uses the reactive `auth` value from the store (via hook selector) rather than
 * a getState() snapshot, so the check always runs against the latest committed
 * state after Zustand has finished rehydrating from localStorage.
 */
export function DashboardAuthGuard() {
  const pathname = usePathname();
  const router = useRouter();
  // Reactive subscription — updates automatically once persist rehydrates
  const auth = useAuthStore((s) => s.auth);
  const [rehydrated, setRehydrated] = useState(false);

  // Poll until Zustand persist has loaded from localStorage
  useEffect(() => {
    if (isAuthStoreRehydrated()) {
      const id = window.setTimeout(() => setRehydrated(true), 0);
      return () => window.clearTimeout(id);
    }

    const id = window.setInterval(() => {
      if (isAuthStoreRehydrated()) {
        setRehydrated(true);
        window.clearInterval(id);
      }
    }, 50);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!rehydrated) return;

    const isPublic = PUBLIC_PATHS.some(
      (p) => pathname === p || pathname.startsWith(p + "/"),
    );
    if (isPublic) return;

    // Use reactive `auth` (not getState snapshot) — reflects actual store state
    if (auth?.user && isSessionExpired(auth.tokenExpiresAt)) {
      clearClientAuthState();
      router.replace("/login");
      return;
    }

    if (!auth?.user) {
      router.replace("/login");
    }
  }, [pathname, router, rehydrated, auth]);

  useEffect(() => {
    if (!rehydrated || !auth?.user) return;

    let idleTimer: number | undefined;
    let lastBroadcastAt = 0;
    const timeoutMs = Math.max(1, IDLE_TIMEOUT_MINUTES) * 60 * 1000;

    const forceTimeoutLogout = async () => {
      try {
        await userLogout();
      } catch {
        // Ignore network errors; client logout must still proceed.
      }
      clearClientAuthState();
      localStorage.setItem(
        SESSION_TIMEOUT_EVENT_KEY,
        JSON.stringify({ reason: "SESSION_IDLE_TIMEOUT", at: Date.now() }),
      );
      router.replace("/login");
    };

    const resetIdleTimer = (broadcast: boolean) => {
      if (idleTimer) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        void forceTimeoutLogout();
      }, timeoutMs);

      if (broadcast) {
        const now = Date.now();
        // Prevent excessive storage writes from high-frequency events like mousemove
        if (now - lastBroadcastAt >= 15_000) {
          lastBroadcastAt = now;
          localStorage.setItem(SESSION_ACTIVITY_EVENT_KEY, String(now));
        }
      }
    };

    const onLocalActivity = () => resetIdleTimer(true);

    const activityEvents: Array<keyof WindowEventMap> = [
      "mousemove",
      "mousedown",
      "keydown",
      "scroll",
      "touchstart",
    ];

    activityEvents.forEach((eventName) =>
      window.addEventListener(eventName, onLocalActivity, { passive: true }),
    );

    resetIdleTimer(false);

    return () => {
      if (idleTimer) window.clearTimeout(idleTimer);
      activityEvents.forEach((eventName) =>
        window.removeEventListener(eventName, onLocalActivity),
      );
    };
  }, [rehydrated, auth?.user, router]);

  useEffect(() => {
    if (!rehydrated || !auth?.user) return;
    if (!requiresSingleSession(auth.user?.role)) return;

    const heartbeatTimer = window.setInterval(() => {
      void sessionHeartbeat().catch(() => undefined);
    }, Math.max(15_000, PRESENCE_HEARTBEAT_INTERVAL_MS));

    void sessionHeartbeat().catch(() => undefined);

    return () => {
      window.clearInterval(heartbeatTimer);
    };
  }, [rehydrated, auth?.user]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === SESSION_TIMEOUT_EVENT_KEY && event.newValue) {
        clearClientAuthState();
        router.replace("/login");
        return;
      }

      if (event.key === SESSION_ACTIVITY_EVENT_KEY && event.newValue) {
        // Synthetic activity ping from another tab to keep timers aligned.
        // Dispatching event keeps logic centralized in local activity handling.
        window.dispatchEvent(new Event("mousemove"));
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [router]);

  return null;
}
