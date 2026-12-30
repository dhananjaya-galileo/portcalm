export interface PermissionEntity {
  moduleCode: string;
  canRead: boolean;
  canWrite: boolean;
}

export interface RolePermission {
  id: string;
  roleId: string;
  permissionId: string;
  permission: PermissionEntity;
}

export interface SimplifiedPermission {
  moduleCode: string;
  canRead: boolean;
  canWrite: boolean;
}


export function extractModulePermissions(
  permissions: any[] | RolePermission[]
): SimplifiedPermission[] {
  return permissions.map(({ permission }) => ({
    moduleCode: permission.moduleCode,
    canRead: permission.canRead,
    canWrite: permission.canWrite,
  }));
}
