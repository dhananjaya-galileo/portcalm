import { Role } from "@/constants/roles";

/**
 * HR module role config – single source of truth for who can do what.
 * Use with useHrRole() for dynamic, scalable, role-based UI.
 */
export const HR_ROLE_CONFIG = {
  /** Roles that can access the HRBP module at all */
  moduleRoles: [Role.HRBP, Role.HRBP_HEAD, Role.HR_OPS, Role.HR_MANAGER, Role.SENIOR_MANAGER_HR] as const,

  /** Roles that see "HRBP" scope (own division / assigned employees) */
  hrbpScopeRoles: [Role.HRBP] as const,

  /** Roles that see "HRBP Head" scope (all divisions, analytics, HRBP metrics) */
  headScopeRoles: [Role.HRBP_HEAD, Role.HR_MANAGER, Role.SENIOR_MANAGER_HR] as const,

  /** Roles that can access HR Analytics page */
  analyticsRoles: [Role.HRBP_HEAD, Role.HR_MANAGER, Role.SENIOR_MANAGER_HR] as const,

  /** Roles that can access Employee Directory, Onboarding, Probation, Contracts, Candidates, Offers, Self-Service */
  standardHrPagesRoles: [
    Role.HRBP,
    Role.HRBP_HEAD,
    Role.HR_OPS,
    Role.HR_MANAGER,
    Role.SENIOR_MANAGER_HR,
  ] as const,

  /**
   * Client Service Head/Team reuse the HRBP Head employees/candidates/dashboard
   * UI (see components/modules/hrbp-head), scoped read-only to their assigned
   * Division/Sub-Division — never onboarding-workflow actions.
   */
  clientServiceRoles: [Role.CLIENT_SERVICE_HEAD, Role.CLIENT_SERVICE_TEAM] as const,
} as const;

export type HrModuleRole = (typeof HR_ROLE_CONFIG.moduleRoles)[number];
export type HrHeadScopeRole = (typeof HR_ROLE_CONFIG.headScopeRoles)[number];

export function isHrModuleRole(role: string): role is HrModuleRole {
  return HR_ROLE_CONFIG.moduleRoles.includes(role as HrModuleRole);
}

export function isHeadScopeRole(role: string): role is HrHeadScopeRole {
  return HR_ROLE_CONFIG.headScopeRoles.includes(role as HrHeadScopeRole);
}

export function canAccessHrAnalytics(role: string): boolean {
  return HR_ROLE_CONFIG.analyticsRoles.includes(role as HrHeadScopeRole);
}

export function isClientServiceRole(role: string): boolean {
  return HR_ROLE_CONFIG.clientServiceRoles.includes(
    role as (typeof HR_ROLE_CONFIG.clientServiceRoles)[number],
  );
}

/** HRIS employee approvals: reviews, PIPs, confirmations (shared division-head routes). */
export const HRIS_EMPLOYEE_APPROVAL_ROLES = [
  Role.HR_MANAGER,
  Role.HR_OPS,
  Role.DIVISION_HEAD,
  Role.HRBP,
  Role.HRBP_HEAD,
  Role.ONBOARDING_REVIEWER,
] as const;
