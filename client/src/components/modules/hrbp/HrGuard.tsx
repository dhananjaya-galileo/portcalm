"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Role } from "@/constants/roles";
import { useHrRole } from "@/hooks/useHrRole";
import { getDefaultDashboard } from "@/config/sidebar-config";

type HrGuardProps = {
  children: React.ReactNode;
  /** Only these roles can see content. Default: all HR module roles. */
  allowedRoles?: readonly Role[];
  /** If no access: redirect here. Default: user's dashboard based on role */
  redirectTo?: string;
  /** If true, show "Access denied" message instead of redirect */
  showMessage?: boolean;
};

/**
 * Role-based guard for HR pages. Use to restrict Analytics (HRBP Head only) or any future role-specific page.
 */
export function HrGuard({
  children,
  allowedRoles,
  redirectTo,
  showMessage = false,
}: HrGuardProps) {
  const router = useRouter();
  const { role, canAccessModule } = useHrRole();

  const allowed = allowedRoles
    ? role != null && allowedRoles.includes(role as Role)
    : canAccessModule;

  const effectiveRedirectTo =
    redirectTo ?? (role ? getDefaultDashboard(role) : "/hrbp/dashboard");

  useEffect(() => {
    if (!allowed && !showMessage) {
      router.replace(effectiveRedirectTo);
    }
  }, [allowed, showMessage, effectiveRedirectTo, router]);

  if (!allowed && showMessage) {
    return (
      <div className="min-h-screen bg-gray-50 p-6 flex items-center justify-center">
        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-8 max-w-md text-center">
          <h2 className="text-lg font-semibold text-gray-900">
            Access restricted
          </h2>
          <p className="text-sm text-gray-600 mt-2">
            You do not have permission to access this page.
          </p>
          <button
            type="button"
            onClick={() => router.push(effectiveRedirectTo)}
            className="mt-4 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm hover:bg-blue-700"
          >
            Go to dashboard
          </button>
        </div>
      </div>
    );
  }

  if (!allowed) {
    return null;
  }

  return <>{children}</>;
}
