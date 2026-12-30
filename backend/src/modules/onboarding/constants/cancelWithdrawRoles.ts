import { Role } from "../../../config/roles";

/** Roles that may cancel or withdraw an onboarding candidate at any workflow stage. */
export const CANCEL_WITHDRAW_ROLES: Role[] = [
  Role.SUPER_ADMIN,
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
  Role.HRBP,
  Role.HRBP_HEAD,
  Role.ONBOARDING_REVIEWER,
  Role.ONBOARDING_APPROVER,
  Role.SENIOR_MANAGER_HR,
  Role.GENERAL_HR_MANAGER,
  Role.GM,
  Role.VISA_REVIEWER,
  Role.VISA_APPROVER,
  Role.VISA_TEAM_HEAD,
  Role.VISA_TEAM,
  Role.POEA_VISA_PROCESSOR,
];

const DIVISION_SCOPED_ROLES = new Set<Role>([
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
  Role.HRBP,
  Role.HRBP_HEAD,
]);

export function isDivisionScopedCancelRole(role: Role): boolean {
  return DIVISION_SCOPED_ROLES.has(role);
}

/** Roles whose cancel/withdraw request must be approved by the Division Head
 *  before the OnboardingForm is actually cancelled. */
const ROLES_REQUIRING_DIVISION_HEAD_APPROVAL = new Set<Role>([
  Role.DIVISION_ER,
  Role.HRBP,
  Role.HRBP_HEAD,
]);

export function requiresDivisionHeadApprovalForCancel(role: Role): boolean {
  return ROLES_REQUIRING_DIVISION_HEAD_APPROVAL.has(role);
}

/**
 * Returns the required approver role for a cancel/withdraw request based on
 * the requester's role and the candidate type (Expat vs Local).
 * Returns null if the actor role has direct authority to cancel without approval (e.g. SUPER_ADMIN).
 *
 * Rules:
 * - Division ER (and HRBP / HRBP Head) -> Division Head approval required
 * - Division Head (Expat applications) -> Visa Head approval required
 * - Division Head (Local applications) -> Onboarding Head approval required
 */
export function getRequiredApproverForCancel(
  role: Role,
  isExpat: boolean,
): Role | null {
  if (ROLES_REQUIRING_DIVISION_HEAD_APPROVAL.has(role)) {
    return Role.DIVISION_HEAD;
  }
  if (role === Role.DIVISION_HEAD) {
    return isExpat ? Role.VISA_TEAM_HEAD : Role.ONBOARDING_HEAD;
  }
  return null;
}
