// userRoles.dto.ts
import { IsString, IsUUID, IsNotEmpty, IsOptional } from "class-validator";

/**
 * DTO for assigning a role to a user
 */
export class AssignRoleDto {
  @IsString()
  @IsUUID()
  @IsNotEmpty()
  userId!: string;

  @IsString()
  @IsUUID()
  @IsNotEmpty()
  roleId!: string;
}

/**
 * DTO for removing a role from a user
 */
export class RemoveRoleDto {
  @IsString()
  @IsUUID()
  @IsNotEmpty()
  userId!: string;

  @IsString()
  @IsUUID()
  @IsNotEmpty()
  roleId!: string;
}

/**
 * DTO for bulk role assignment
 */
export class BulkAssignRolesDto {
  @IsString()
  @IsUUID()
  @IsNotEmpty()
  userId!: string;

  @IsNotEmpty()
  roleIds!: string[];
}

/**
 * Response DTO for UserRole
 */
export class UserRoleResponseDto {
  id: string;
  userId: string;
  roleId: string;
  roleName?: string;
  roleDescription?: string;

  constructor(userRole: any) {
    this.id = userRole.id;
    this.userId = userRole.userId;
    this.roleId = userRole.roleId;
    
    // Include role details if available
    if (userRole.role) {
      this.roleName = userRole.role.name;
      this.roleDescription = userRole.role.description;
    }
  }
}

/**
 * Response DTO for user with roles
 */
export class UserWithRolesResponseDto {
  id: string;
  name: string;
  email: string;
  roles: {
    id: string;
    name: string;
    description?: string;
  }[];

  constructor(user: any, userRoles: any[]) {
    this.id = user.id;
    this.name = user.name;
    this.email = user.email;
    this.roles = userRoles.map(ur => ({
      id: ur.role.id,
      name: ur.role.name,
      description: ur.role.description,
    }));
  }
}

/**
 * Query DTO for filtering user roles
 */
export class UserRolesQueryDto {
  @IsOptional()
  @IsString()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @IsString()
  @IsUUID()
  roleId?: string;
}

/**
 * DTO for assigning role by name (alternative)
 */
export class AssignRoleByNameDto {
  @IsString()
  @IsUUID()
  @IsNotEmpty()
  userId!: string;

  @IsString()
  @IsNotEmpty()
  roleName!: string;
}