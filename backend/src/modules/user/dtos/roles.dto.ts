// roles.dto.ts
import {
  IsString,
  IsBoolean,
  IsOptional,
  IsNotEmpty,
  MinLength,
  MaxLength,
  IsUUID,
  IsArray,
} from "class-validator";

/**
 * DTO for creating a new role
 */
export class CreateRoleDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsString()
  displayName?: string;

  @IsOptional()
  @IsBoolean()
  isSystemRole?: boolean;

  @IsOptional()
  @IsArray()
  modules!: {
    moduleCode: string;
    canRead: boolean;
    canWrite: boolean;
  }[];
}

/**
 * DTO for updating a role
 */
export class UpdateRoleDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isSystemRole?: boolean;
}

/**
 * Response DTO for Role
 */
export class RoleResponseDto {
  id: string;
  name: string;
  description?: string | null;
  isSystemRole: boolean;
  createdAt: Date;
  updatedAt: Date;

  constructor(role: any) {
    this.id = role.id;
    this.name = role.name;
    this.description = role.description;
    this.isSystemRole = role.isSystemRole ?? false;
    this.createdAt = role.createdAt;
    this.updatedAt = role.updatedAt;
  }
}

/**
 * Response DTO for Role with Permissions
 */
export class RoleWithPermissionsResponseDto {
  id: string;
  name: string;
  description?: string | null;
  isSystemRole: boolean;
  createdAt: Date;
  updatedAt: Date;
  permissions: {
    id: string;
    name: string;
    resource?: string;
    action?: string;
  }[];

  constructor(role: any) {
    this.id = role.id;
    this.name = role.name;
    this.description = role.description;
    this.isSystemRole = role.isSystemRole ?? false;
    this.createdAt = role.createdAt;
    this.updatedAt = role.updatedAt;
    this.permissions = role.rolePermissions
      ? role.rolePermissions.map((rp: any) => ({
          id: rp.permission.id,
          name: rp.permission.name,
          resource: rp.permission.resource,
          action: rp.permission.action,
        }))
      : [];
  }
}

/**
 * Response DTO for Role with Users
 */
export class RoleWithUsersResponseDto {
  id: string;
  name: string;
  description?: string | null;
  isSystemRole: boolean;
  createdAt: Date;
  updatedAt: Date;
  users: {
    id: string;
    name: string;
    email: string;
  }[];
  userCount: number;

  constructor(role: any) {
    this.id = role.id;
    this.name = role.name;
    this.description = role.description;
    this.isSystemRole = role.isSystemRole ?? false;
    this.createdAt = role.createdAt;
    this.updatedAt = role.updatedAt;
    this.users = role.userRoles
      ? role.userRoles.map((ur: any) => ({
          id: ur.user.id,
          name: ur.user.name,
          email: ur.user.email,
        }))
      : [];
    this.userCount = this.users.length;
  }
}

/**
 * Response DTO for Role with full relations
 */
export class RoleWithRelationsResponseDto {
  id: string;
  name: string;
  description?: string | null;
  isSystemRole: boolean;
  createdAt: Date;
  updatedAt: Date;
  permissions: {
    id: string;
    name: string;
    resource?: string;
    action?: string;
  }[];
  users: {
    id: string;
    name: string;
    email: string;
  }[];
  userCount: number;

  constructor(role: any) {
    this.id = role.id;
    this.name = role.name;
    this.description = role.description;
    this.isSystemRole = role.isSystemRole ?? false;
    this.createdAt = role.createdAt;
    this.updatedAt = role.updatedAt;
    this.permissions = role.rolePermissions
      ? role.rolePermissions.map((rp: any) => ({
          id: rp.permission.id,
          name: rp.permission.name,
          resource: rp.permission.resource,
          action: rp.permission.action,
        }))
      : [];
    this.users = role.userRoles
      ? role.userRoles.map((ur: any) => ({
          id: ur.user.id,
          name: ur.user.name,
          email: ur.user.email,
        }))
      : [];
    this.userCount = this.users.length;
  }
}

/**
 * Query DTO for filtering roles
 */
export class RolesQueryDto {
  @IsOptional()
  @IsBoolean()
  isSystemRole?: boolean;

  @IsOptional()
  @IsString()
  search?: string; // Search by name or description

  @IsOptional()
  @IsString()
  skip?: string;

  @IsOptional()
  @IsString()
  take?: string;
}

/**
 * DTO for bulk role creation
 */
export class BulkCreateRolesDto {
  @IsArray()
  @IsNotEmpty()
  roles!: CreateRoleDto[];
}

/**
 * DTO for checking role name availability
 */
export class CheckRoleNameDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsString()
  @IsUUID()
  excludeId?: string;
}

/**
 * Response DTO for role deletion check
 */
export class CanDeleteRoleResponseDto {
  canDelete: boolean;
  reason?: string;

  constructor(data: { canDelete: boolean; reason?: string }) {
    this.canDelete = data.canDelete;
    this.reason = data.reason;
  }
}

/**
 * List Response DTO with pagination
 */
export class RolesListResponseDto {
  data: RoleResponseDto[];
  total: number;
  skip: number;
  take: number;

  constructor(
    roles: any[],
    total: number,
    skip: number = 0,
    take: number = 10
  ) {
    this.data = roles.map((role) => new RoleResponseDto(role));
    this.total = total;
    this.skip = skip;
    this.take = take;
  }
}
