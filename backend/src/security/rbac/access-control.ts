// rbac/access-control.class.ts
import { Role } from "./roles";
import { Permission, ROLE_PERMISSIONS } from "./permissions";

export class AccessControl {
  /**
   * Checks if a given role has a specific permission
   */
  public hasPermission(role: Role, ...permissions: Permission[]): boolean {
    const rolePerms = ROLE_PERMISSIONS[role] || [];
    return permissions.some((permission) => rolePerms.includes(permission));
  }

  /**
   * Determines if a user with creatorRole can create a user with targetRole
   */
  public canCreateUser(creatorRole: Role, targetRole: Role): boolean {
    // Map roles to their "create" permissions
    const permissionMap: Record<Role, Permission> = {
      [Role.SUPER_ADMIN]: Permission.CREATE_SUPER_ADMIN,
      [Role.FINANCE_HEAD]: Permission.CREATE_FINANCE_HEAD,
      [Role.HRBP_HEAD]: Permission.CREATE_HRBP_HEAD,
      [Role.VISA_TEAM_HEAD]: Permission.CREATE_VISA_HEAD,
      [Role.VISA_APPROVER]: Permission.CREATE_VISA_HEAD,
      [Role.FINANCE_TEAM]: Permission.CREATE_FINANCE_TEAM,
      [Role.HRBP]: Permission.CREATE_HRBP,
      [Role.DIVISION_ER]: Permission.CREATE_DIVISION_ER,
      [Role.DIVISION_HEAD]: Permission.CREATE_DIVISION_HEAD,
      [Role.ONBOARDING_REVIEWER]: Permission.CREATE_ONBOARDING_REVIEWER,
      [Role.ONBOARDING_APPROVER]: Permission.CREATE_ONBOARDING_APPROVER,
      [Role.ONBOARDING_HEAD]: Permission.CREATE_ONBOARDING_HEAD,
      [Role.VISA_TEAM]: Permission.CREATE_VISA_TEAM,
      [Role.POEA_VISA_PROCESSOR]: Permission.CREATE_POEA_VISA_PROCESSOR,
      [Role.SENIOR_MANAGER_HR]: Permission.CREATE_SENIOR_MANAGER_HR,
      [Role.GM]: Permission.CREATE_GM,
      [Role.CEO]: Permission.CREATE_CEO,
      [Role.CANDIDATE]: Permission.CREATE_CANDIDATE,
      [Role.PAYROLL_HEAD]: Permission.CREATE_PAYROLL_HEAD,
      [Role.PAYROLL_ADMINISTRATOR]: Permission.CREATE_PAYROLL_ADMINISTRATOR,
      [Role.PAYROLL_COMPLIANCE_OFFICER]:
        Permission.CREATE_PAYROLL_COMPLIANCE_OFFICER,
      [Role.DIVISION_PAYROLL_APPROVER]:
        Permission.CREATE_DIVISION_PAYROLL_APPROVER,
      [Role.EMPLOYEE]: Permission.CREATE_EMPLOYEE,
      [Role.VISA_REVIEWER] : Permission.CREATE_VISA_REVIEWER,
      [Role.COO] : Permission.CREATE_COO,
      [Role.HR_OPS] : Permission.CREATE_HR_OPS,
      [Role.HR_MANAGER] : Permission.CREATE_HR_MANAGER,
      [Role.PAYROLL_TEAM] : Permission.CREATE_PAYROLL_TEAM,
      [Role.PAYROLL_ANALYST] : Permission.CREATE_PAYROLL_ANALYST,
      [Role.FINANCE_CONTROLLER] : Permission.CREATE_FINANCE_CONTROLLER,
      [Role.GENERAL_HR_MANAGER]: Permission.CREATE_GENERAL_HR_MANAGER,
      [Role.CLIENT_SERVICE_HEAD]: Permission.CREATE_CLIENT_SERVICE_HEAD,
      [Role.CLIENT_SERVICE_TEAM]: Permission.CREATE_CLIENT_SERVICE_TEAM,
      [Role.HR_DATA_ANALYST]: Permission.CREATE_HR_DATA_ANALYST,
    };

    const requiredPermission = permissionMap[targetRole];

    // If no permission is defined for this role, disallow creation
    if (!requiredPermission) return false;

    // Return true if creatorRole has the required permission
    return this.hasPermission(creatorRole, requiredPermission);
  }

  /**
   * Optional: Check multiple permissions at once (AND logic)
   */
  public hasAllPermissions(role: Role, permissions: Permission[]): boolean {
    return permissions.every((perm) => this.hasPermission(role, perm));
  }

  /**
   * Optional: Check if role has any of the given permissions (OR logic)
   */
  public hasAnyPermission(role: Role, permissions: Permission[]): boolean {
    return permissions.some((perm) => this.hasPermission(role, perm));
  }
}
