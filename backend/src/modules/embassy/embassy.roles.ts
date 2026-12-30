import { Role } from "../../config/roles";

/** Roles that pick an embassy on an Entry Visa application (PP-1373). "Visa Head" is read as Visa Team Head. */
export const EMBASSY_SELECT_ROLES: Role[] = [
  Role.SUPER_ADMIN,
  Role.VISA_TEAM,
  Role.VISA_TEAM_HEAD,
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
];

/** Roles that maintain the embassy list (add, edit, deactivate, map to a country). */
export const EMBASSY_MANAGE_ROLES: Role[] = [Role.SUPER_ADMIN, Role.VISA_TEAM, Role.VISA_TEAM_HEAD];
