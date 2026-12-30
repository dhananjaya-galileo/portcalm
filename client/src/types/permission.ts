// types/permission.ts
export interface Permission {
  id: string;
  name: string;
  module: ModuleType;
  action: PermissionAction;
  description?: string;
}

export interface Role {
  id: string;
  name: string;
  description?: string;
  isSystemRole: boolean;
  permissions: Permission[];
  createdAt: Date;
  updatedAt: Date;
}

export interface UserRoleAssignment {
  userId: string;
  roleId: string;
  assignedAt: Date;
  assignedBy: string;
}

export type ModuleType =
  | "onboarding"
  | "visa_operations"
  | "payroll"
  | "hr_operations"
  | "analytics"
  | "system_settings";

export type PermissionAction =
  | "view"
  | "create"
  | "edit"
  | "delete"
  | "approve"
  | "export"
  | "import";

export interface Role {
  id: string;
  name: string;
  description1: string;
  permissions1: string[];
  userCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  status: "active" | "inactive" | "pending";
  lastActive: Date;
  avatar?: string;
}

export interface Permission {
  id: string;
  name: string;
  description2: string;
  category: string;
}

export interface InviteUserData {
  email: string;
  roleId: string;
  name: string;
}
