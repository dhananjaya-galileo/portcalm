// admin.dto.ts
import { Role } from "../../../config/roles";
import { SimplifiedPermission } from "../../../utils/loginPermissionFormater";
import { UserTag } from "../../../../prisma/generated/prisma/enums";

// DTO for creating initial super admin
export class CreateInitialSuperAdminDto {
  name: string;
  email: string;
  password: string;
  phone?: string;
  role: Role.SUPER_ADMIN;
  team?: string;
  isAccepted?: boolean;
  // isInvited?: boolean;

  constructor(data: any) {
    this.name = data.name;
    this.email = data.email;
    this.password = data.password;
    this.phone = data.phone;
    this.role = Role.SUPER_ADMIN;
    this.team = data.team;
    this.isAccepted = data.isAccepted;
    // this.isInvited = data.isInvited;
  }
}

// DTO for creating user
export class CreateUserDto {
  name: string;
  email: string;
  password?: string;
  phone?: string;
  role: string;
  divisionId?: number;
  team?: string;
  isAccepted?: boolean;
  tags?: UserTag[];
  // isInvited?: boolean;

  constructor(data: any) {
    this.name = data.name;
    this.email = data.email;
    this.password = data.password;
    this.phone = data.phone;
    this.role = data.role;
    this.team = data.team;
    this.divisionId = data.divisionId ? parseInt(data.divisionId) : undefined;
    this.isAccepted = data.isAccepted;
    this.tags = data.tags;
    // this.isInvited = data.isInvited;
  }
}

// DTO for login
export class LoginDto {
  email: string;
  password: string;
  rememberMe: boolean;

  constructor(data: any) {
    this.email = data.email;
    this.password = data.password;
    this.rememberMe = !!data.rememberMe;
  }
}

// DTO for update user
export class UpdateUserDto {
  name?: string;
  email?: string;
  phone?: string;
  role?: Role;
  divisionId?: number;
  isActive?: boolean;

  constructor(data: any) {
    if (data.name !== undefined) this.name = data.name;
    if (data.email !== undefined) this.email = data.email;
    if (data.phone !== undefined) this.phone = data.phone;
    if (data.role !== undefined) this.role = data.role;
    if (data.divisionId !== undefined) this.divisionId = parseInt(data.divisionId);
    if (data.isActive !== undefined) this.isActive = data.isActive;
  }
}

// DTO for change password
export class ChangePasswordDto {
  currentPassword: string;
  newPassword: string;

  constructor(data: any) {
    this.currentPassword = data.currentPassword;
    this.newPassword = data.newPassword;
  }
}

// Response DTO for user (excludes sensitive data)
export class UserResponseDto {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: Role;
  divisionId?: number | null;
  publicId: string;
  isActive: boolean;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
  constructor(user: any) {
    this.id = user.id;
    this.name = user.name;
    this.email = user.email;
    this.phone = user.phone;
    this.role = user.role;
    this.divisionId = user.divisionId;
    this.isActive = user.isActive;
    this.isDeleted = user.isDeleted;
    this.createdAt = user.createdAt;
    this.updatedAt = user.updatedAt;
    this.publicId = user.publicId;
  }
}

// Response DTO for login
export class LoginResponseDto {
  user: UserResponseDto;
  token: string;
  tokenExpiresAt: number;
  userExistInDivision?: boolean | null | undefined;
  modules?: SimplifiedPermission[] | undefined;

  constructor(user: any, token: string, tokenExpiresAt: number, permissionModule?: SimplifiedPermission[] | undefined, userExistInDivision?: boolean | null | undefined) {
    this.user = new UserResponseDto(user);
    this.token = token;
    this.tokenExpiresAt = tokenExpiresAt;
    this.userExistInDivision = userExistInDivision;
    this.modules = permissionModule;
  }
}

// DTO for query filters
export class UserFilterDto {
  role?: Role;
  isActive?: boolean;
  isDeleted?: boolean;
  divisionId?: number;
  page?: number;
  limit?: number;

  constructor(data: any) {
    if (data.role !== undefined) this.role = data.role;
    if (data.isActive !== undefined) this.isActive = data.isActive === 'true' || data.isActive === true;
    if (data.isDeleted !== undefined) this.isDeleted = data.isDeleted === 'true' || data.isDeleted === true;
    if (data.divisionId !== undefined) this.divisionId = parseInt(data.divisionId);
    if (data.page !== undefined) this.page = parseInt(data.page);
    if (data.limit !== undefined) this.limit = parseInt(data.limit);
  }
}