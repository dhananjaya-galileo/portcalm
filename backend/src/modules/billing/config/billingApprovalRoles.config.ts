import { Role } from "../../../config/roles";

// General HR Manager can also view/act on reports sitting at a Senior Manager HR or GM step,
// so an absence on the SrHR/GM side doesn't block the chain.
export const ROLE_APPROVAL_OVERRIDES: Record<string, string[]> = {
  [Role.GENERAL_HR_MANAGER]: [Role.SENIOR_MANAGER_HR, Role.GM],
};

// Roles nobody stands in for on a given report type: the GM step of LEP/RVP/Visa Revenue is the GM's alone.
const NO_STAND_IN_ROLES: Record<string, string[]> = {
  LEP: [Role.GM],
  RVP: [Role.GM],
  VISA_REVENUE: [Role.GM],
};

const canStandInFor = (role: string, category: string) => !(NO_STAND_IN_ROLES[category] ?? []).includes(role);

export function getEffectiveApprovalRoles(userRole: string, category: string): string[] {
  return [userRole, ...(ROLE_APPROVAL_OVERRIDES[userRole] ?? []).filter((r) => canStandInFor(r, category))];
}

// Inverse of getEffectiveApprovalRoles: every role that may act on a step with these allowedRoles.
export function getRolesThatCanActOn(allowedRoles: string[], category: string): string[] {
  const overriding = Object.entries(ROLE_APPROVAL_OVERRIDES)
    .filter(([, covered]) => covered.some((r) => allowedRoles.includes(r) && canStandInFor(r, category)))
    .map(([role]) => role);
  return [...new Set([...allowedRoles, ...overriding])];
}

// Finance's step on the revenue reports is an acceptance: it can be accepted but never rejected.
const ACCEPT_ONLY_CATEGORIES: string[] = ["HR_REVENUE", "VISA_REVENUE"];
const ACCEPT_ONLY_ROLES: string[] = [Role.FINANCE_TEAM, Role.FINANCE_HEAD];

export function isAcceptOnlyStep(category: string, allowedRoles: string[]): boolean {
  return ACCEPT_ONLY_CATEGORIES.includes(category) && allowedRoles.some((r) => ACCEPT_ONLY_ROLES.includes(r));
}

// Who decides on a new report version that dropped an employee.
// No stand-ins here, unlike the flow steps above.
export const VERSION_APPROVER_ROLES: Record<string, string[]> = {
  HRM: [Role.GENERAL_HR_MANAGER],
  ONB: [Role.GENERAL_HR_MANAGER],
  LEP: [Role.GM],
  RVP: [Role.GM],
};

export const VERSIONED_BILLING_CATEGORIES = Object.keys(VERSION_APPROVER_ROLES);
