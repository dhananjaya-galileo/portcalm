import { Role } from "../../../config/roles";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { HrisAccessRepository } from "../repository/hris-access.repository";

export interface HrisActor {
  id: string;
  role: string;
  email?: string | null;
}

export interface HrisEmployeeRef {
  id: string;
  email?: string | null;
  subdivisionCode?: string | null;
}

export interface HrisAccessOptions {
  /** The employee themself may act. */
  self?: boolean;
  /** The employee's mapped supervisor may act. */
  supervisor?: boolean;
  /** These roles may act only on employees in their own sub-divisions. */
  scopedRoles?: Role[];
  /** These roles may act on every employee. */
  unrestrictedRoles?: Role[];
}

/** Roles that see every employee (same rule the resignation cancel/withdraw flow already uses). */
export const HR_UNRESTRICTED_ROLES: Role[] = [
  Role.SUPER_ADMIN,
  Role.HR_OPS,
  Role.HR_MANAGER,
  Role.SENIOR_MANAGER_HR,
  Role.GM,
  Role.GENERAL_HR_MANAGER,
  Role.CEO,
  Role.COO,
];

/** Teams that work on an offboarding checklist (payroll and visa). */
export const OFFBOARDING_TEAM_ROLES: Role[] = [
  Role.PAYROLL_HEAD,
  Role.PAYROLL_TEAM,
  Role.PAYROLL_ANALYST,
  Role.VISA_TEAM,
  Role.VISA_TEAM_HEAD,
];

/** Roles tied to sub-divisions. */
export const SUBDIVISION_SCOPED_ROLES: Role[] = [
  Role.DIVISION_HEAD,
  Role.DIVISION_ER,
  Role.HRBP,
  Role.HRBP_HEAD,
];

/**
 * One place for "may this signed-in user act on this employee's record".
 * The role middleware only says which roles may call a route; this checks that
 * the caller is the right person for the specific employee.
 */
export class HrisAccessService {
  private repo = new HrisAccessRepository();

  async canAccessEmployee(
    actor: HrisActor,
    employee: HrisEmployeeRef,
    opts: HrisAccessOptions,
  ): Promise<boolean> {
    const role = actor.role as Role;

    if (opts.unrestrictedRoles?.includes(role)) return true;

    if (opts.self && actor.email && employee.email &&
        actor.email.trim().toLowerCase() === employee.email.trim().toLowerCase()) {
      return true;
    }

    if (opts.scopedRoles?.includes(role) && employee.subdivisionCode) {
      const codes = await this.repo.findSubdivisionCodesForUser(actor.id);
      if (codes.includes(employee.subdivisionCode)) return true;
    }

    if (opts.supervisor && (await this.repo.isSupervisorOf(actor.id, employee.id))) return true;

    return false;
  }

  async assertCanAccessEmployee(
    actor: HrisActor,
    employee: HrisEmployeeRef,
    opts: HrisAccessOptions,
    message = "You are not authorized to access this employee's record",
  ): Promise<void> {
    if (!(await this.canAccessEmployee(actor, employee, opts))) {
      throw new ErrorHandler(message, 403);
    }
  }

  /** The employee record that belongs to the signed-in user (matched by e-mail), if any. */
  async employeeIdOf(actor: HrisActor): Promise<string | null> {
    if (!actor.email) return null;
    return this.repo.findEmployeeIdByEmail(actor.email);
  }

  async isSupervisorOf(actor: HrisActor, employeeId: string): Promise<boolean> {
    return this.repo.isSupervisorOf(actor.id, employeeId);
  }

  /**
   * A performance or adhoc review: visible to the reviewed employee, the review's supervisor
   * (an employee record id), the sub-division roles for their own employees, and HR / management.
   */
  async assertCanViewReview(
    actor: HrisActor,
    review: { employeeId: string; supervisorId?: string | null },
  ): Promise<void> {
    if (review.supervisorId) {
      const mine = await this.employeeIdOf(actor);
      if (mine && mine === review.supervisorId) return;
    }
    await this.assertCanAccessEmployeeId(actor, review.employeeId, {
      self: true,
      scopedRoles: SUBDIVISION_SCOPED_ROLES,
      unrestrictedRoles: HR_UNRESTRICTED_ROLES,
    }, "You are not authorized to view this review");
  }

  /** Same as assertCanAccessEmployee, loading the employee by id first. */
  async assertCanAccessEmployeeId(
    actor: HrisActor,
    employeeId: string,
    opts: HrisAccessOptions,
    message?: string,
  ): Promise<void> {
    const employee = await this.repo.findEmployeeAccessInfo(employeeId);
    if (!employee || employee.isDeleted) throw new ErrorHandler("Employee not found", 404);
    await this.assertCanAccessEmployee(actor, employee, opts, message);
  }

  /**
   * Sub-division codes a list must be limited to for this user, or null for no limit.
   * Only the sub-division roles are limited; other roles are kept out or let in by the route's role check.
   */
  async subdivisionScope(actor: HrisActor): Promise<string[] | null> {
    if (SUBDIVISION_SCOPED_ROLES.includes(actor.role as Role)) {
      return this.repo.findSubdivisionCodesForUser(actor.id);
    }
    return null;
  }
}
