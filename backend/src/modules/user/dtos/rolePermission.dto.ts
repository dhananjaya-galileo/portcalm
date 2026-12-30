import { IsString, IsUUID, IsOptional, IsArray } from 'class-validator';

/**
 * DTO for creating a new role permission
 */
export class CreateRolePermissionDto {
  @IsString()
  @IsUUID()
  roleId!: string;

  @IsString()
  @IsUUID()
  permissionId!: string;
}

/**
 * DTO for bulk assigning permissions to a role
 */
export class BulkAssignPermissionsDto {
  @IsString()
  @IsUUID()
  roleId!: string;

  @IsArray()
  @IsUUID('4', { each: true })
  permissionIds!: string[];
}

/**
 * DTO for bulk assigning roles to a permission
 */
export class BulkAssignRolesDto {
  @IsString()
  @IsUUID()
  permissionId!: string;

  @IsArray()
  @IsUUID('4', { each: true })
  roleIds!: string[];
}

/**
 * DTO for role permission response
 */
export class RolePermissionResponseDto {
  id!: string;
  roleId!: string;
  permissionId!: string;
  role?: any;
  permission?: any;

  constructor(data: any) {
    this.id = data.id;
    this.roleId = data.roleId;
    this.permissionId = data.permissionId;
    this.role = data.role;
    this.permission = data.permission;
  }
}

/**
 * DTO for role permission response with details
 */
export class RolePermissionDetailResponseDto {
  id!: string;
  roleId!: string;
  permissionId!: string;
  role!: {
    id: string;
    name: string;
  };
  permission!: {
    id: string;
    moduleCode: string;
    action: string;
    canRead: boolean;
    canWrite: boolean;
  };

  constructor(data: any) {
    this.id = data.id;
    this.roleId = data.roleId;
    this.permissionId = data.permissionId;
    this.role = {
      id: data.role.id,
      name: data.role.name,
    };
    this.permission = {
      id: data.permission.id,
      moduleCode: data.permission.moduleCode,
      action: data.permission.action,
      canRead: data.permission.canRead,
      canWrite: data.permission.canWrite,
    };
  }
}

/**
 * DTO for filtering role permissions
 */
export class FilterRolePermissionDto {
  @IsString()
  @IsUUID()
  @IsOptional()
  roleId?: string;

  @IsString()
  @IsUUID()
  @IsOptional()
  permissionId?: string;

  @IsString()
  @IsOptional()
  moduleCode?: string;

  @IsString()
  @IsOptional()
  action?: string;
}

/**
 * DTO for role permission query with pagination
 */
export class RolePermissionQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  page?: number;

  @IsOptional()
  limit?: number;

  @IsOptional()
  sortBy?: string;

  @IsOptional()
  sortOrder?: 'asc' | 'desc';
}

/**
 * DTO for removing permissions from a role
 */
export class RemovePermissionsDto {
  @IsString()
  @IsUUID()
  roleId!: string;

  @IsArray()
  @IsUUID('4', { each: true })
  permissionIds!: string[];
}