import { Role } from "../constants/roles";

export type ModulePermission = {
  moduleCode: string;
  canRead: boolean;
  canWrite: boolean;
};

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface AuthState {
  token: string;
  user: AuthUser;
  userExistInDivision: boolean;
  permissions: Record<string, { canRead: boolean; canWrite: boolean }>;
}
