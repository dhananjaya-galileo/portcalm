"use client";

import { useMemo } from "react";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import {
  HR_ROLE_CONFIG,
  canAccessHrAnalytics,
  isClientServiceRole,
  isHeadScopeRole,
  isHrModuleRole,
} from "@/config/hr-role.config";

export type HrRoleContext = {
  role: Role | string | undefined;
  isHrbp: boolean;
  isHrbpHead: boolean;
  isSeniorManagerHr: boolean;
  isHeadScope: boolean;
  canAccessAnalytics: boolean;
  canAccessModule: boolean;
  roleLabel: string;
  /** Client Service Head/Team: view-only, never allowed to touch onboarding workflow actions. */
  isClientService: boolean;
};

/**
 * Single hook for HR module – use in any HRBP/HRBP Head page for dynamic, role-based UI.
 * Scalable: add new flags here and in hr-role.config when you add roles or permissions.
 */
export function useHrRole(): HrRoleContext {
  const auth = useAuthStore((s) => s.auth);
  const role = auth?.user?.role as Role | undefined;

  return useMemo(() => {
    const isHrbp = role === Role.HRBP;
    const isHrbpHead = role === Role.HRBP_HEAD;
    const isSeniorManagerHr = role === Role.SENIOR_MANAGER_HR;
    const isClientService = role != null && isClientServiceRole(role);
    // Client Service Head gets the same purple "head" badge as HRBP Head;
    // Client Service Team gets the regular blue badge, like HRBP.
    const isHeadScope =
      (role != null && isHeadScopeRole(role)) ||
      role === Role.CLIENT_SERVICE_HEAD;
    const canAccessAnalytics = role != null && canAccessHrAnalytics(role);
    const canAccessModule = (role != null && isHrModuleRole(role)) || isClientService;

    const roleLabel =
      role === Role.HRBP
        ? "HR Business Partner"
        : role === Role.HRBP_HEAD
          ? "HRBP Head"
          : role === Role.HR_OPS
            ? "HR Ops"
            : role === Role.HR_MANAGER
              ? "HR Manager"
              : role === Role.SENIOR_MANAGER_HR
                ? "Senior Manager HR"
                : role === Role.CLIENT_SERVICE_HEAD
                  ? "Client Service Head"
                  : role === Role.CLIENT_SERVICE_TEAM
                    ? "Client Service Team"
                    : "HR User";

    return {
      role,
      isHrbp,
      isHrbpHead,
      isSeniorManagerHr,
      isHeadScope,
      canAccessAnalytics,
      canAccessModule,
      roleLabel,
      isClientService,
    };
  }, [role]);
}
