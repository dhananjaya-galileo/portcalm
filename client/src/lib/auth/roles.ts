import { Role } from "@/constants/roles";

export const hasRoleAccess = (userRole: Role, allowedRoles: Role[]) => {
  return allowedRoles.includes(userRole);
};
