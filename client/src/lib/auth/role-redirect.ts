// lib/auth/role-redirect.ts
import { Role } from "@/constants/roles";

export const roleRedirectMap: Record<Role, string> = {
  [Role.SUPER_ADMIN]: "/super-admin",
  [Role.ADMIN]: "/admin", // If you have ADMIN role
  [Role.FINANCE_TEAM]: "/finance",
  [Role.FINANCE_HEAD]: "/finance",
  [Role.HR_OPS]: "/hr-ops/dashboard",
  [Role.HR_MANAGER]: "/hr-manager/dashboard",
  [Role.HRBP]: "/hrbp/dashboard", // Regular HRBP goes to /hrbp/dashboard
  [Role.HRBP_HEAD]: "/hrbp-head/dashboard", // HRBP Head goes to /hrbp-head/dashboard
  [Role.DIVISION_ER]: "/division-er",
  [Role.DIVISION_HEAD]: "/division-head",
  [Role.ONBOARDING_REVIEWER]: "/onboarding/reviewer",
  [Role.ONBOARDING_APPROVER]: "/onboarding/approver",
  [Role.ONBOARDING_HEAD]: "/user-guideline",
  [Role.VISA_TEAM]: "/visa",
  [Role.VISA_REVIEWER]: "/visa",
  [Role.VISA_APPROVER]: "/visa/approver",
  [Role.VISA_TEAM_HEAD]: "/visa",
  [Role.POEA_VISA_PROCESSOR]: "/visa",
  [Role.SENIOR_MANAGER_HR]: "/executive",
  [Role.GM]: "/executive",
  [Role.CEO]: "/executive",
  [Role.COO]: "/executive",
  [Role.GENERAL_HR_MANAGER]: "/executive",
  [Role.CANDIDATE]: "/candidate",
  [Role.EMPLOYEE]: "/employee/dashboard",

  // Payroll roles
  [Role.PAYROLL_HEAD]: "/payroll",
  [Role.PAYROLL_ADMINISTRATOR]: "/payroll",
  [Role.PAYROLL_COMPLIANCE_OFFICER]: "/payroll",
  [Role.DIVISION_PAYROLL_APPROVER]: "/payroll",
  [Role.PAYROLL_TEAM]: "/payroll",
  [Role.PAYROLL_ANALYST]: "/payroll",
  [Role.FINANCE_CONTROLLER]: "/finance",

  // Client Service roles
  [Role.CLIENT_SERVICE_HEAD]: "/client-service/dashboard",
  [Role.CLIENT_SERVICE_TEAM]: "/client-service/dashboard",

  [Role.HR_DATA_ANALYST]: "/hr-data-analyst/dashboard",
};

// Helper function to get redirect path
export function getRedirectPath(role: Role): string {
  return roleRedirectMap[role] || "/unauthorized";
}

// Alternative function that uses the same logic as sidebar config
export function getDashboardRedirect(role: Role): string {
  switch (role) {
    case Role.SUPER_ADMIN:
      return "/super-admin";
    case Role.FINANCE_TEAM:
    case Role.FINANCE_HEAD:
      return "/finance";
    case Role.HR_OPS:
      return "/hr-ops/dashboard";
    case Role.HR_MANAGER:
      return "/hr-manager/dashboard";
    case Role.HRBP:
      return "/hrbp/dashboard"; // Regular HRBP
    case Role.HRBP_HEAD:
      return "/hrbp-head/dashboard";
    case Role.CLIENT_SERVICE_HEAD:
    case Role.CLIENT_SERVICE_TEAM:
      return "/client-service/dashboard";
    case Role.HR_DATA_ANALYST:
      return "/hr-data-analyst/dashboard";
    case Role.SENIOR_MANAGER_HR:
      return "/executive";
    case Role.DIVISION_ER:
      return "/division-er";
    case Role.DIVISION_HEAD:
      return "/division-head";
    case Role.VISA_TEAM:
      return "/visa";
    case Role.POEA_VISA_PROCESSOR:
      return "/visa";
    case Role.VISA_REVIEWER:
      return "/visa";
    case Role.VISA_APPROVER:
      return "/visa/approver";
    case Role.VISA_TEAM_HEAD:
      return "/visa";
    case Role.ONBOARDING_REVIEWER:
      return "/onboarding/reviewer";
    case Role.ONBOARDING_APPROVER:
      return "/onboarding/approver";
    case Role.ONBOARDING_HEAD:
      return "/user-guideline";
    case Role.GM:
    case Role.CEO:
    case Role.COO:
    case Role.GENERAL_HR_MANAGER:
      return "/executive";
    case Role.FINANCE_CONTROLLER:
      return "/finance";
    case Role.CANDIDATE:
      return "/candidate";
    case Role.EMPLOYEE:
      return "/employee/dashboard";
    default:
      return "/unauthorized";
  }
}