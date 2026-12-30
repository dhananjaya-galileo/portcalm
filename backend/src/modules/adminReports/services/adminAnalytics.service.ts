// backend/src/modules/adminReports/services/adminAnalytics.service.ts

import { format } from "date-fns";
import { prisma } from "../../../lib/prisma";
import { Role } from "../../../config/roles";
import {
  AdminReportFilters,
  AdminReportKey,
  AdminReportSummary,
  PaginatedReportResult,
} from "../types/adminReports.types";

/** Division ER / Division Head accounts, tracked as their own Monthly Report bucket. */
const DIVISION_ER_HEAD_ROLES: string[] = [Role.DIVISION_ER, Role.DIVISION_HEAD];

/** Excluded from Monthly Report's "System Users" bucket — no admin accounts. */
const ADMIN_ROLES: string[] = [Role.SUPER_ADMIN];

/** Maps the Monthly Report's `monthlyCategory` filter to the row category it drills into. */
const MONTHLY_CATEGORY_LABEL: Record<string, "Active Employee" | "Division ER/Head" | "System User"> = {
  ACTIVE_EMPLOYEE: "Active Employee",
  DIVISION_ER_HEAD: "Division ER/Head",
  SYSTEM_USER: "System User",
};

/** Monthly Report: plus-addressed emails (e.g. user+test@domain.com) are treated as duplicate/junk system-user accounts. */
function isPlusAddressedEmail(email: string): boolean {
  return email.includes("+");
}

function formatReportDate(value?: Date | string | null): string {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return typeof value === "string" ? value : "";
  return format(d, "dd-MMM-yyyy");
}

function formatReportDateTime(value?: Date | string | null): string {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return typeof value === "string" ? value : "";
  return format(d, "dd-MMM-yyyy HH:mm");
}

function parseDate(value?: string, endOfDay = false): Date | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return undefined;
  if (endOfDay) {
    d.setHours(23, 59, 59, 999);
  } else {
    d.setHours(0, 0, 0, 0);
  }
  return d;
}

function hasDateRange(filters: AdminReportFilters): boolean {
  return Boolean(parseDate(filters.fromDate) || parseDate(filters.toDate, true));
}

function buildCreatedAtFilter(filters: AdminReportFilters) {
  const from = parseDate(filters.fromDate);
  const to = parseDate(filters.toDate, true);
  if (!from && !to) return undefined;
  return {
    ...(from ? { gte: from } : {}),
    ...(to ? { lte: to } : {}),
  };
}

function buildLastLoginAtFilter(filters: AdminReportFilters) {
  const from = parseDate(filters.fromDate);
  const to = parseDate(filters.toDate, true);
  if (!from && !to) return undefined;
  return {
    ...(from ? { gte: from } : {}),
    ...(to ? { lte: to } : {}),
    not: null,
  };
}

function resolveReportDateRange(
  filters: AdminReportFilters,
): { from: Date; to: Date } | null {
  const from = parseDate(filters.fromDate);
  const to = parseDate(filters.toDate, true);
  if (!from && !to) return null;
  return {
    from: from ?? new Date(0),
    to: to ?? new Date(),
  };
}

/** User metrics only honor account status and date filters — not org/employee filters. */
function pickUserFilters(filters: AdminReportFilters): AdminReportFilters {
  const { fromDate, toDate, status } = filters;
  return { fromDate, toDate, status };
}

function buildUserWhere(
  filters: AdminReportFilters,
  options: {
    applyCreatedAtRange?: boolean;
    applyLoginDateRange?: boolean;
  } = {},
) {
  const userFilters = pickUserFilters(filters);
  const where: Record<string, unknown> = {
    NOT: { tags: { has: "TEST" } },
  };

  if (userFilters.status === "ACTIVE") {
    where.isDeleted = false;
    where.isActive = true;
  } else if (userFilters.status === "INACTIVE") {
    where.OR = [{ isDeleted: true }, { isActive: false }];
  } else {
    where.isDeleted = false;
  }

  if (options.applyCreatedAtRange) {
    const createdAt = buildCreatedAtFilter(userFilters);
    if (createdAt) where.createdAt = createdAt;
  }

  if (options.applyLoginDateRange) {
    const lastLoginAt = buildLastLoginAtFilter(userFilters);
    if (lastLoginAt) where.lastLoginAt = lastLoginAt;
  }

  return where;
}

function isInternalReportField(key: string): boolean {
  if (key === "id") return true;
  // employeeId is a user-facing business field (the employee's ID code), not
  // a raw Prisma foreign key — keep it even though it ends in "Id".
  if (key === "employeeId") return false;
  return key.endsWith("Id");
}

function sanitizeReportRow(
  row: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).filter(([key]) => !isInternalReportField(key)),
  );
}

/**
 * "Active" for an employee or candidate means they currently have active
 * system access — a linked User account with isActive=true, isDeleted=false —
 * not their HR employmentStatus. Those two can lag out of sync (e.g.
 * employmentStatus flips to RESIGNED at approval time, well before the User
 * account is deactivated at final offboarding), so reports key off system
 * access as the source of truth.
 */
async function getActiveUserEmails(): Promise<Set<string>> {
  const activeUsers = await prisma.user.findMany({
    where: { isActive: true, isDeleted: false },
    select: { email: true },
  });
  return new Set(activeUsers.map((u) => u.email.trim().toLowerCase()));
}

async function getTestUserEmails(): Promise<Set<string>> {
  const testUsers = await prisma.user.findMany({
    where: { tags: { has: "TEST" } },
    select: { email: true },
  });
  return new Set(testUsers.map((u) => u.email.trim().toLowerCase()));
}

async function getTestDivisionCodes(): Promise<string[]> {
  const testDivisions = await prisma.divisions.findMany({
    where: { tags: { has: "TEST" } },
    select: { productCode: true },
  });
  return testDivisions.map((d) => d.productCode);
}

interface PersonIdentity {
  nicOrPassport: string;
  employeeType: "LOCAL" | "EXPAT";
}

/**
 * Looks up NIC/passport and Local/Expat status for a set of emails across
 * both Employee and Candidate records (a person may only exist in one of the
 * two — a User account has neither field directly). Employee takes
 * precedence if somehow present in both.
 */
async function getIdentityByEmail(
  emails: string[],
): Promise<Map<string, PersonIdentity>> {
  if (emails.length === 0) return new Map();

  const [candidates, employees] = await Promise.all([
    prisma.candidate.findMany({
      where: { email: { in: emails, mode: "insensitive" }, isDeleted: false },
      select: { email: true, nicOrPassport: true, isExpat: true },
    }),
    prisma.employee.findMany({
      where: { email: { in: emails, mode: "insensitive" }, isDeleted: false },
      select: { email: true, nicOrPassport: true, isExpat: true },
    }),
  ]);

  // Keyed by normalized email since the lookup is case-insensitive but
  // User.email and Employee/Candidate.email may differ in casing.
  const map = new Map<string, PersonIdentity>();
  for (const c of candidates) {
    map.set(c.email.trim().toLowerCase(), {
      nicOrPassport: c.nicOrPassport,
      employeeType: c.isExpat ? "EXPAT" : "LOCAL",
    });
  }
  for (const e of employees) {
    map.set(e.email.trim().toLowerCase(), {
      nicOrPassport: e.nicOrPassport,
      employeeType: e.isExpat ? "EXPAT" : "LOCAL",
    });
  }
  return map;
}

/**
 * Emails of every non-deleted Employee or Candidate — "currently has a live
 * HR record."
 */
async function getKnownPersonEmails(): Promise<Set<string>> {
  const [employees, candidates] = await Promise.all([
    prisma.employee.findMany({ where: { isDeleted: false }, select: { email: true } }),
    prisma.candidate.findMany({ where: { isDeleted: false }, select: { email: true } }),
  ]);
  const emails = new Set<string>();
  for (const e of employees) emails.add(e.email.trim().toLowerCase());
  for (const c of candidates) emails.add(c.email.trim().toLowerCase());
  return emails;
}

/**
 * Emails whose Employee or Candidate record was soft-deleted, excluding
 * anyone who also has a live record under the same email. These represent
 * "the HR record was removed" — their User login (if any, and if not
 * already deleted itself) belongs under Deleted Users, not Users Without HR
 * Record, since a record did exist for them.
 */
async function getDeletedPersonEmails(
  knownPersonEmails: Set<string>,
): Promise<Set<string>> {
  const [deletedEmployees, deletedCandidates] = await Promise.all([
    prisma.employee.findMany({ where: { isDeleted: true }, select: { email: true } }),
    prisma.candidate.findMany({ where: { isDeleted: true }, select: { email: true } }),
  ]);
  const emails = new Set<string>();
  for (const e of deletedEmployees) {
    const email = e.email.trim().toLowerCase();
    if (!knownPersonEmails.has(email)) emails.add(email);
  }
  for (const c of deletedCandidates) {
    const email = c.email.trim().toLowerCase();
    if (!knownPersonEmails.has(email)) emails.add(email);
  }
  return emails;
}

async function buildDeletedUsersWhere(
  filters: AdminReportFilters,
): Promise<Record<string, unknown>> {
  const knownPersonEmails = await getKnownPersonEmails();
  const deletedPersonEmails = await getDeletedPersonEmails(knownPersonEmails);

  const where: Record<string, unknown> = {
    NOT: { tags: { has: "TEST" } },
    OR: [
      { isDeleted: true },
      { email: { in: [...deletedPersonEmails], mode: "insensitive" } },
    ],
  };
  if (hasDateRange(filters)) {
    const createdAt = buildCreatedAtFilter(filters);
    if (createdAt) where.createdAt = createdAt;
  }
  return where;
}

async function buildEmployeeWhere(
  filters: AdminReportFilters,
  options: { applyCreatedAtRange?: boolean; activeEmails?: Set<string> } = {},
) {
  const where: Record<string, unknown> = { isDeleted: false };

  if (filters.divisionCode) {
    where.divisionCode = filters.divisionCode;
  } else {
    const testDivisionCodes = await getTestDivisionCodes();
    if (testDivisionCodes.length) where.divisionCode = { notIn: testDivisionCodes };
  }
  if (filters.subdivisionCode) where.subdivisionCode = filters.subdivisionCode;
  if (filters.departmentId) where.departmentId = filters.departmentId;

  if (filters.employeeType === "LOCAL") where.isExpat = false;
  if (filters.employeeType === "EXPAT") where.isExpat = true;

  // No status filter means every employee regardless of system-access status
  // ("Total Employees" — matches how Users behave with no status filter).
  // "ACTIVE"/"INACTIVE" narrow to employees with/without active access.
  if (filters.status === "ACTIVE" || filters.status === "INACTIVE") {
    const activeEmails = options.activeEmails ?? (await getActiveUserEmails());
    where.email =
      filters.status === "INACTIVE"
        ? { notIn: [...activeEmails], mode: "insensitive" }
        : { in: [...activeEmails], mode: "insensitive" };
  }

  if (options.applyCreatedAtRange) {
    const createdAt = buildCreatedAtFilter(filters);
    if (createdAt) where.createdAt = createdAt;
  }

  return where;
}

async function buildCandidateWhere(
  filters: AdminReportFilters,
  options: { activeEmails?: Set<string> } = {},
) {
  const where: Record<string, unknown> = {
    isDeleted: false,
    // Exclude candidates already converted to an employee, so Total Candidates
    // and Total Employees never double-count the same person.
    employees: null,
  };

  if (filters.divisionCode) {
    where.divisionCode = filters.divisionCode;
  } else {
    const testDivisionCodes = await getTestDivisionCodes();
    if (testDivisionCodes.length) where.divisionCode = { notIn: testDivisionCodes };
  }
  if (filters.subdivisionCode) where.subdivisionCode = filters.subdivisionCode;
  if (filters.departmentId) where.departmentId = filters.departmentId;

  if (filters.employeeType === "LOCAL") where.isExpat = false;
  if (filters.employeeType === "EXPAT") where.isExpat = true;

  if (filters.status === "ACTIVE" || filters.status === "INACTIVE") {
    const activeEmails = options.activeEmails ?? (await getActiveUserEmails());
    where.email =
      filters.status === "INACTIVE"
        ? { notIn: [...activeEmails], mode: "insensitive" }
        : { in: [...activeEmails], mode: "insensitive" };
  }

  return where;
}

function buildDayMap(from: Date, to: Date) {
  const dayMap = new Map<string, { date: string; count: number }>();
  const cursor = new Date(from);
  cursor.setHours(0, 0, 0, 0);
  const end = new Date(to);
  end.setHours(23, 59, 59, 999);

  while (cursor <= end) {
    const key = cursor.toISOString().slice(0, 10);
    dayMap.set(key, { date: key, count: 0 });
    cursor.setDate(cursor.getDate() + 1);
  }

  return dayMap;
}

export class AdminAnalyticsService {
  async getSummary(filters: AdminReportFilters): Promise<AdminReportSummary> {
    const dateScoped = hasDateRange(filters);
    const userBaseWhere = buildUserWhere(filters, {
      applyCreatedAtRange: dateScoped,
    });
    // Active/Inactive Users are forced views like Active/Inactive Employees —
    // they ignore whatever the Status dropdown says (merging isActive/isDeleted
    // on top of an already status-scoped where would self-contradict whenever
    // the dropdown itself is set to Active or Inactive), but still honor date.
    const userDateOnlyWhere = buildUserWhere(
      { ...filters, status: undefined },
      { applyCreatedAtRange: dateScoped },
    );
    // Total/active/inactive employee counts scope to createdAt within the
    // date range when one is supplied, same as Users.
    const activeEmails = await getActiveUserEmails();
    const employeeBaseWhere = await buildEmployeeWhere(filters, {
      applyCreatedAtRange: dateScoped,
      activeEmails,
    });
    const employeeDateScopedWhere = await buildEmployeeWhere(filters, {
      applyCreatedAtRange: true,
      activeEmails,
    });
    const employeeActiveWhere = await buildEmployeeWhere(
      { ...filters, status: "ACTIVE" },
      { applyCreatedAtRange: dateScoped, activeEmails },
    );
    const employeeInactiveWhere = await buildEmployeeWhere(
      { ...filters, status: "INACTIVE" },
      { applyCreatedAtRange: dateScoped, activeEmails },
    );
    const candidateBaseWhere = await buildCandidateWhere(filters, { activeEmails });

    const uniqueUserWhere = buildUserWhere(filters, {
      applyLoginDateRange: true,
    });

    // Deleted Users is a forced view (like Active/Inactive) — ignores the
    // status filter, only honors date range. Includes accounts whose
    // matching Employee/Candidate record was soft-deleted, even if the
    // User row itself wasn't.
    const deletedUsersWhere = await buildDeletedUsersWhere(filters);

    // Test Users — the inverse of every other user stat above (all of which
    // exclude tags:TEST via buildUserWhere/buildDeletedUsersWhere): same date
    // scoping, but only accounts tagged TEST.
    const testUsersWhere: Record<string, unknown> = { tags: { has: "TEST" } };
    if (dateScoped) {
      const createdAt = buildCreatedAtFilter(filters);
      if (createdAt) testUsersWhere.createdAt = createdAt;
    }

    // Users Without HR Record: same scope as Total Users, further narrowed to
    // accounts with no Employee or Candidate record at all — not even a
    // deleted one (that case belongs to Deleted Users instead).
    const knownPersonEmails = await getKnownPersonEmails();
    const deletedPersonEmails = await getDeletedPersonEmails(knownPersonEmails);
    const unlinkedUsersWhere: Record<string, unknown> = {
      ...userBaseWhere,
      email: { notIn: [...knownPersonEmails, ...deletedPersonEmails], mode: "insensitive" as const },
    };

    const [
      totalUsers,
      activeUsers,
      inactiveUsers,
      newUsers,
      uniqueUsers,
      deletedUsers,
      unlinkedUsers,
      testUsers,
      totalEmployees,
      newEmployees,
      activeEmployees,
      inactiveEmployees,
      totalCandidates,
    ] = await Promise.all([
      prisma.user.count({ where: userBaseWhere }),
      prisma.user.count({
        where: { ...userDateOnlyWhere, isActive: true, isDeleted: false },
      }),
      prisma.user.count({
        where: {
          ...userDateOnlyWhere,
          OR: [{ isActive: false }, { isDeleted: true }],
        },
      }),
      dateScoped
        ? prisma.user.count({ where: userBaseWhere })
        : Promise.resolve(0),
      dateScoped
        ? prisma.user.count({ where: uniqueUserWhere })
        : Promise.resolve(0),
      prisma.user.count({ where: deletedUsersWhere }),
      prisma.user.count({ where: unlinkedUsersWhere }),
      prisma.user.count({ where: testUsersWhere }),
      prisma.employee.count({ where: employeeBaseWhere }),
      dateScoped
        ? prisma.employee.count({ where: employeeDateScopedWhere })
        : Promise.resolve(0),
      prisma.employee.count({ where: employeeActiveWhere }),
      prisma.employee.count({ where: employeeInactiveWhere }),
      prisma.candidate.count({ where: candidateBaseWhere }),
    ]);

    return {
      users: {
        total: totalUsers,
        active: activeUsers,
        inactive: inactiveUsers,
        new: newUsers,
        unique: uniqueUsers,
        deleted: deletedUsers,
        unlinked: unlinkedUsers,
        test: testUsers,
      },
      employees: {
        total: totalEmployees,
        new: newEmployees,
        active: activeEmployees,
        inactive: inactiveEmployees,
      },
      candidates: {
        total: totalCandidates,
      },
      filters,
      generatedAt: new Date().toISOString(),
    };
  }

  async getReportData(
    reportKey: AdminReportKey,
    filters: AdminReportFilters,
    page = 1,
    limit = 50,
  ): Promise<PaginatedReportResult<Record<string, unknown>>> {
    switch (reportKey) {
      case AdminReportKey.TOTAL_USERS:
      case AdminReportKey.ACTIVE_USERS:
      case AdminReportKey.INACTIVE_USERS:
      case AdminReportKey.DELETED_USERS:
      case AdminReportKey.UNLINKED_USERS:
        return this.getUserReport(reportKey, filters, page, limit);
      case AdminReportKey.NEW_USERS:
        return this.getNewUsersDateWiseReport(filters, page, limit);
      case AdminReportKey.UNIQUE_USERS:
        return this.getUniqueUsersDateWiseReport(filters, page, limit);
      case AdminReportKey.TOTAL_EMPLOYEES:
        return this.getEmployeeReport(filters, page, limit);
      case AdminReportKey.NEW_EMPLOYEES:
        return this.getNewEmployeesDateWiseReport(filters, page, limit);
      case AdminReportKey.TOTAL_CANDIDATES:
        return this.getCandidateReport(filters, page, limit);
      case AdminReportKey.DATE_WISE:
        return this.getDateWiseReport(filters, page, limit);
      case AdminReportKey.DEPARTMENT_WISE:
        return this.getDepartmentWiseReport(filters, page, limit);
      case AdminReportKey.DIVISION_WISE:
        return this.getDivisionWiseReport(filters, page, limit);
      case AdminReportKey.SUBDIVISION_WISE:
        return this.getSubdivisionWiseReport(filters, page, limit);
      case AdminReportKey.LOGIN_ACTIVITY:
        return this.getLoginActivityReport(filters, page, limit);
      case AdminReportKey.MONTHLY_REPORT:
        return this.getMonthlyReport(filters, page, limit);
      default:
        return emptyPage(page, limit);
    }
  }

  private async getUserReport(
    reportKey: AdminReportKey,
    filters: AdminReportFilters,
    page: number,
    limit: number,
  ) {
    let where: Record<string, unknown>;

    if (reportKey === AdminReportKey.DELETED_USERS) {
      // Forced view like Active/Inactive — ignores the status filter, only
      // honors date range (mirrors getSummary's deletedUsersWhere).
      where = await buildDeletedUsersWhere(filters);
    } else if (
      reportKey === AdminReportKey.ACTIVE_USERS ||
      reportKey === AdminReportKey.INACTIVE_USERS
    ) {
      // Forced views like Deleted Users — ignore the Status dropdown (merging
      // isActive/isDeleted on top of an already status-scoped where would
      // self-contradict whenever the dropdown itself is Active/Inactive),
      // but still honor date range.
      where = buildUserWhere(
        { ...filters, status: undefined },
        { applyCreatedAtRange: hasDateRange(filters) },
      );
      where =
        reportKey === AdminReportKey.ACTIVE_USERS
          ? { ...where, isActive: true, isDeleted: false }
          : { ...where, OR: [{ isActive: false }, { isDeleted: true }] };
    } else {
      where = buildUserWhere(filters, {
        applyCreatedAtRange: hasDateRange(filters),
      });

      if (reportKey === AdminReportKey.UNLINKED_USERS) {
        const knownPersonEmails = await getKnownPersonEmails();
        const deletedPersonEmails = await getDeletedPersonEmails(knownPersonEmails);
        where = {
          ...where,
          email: { notIn: [...knownPersonEmails, ...deletedPersonEmails], mode: "insensitive" },
        };
      }
    }

    const skip = (page - 1) * limit;
    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          name: true,
          email: true,
          role: true,
          isActive: true,
          isDeleted: true,
          lastLoginAt: true,
          createdAt: true,
        },
      }),
      prisma.user.count({ where }),
    ]);

    const identityByEmail = await getIdentityByEmail(rows.map((r) => r.email));

    return paginate(
      rows.map((r) => {
        const identity = identityByEmail.get(r.email.trim().toLowerCase());
        return {
          name: r.name,
          email: r.email,
          role: r.role,
          status: r.isDeleted ? "Deleted" : r.isActive ? "Active" : "Inactive",
          nicOrPassport: identity?.nicOrPassport ?? null,
          employeeType: identity?.employeeType ?? null,
          lastLoginAt: r.lastLoginAt ? formatReportDateTime(r.lastLoginAt) : null,
          createdAt: formatReportDateTime(r.createdAt),
        };
      }),
      total,
      page,
      limit,
    );
  }

  private async getEmployeeReport(
    filters: AdminReportFilters,
    page: number,
    limit: number,
  ) {
    // Matches the "Total Employees" stat card: active system access by default,
    // narrowed further by division/department/type/status, and by date range
    // when supplied.
    const where = await buildEmployeeWhere(filters, {
      applyCreatedAtRange: hasDateRange(filters),
    });

    const skip = (page - 1) * limit;
    const [rows, total] = await Promise.all([
      prisma.employee.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          employeeNo: true,
          fullName: true,
          email: true,
          nicOrPassport: true,
          divisionCode: true,
          subdivisionCode: true,
          employmentStatus: true,
          employmentType: true,
          isExpat: true,
          createdAt: true,
          department: { select: { name: true } },
        },
      }),
      prisma.employee.count({ where }),
    ]);

    return paginate(
      rows.map((r) => ({
        employeeNo: r.employeeNo,
        fullName: r.fullName,
        email: r.email,
        nicOrPassport: r.nicOrPassport,
        divisionCode: r.divisionCode,
        subdivisionCode: r.subdivisionCode,
        department: r.department?.name ?? null,
        employmentStatus: r.employmentStatus,
        employmentType: r.employmentType,
        employeeType: r.isExpat ? "EXPAT" : "LOCAL",
        createdAt: formatReportDateTime(r.createdAt),
      })),
      total,
      page,
      limit,
    );
  }

  private async getCandidateReport(
    filters: AdminReportFilters,
    page: number,
    limit: number,
  ) {
    // Matches the "Total Candidates" stat card: active system access by
    // default, excludes anyone already converted to an employee.
    const where = await buildCandidateWhere(filters);

    const skip = (page - 1) * limit;
    const [rows, total] = await Promise.all([
      prisma.candidate.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          employeeNo: true,
          fullName: true,
          email: true,
          nicOrPassport: true,
          divisionCode: true,
          subdivisionCode: true,
          employmentType: true,
          isExpat: true,
          createdAt: true,
          department: { select: { name: true } },
        },
      }),
      prisma.candidate.count({ where }),
    ]);

    return paginate(
      rows.map((r) => ({
        employeeNo: r.employeeNo,
        fullName: r.fullName,
        email: r.email,
        nicOrPassport: r.nicOrPassport,
        divisionCode: r.divisionCode,
        subdivisionCode: r.subdivisionCode,
        department: r.department?.name ?? null,
        employmentType: r.employmentType,
        employeeType: r.isExpat ? "EXPAT" : "LOCAL",
        createdAt: formatReportDateTime(r.createdAt),
      })),
      total,
      page,
      limit,
    );
  }

  private async getNewUsersDateWiseReport(
    filters: AdminReportFilters,
    page: number,
    limit: number,
  ) {
    const range = resolveReportDateRange(filters);
    if (!range) return emptyPage(page, limit);

    const { from, to } = range;
    const userWhere = buildUserWhere(filters);

    const users = await prisma.user.findMany({
      where: {
        ...userWhere,
        createdAt: { gte: from, lte: to },
      },
      select: { createdAt: true },
    });

    const dayMap = buildDayMap(from, to);
    for (const user of users) {
      const key = user.createdAt.toISOString().slice(0, 10);
      const entry = dayMap.get(key);
      if (entry) entry.count += 1;
    }

    const allRows = Array.from(dayMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(({ date, count }) => ({
        date: formatReportDate(date),
        newUsers: count,
      }));
    const skip = (page - 1) * limit;
    return paginate(allRows.slice(skip, skip + limit), allRows.length, page, limit);
  }

  private async getNewEmployeesDateWiseReport(
    filters: AdminReportFilters,
    page: number,
    limit: number,
  ) {
    const range = resolveReportDateRange(filters);
    if (!range) return emptyPage(page, limit);

    const { from, to } = range;
    const employeeWhere = await buildEmployeeWhere(filters);

    const employees = await prisma.employee.findMany({
      where: {
        ...employeeWhere,
        createdAt: { gte: from, lte: to },
      },
      select: { createdAt: true },
    });

    const dayMap = buildDayMap(from, to);
    for (const employee of employees) {
      const key = employee.createdAt.toISOString().slice(0, 10);
      const entry = dayMap.get(key);
      if (entry) entry.count += 1;
    }

    const allRows = Array.from(dayMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(({ date, count }) => ({
        date: formatReportDate(date),
        newEmployees: count,
      }));
    const skip = (page - 1) * limit;
    return paginate(allRows.slice(skip, skip + limit), allRows.length, page, limit);
  }

  private async getUniqueUsersDateWiseReport(
    filters: AdminReportFilters,
    page: number,
    limit: number,
  ) {
    const range = resolveReportDateRange(filters);
    if (!range) return emptyPage(page, limit);

    const { from, to } = range;
    const userWhere = buildUserWhere(filters);

    const users = await prisma.user.findMany({
      where: {
        ...userWhere,
        lastLoginAt: { gte: from, lte: to, not: null },
      },
      select: { lastLoginAt: true },
    });

    const dayMap = buildDayMap(from, to);
    for (const user of users) {
      if (!user.lastLoginAt) continue;
      const key = user.lastLoginAt.toISOString().slice(0, 10);
      const entry = dayMap.get(key);
      if (entry) entry.count += 1;
    }

    const allRows = Array.from(dayMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(({ date, count }) => ({
        date: formatReportDate(date),
        uniqueUsers: count,
      }));
    const skip = (page - 1) * limit;
    return paginate(allRows.slice(skip, skip + limit), allRows.length, page, limit);
  }

  private async getDateWiseReport(
    filters: AdminReportFilters,
    page: number,
    limit: number,
  ) {
    const range = resolveReportDateRange(filters);
    if (!range) return emptyPage(page, limit);

    const { from, to } = range;
    const userWhere = buildUserWhere(filters);
    const employeeWhere = await buildEmployeeWhere(filters);

    const [users, employees] = await Promise.all([
      prisma.user.findMany({
        where: {
          ...userWhere,
          createdAt: { gte: from, lte: to },
        },
        select: { createdAt: true },
      }),
      prisma.employee.findMany({
        where: {
          ...employeeWhere,
          createdAt: { gte: from, lte: to },
        },
        select: { createdAt: true },
      }),
    ]);

    const dayMap = new Map<
      string,
      { date: string; newUsers: number; newEmployees: number }
    >();

    const cursor = new Date(from);
    cursor.setHours(0, 0, 0, 0);
    const end = new Date(to);
    end.setHours(23, 59, 59, 999);

    while (cursor <= end) {
      const key = cursor.toISOString().slice(0, 10);
      dayMap.set(key, { date: key, newUsers: 0, newEmployees: 0 });
      cursor.setDate(cursor.getDate() + 1);
    }

    for (const u of users) {
      const key = u.createdAt.toISOString().slice(0, 10);
      const entry = dayMap.get(key);
      if (entry) entry.newUsers += 1;
    }

    for (const e of employees) {
      const key = e.createdAt.toISOString().slice(0, 10);
      const entry = dayMap.get(key);
      if (entry) entry.newEmployees += 1;
    }

    const allRows = Array.from(dayMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((row) => ({
        date: formatReportDate(row.date),
        newUsers: row.newUsers,
        newEmployees: row.newEmployees,
      }));
    const skip = (page - 1) * limit;
    const data = allRows.slice(skip, skip + limit);

    return paginate(data, allRows.length, page, limit);
  }

  private async getDepartmentWiseReport(
    filters: AdminReportFilters,
    page: number,
    limit: number,
  ) {
    const where = await buildEmployeeWhere(filters, {
      applyCreatedAtRange: hasDateRange(filters),
    });
    const grouped = await prisma.employee.groupBy({
      by: ["departmentId"],
      where,
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
    });

    const departmentIds = grouped.map((g) => g.departmentId);
    const departments = await prisma.department.findMany({
      where: { id: { in: departmentIds } },
      select: { id: true, name: true },
    });
    const deptMap = new Map(departments.map((d) => [d.id, d.name]));

    const allRows = grouped.map((g) => ({
      departmentName: deptMap.get(g.departmentId) ?? "Unknown",
      employeeCount: g._count.id,
    }));

    const skip = (page - 1) * limit;
    return paginate(allRows.slice(skip, skip + limit), allRows.length, page, limit);
  }

  private async getDivisionWiseReport(
    filters: AdminReportFilters,
    page: number,
    limit: number,
  ) {
    const where = await buildEmployeeWhere(filters, {
      applyCreatedAtRange: hasDateRange(filters),
    });
    const grouped = await prisma.employee.groupBy({
      by: ["divisionCode"],
      where,
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
    });

    const divisionCodes = grouped.map((g) => g.divisionCode);
    const divisions = await prisma.divisions.findMany({
      where: { productCode: { in: divisionCodes } },
      select: { productCode: true, companyName: true },
    });
    const divisionNameMap = new Map(
      divisions.map((d) => [d.productCode, d.companyName]),
    );

    const allRows = grouped.map((g) => ({
      divisionCode: g.divisionCode,
      divisionName: divisionNameMap.get(g.divisionCode) ?? "Unknown",
      employeeCount: g._count.id,
    }));

    const skip = (page - 1) * limit;
    return paginate(allRows.slice(skip, skip + limit), allRows.length, page, limit);
  }

  private async getSubdivisionWiseReport(
    filters: AdminReportFilters,
    page: number,
    limit: number,
  ) {
    const where = await buildEmployeeWhere(filters, {
      applyCreatedAtRange: hasDateRange(filters),
    });
    const grouped = await prisma.employee.groupBy({
      by: ["divisionCode", "subdivisionCode"],
      where,
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
    });

    const divisionCodes = [...new Set(grouped.map((g) => g.divisionCode))];
    const subdivisionCodes = [
      ...new Set(
        grouped
          .map((g) => g.subdivisionCode)
          .filter((code): code is string => Boolean(code)),
      ),
    ];

    const [divisions, subdivisions] = await Promise.all([
      prisma.divisions.findMany({
        where: { productCode: { in: divisionCodes } },
        select: { productCode: true, companyName: true },
      }),
      prisma.subDivisions.findMany({
        where: { lobCode: { in: subdivisionCodes } },
        select: { lobCode: true, lobName: true },
      }),
    ]);

    const divisionNameMap = new Map(
      divisions.map((d) => [d.productCode, d.companyName]),
    );
    const subdivisionNameMap = new Map(
      subdivisions.map((s) => [s.lobCode, s.lobName]),
    );

    const allRows = grouped.map((g) => ({
      divisionCode: g.divisionCode,
      divisionName: divisionNameMap.get(g.divisionCode) ?? "Unknown",
      subdivisionCode: g.subdivisionCode ?? "N/A",
      subdivisionName: g.subdivisionCode
        ? (subdivisionNameMap.get(g.subdivisionCode) ?? "Unknown")
        : "N/A",
      employeeCount: g._count.id,
    }));

    const skip = (page - 1) * limit;
    return paginate(allRows.slice(skip, skip + limit), allRows.length, page, limit);
  }

  private async getLoginActivityReport(
    filters: AdminReportFilters,
    page: number,
    limit: number,
  ) {
    const where = buildUserWhere(filters, {
      applyLoginDateRange: hasDateRange(filters),
    });

    const skip = (page - 1) * limit;
    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { lastLoginAt: { sort: "desc", nulls: "last" } },
        select: {
          name: true,
          email: true,
          role: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
        },
      }),
      prisma.user.count({ where }),
    ]);

    return paginate(
      rows.map((r) => ({
        name: r.name,
        email: r.email,
        role: r.role,
        status: r.isActive ? "Active" : "Inactive",
        lastLoginAt: r.lastLoginAt ? formatReportDateTime(r.lastLoginAt) : "Never",
        accountCreatedAt: formatReportDateTime(r.createdAt),
      })),
      total,
      page,
      limit,
    );
  }

  private async getMonthlyReport(
    filters: AdminReportFilters,
    page: number,
    limit: number,
  ) {
    const rows = await this.buildMonthlyReportRows(filters);
    const categoryLabel = MONTHLY_CATEGORY_LABEL[filters.monthlyCategory ?? ""];
    // Stat-card drill-down: narrow the combined list to one bucket (Active
    // Employees / Division ER-Head / System Users) when a card is selected.
    const allRows = categoryLabel
      ? rows.filter((row) => row.category === categoryLabel)
      : rows;
    const skip = (page - 1) * limit;
    return paginate(allRows.slice(skip, skip + limit), allRows.length, page, limit);
  }

  /**
   * Category counts for the Monthly Report — same dedupe rules as
   * {@link buildMonthlyReportRows}, just tallied instead of paginated.
   */
  async getMonthlySummary(filters: AdminReportFilters) {
    const allRows = await this.buildMonthlyReportRows(filters);
    const counts = { activeEmployees: 0, divisionErHead: 0, systemUsers: 0 };
    for (const row of allRows) {
      if (row.category === "Active Employee") counts.activeEmployees += 1;
      else if (row.category === "Division ER/Head") counts.divisionErHead += 1;
      else counts.systemUsers += 1;
    }
    return {
      ...counts,
      total: allRows.length,
      filters,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Monthly Report — combines three account buckets into one deduplicated list:
   *   1. Active Employees (from the Employee table)
   *   2. Active Division ER/Head coverage (SubDivisions table — one row per
   *      subdivision that has an ER and/or Head assigned)
   *   3. System User accounts (all other User table roles)
   *
   * Business rules applied on top of the usual filters:
   *   - No Candidates are considered at all — this excludes both the Candidate
   *     table and any User account still carrying role=CANDIDATE (a candidate's
   *     portal login), plus role=EMPLOYEE logins (already represented by their
   *     Employee record in bucket 1).
   *   - No admin accounts (SUPER_ADMIN) in any bucket.
   *   - System user accounts drop plus-addressed emails (user+alias@domain.com)
   *     before deduping, since those are typically throwaway/duplicate test logins.
   *   - Active Employees are deduped by NIC/Passport, keeping the earliest record.
   *   - Division ER/Head is counted per SUBDIVISION, not per account: a
   *     subdivision with both an ER and a Head assigned counts once, not
   *     twice — see bucket 2. Subdivisions under the same division are each
   *     their own row/count, not merged.
   *   - The final combined list is deduped by email across all three buckets,
   *     keeping the first occurrence (Employees, then Division ER/Head, then
   *     System Users) so nobody is counted twice.
   */
  private async buildMonthlyReportRows(filters: AdminReportFilters) {
    const dateScoped = hasDateRange(filters);
    const createdAtFilter = dateScoped ? buildCreatedAtFilter(filters) : undefined;

    type MonthlyRow = {
      category: "Active Employee" | "Division ER/Head" | "System User";
      name: string;
      employeeId: string | null;
      employeeNo: string | null;
      email: string | null;
      role: string;
      nicOrPassport: string | null;
      divisionCode: string | null;
      divisionName: string | null;
      subdivisionCode: string | null;
      subdivisionName: string | null;
      erName: string | null;
      erEmail: string | null;
      headName: string | null;
      headEmail: string | null;
      status: "Active";
      createdAt: Date;
      /** Set only when 2+ of this User Group's accounts appear in this report — merged into one row. */
      groupName: string | null;
      groupedAccounts: string | null;
      /** Internal only — the identity email(s) this row represents, for cross-bucket dedupe. Stripped before returning. */
      dedupeKeys: string[];
    };

    // Accounts tagged TEST are excluded from every bucket below.
    const testUserEmails = await getTestUserEmails();

    // User Groups — accounts belonging to the same real person get merged
    // into a single row further down (when 2+ members appear in this
    // report), and every grouped row is annotated with the group's full
    // member roster, even members this report doesn't otherwise show
    // (e.g. a role excluded from the System User bucket).
    const userGroups = await prisma.userGroup.findMany({
      select: {
        id: true,
        name: true,
        users: { select: { name: true, email: true, role: true } },
      },
    });
    const emailToGroup = new Map<string, { id: string; name: string }>();
    const groupRoster = new Map<string, { name: string | null; email: string; role: string }[]>();
    for (const g of userGroups) {
      groupRoster.set(g.id, g.users);
      for (const u of g.users) {
        emailToGroup.set(u.email.trim().toLowerCase(), { id: g.id, name: g.name });
      }
    }

    // ---- 1. Active Employees ----
    const employeeWhere = await buildEmployeeWhere(
      { ...filters, status: "ACTIVE" },
      { applyCreatedAtRange: dateScoped },
    );
    const employees = await prisma.employee.findMany({
      where: employeeWhere,
      orderBy: { createdAt: "asc" },
      select: {
        employeeId: true,
        employeeNo: true,
        fullName: true,
        email: true,
        nicOrPassport: true,
        divisionCode: true,
        subdivisionCode: true,
        isExpat: true,
        createdAt: true,
      },
    });

    // Employee only stores division/subdivision as codes — resolve the
    // display names for the ones actually referenced.
    const employeeDivisionCodes = [...new Set(employees.map((e) => e.divisionCode).filter(Boolean))];
    const employeeSubdivisionCodes = [
      ...new Set(employees.map((e) => e.subdivisionCode).filter((c): c is string => Boolean(c))),
    ];
    const [employeeDivisions, employeeSubdivisions] = await Promise.all([
      prisma.divisions.findMany({
        where: { productCode: { in: employeeDivisionCodes } },
        select: { productCode: true, companyName: true },
      }),
      prisma.subDivisions.findMany({
        where: { lobCode: { in: employeeSubdivisionCodes } },
        select: { lobCode: true, lobName: true },
      }),
    ]);
    const employeeDivisionNameMap = new Map(employeeDivisions.map((d) => [d.productCode, d.companyName]));
    const employeeSubdivisionNameMap = new Map(employeeSubdivisions.map((s) => [s.lobCode, s.lobName]));

    const seenNicOrPassport = new Set<string>();
    const employeeRows: MonthlyRow[] = [];
    for (const e of employees) {
      if (testUserEmails.has(e.email.trim().toLowerCase())) continue; // test account — excluded
      const nic = e.nicOrPassport?.trim();
      if (nic) {
        if (seenNicOrPassport.has(nic)) continue; // duplicate NIC/Passport — keep the earliest record only
        seenNicOrPassport.add(nic);
      }
      employeeRows.push({
        category: "Active Employee",
        name: e.fullName,
        employeeId: e.employeeId ?? null,
        employeeNo: e.employeeNo ?? null,
        email: e.email,
        role: e.isExpat ? "EXPAT" : "LOCAL",
        nicOrPassport: e.nicOrPassport ?? null,
        divisionCode: e.divisionCode ?? null,
        divisionName: e.divisionCode ? (employeeDivisionNameMap.get(e.divisionCode) ?? null) : null,
        subdivisionCode: e.subdivisionCode ?? null,
        subdivisionName: e.subdivisionCode
          ? (employeeSubdivisionNameMap.get(e.subdivisionCode) ?? null)
          : null,
        erName: null,
        erEmail: null,
        headName: null,
        headEmail: null,
        status: "Active",
        createdAt: e.createdAt,
        groupName: null,
        groupedAccounts: null,
        dedupeKeys: [e.email],
      });
    }

    // ---- 2. Active Division ER/Head Accounts — counted per SUBDIVISION ----
    // ER/Head are assigned per subdivision (each subdivision has at most one
    // ER and one Head — divisionErId/divisionHeadId are unique in the schema),
    // so a subdivision with both an ER and a Head assigned counts as ONE row,
    // not two. Subdivisions of the same division are NOT merged together —
    // each subdivision is its own unit of coverage.
    const subDivisionWhere: Record<string, unknown> = {
      OR: [{ divisionErId: { not: null } }, { divisionHeadId: { not: null } }],
    };
    if (filters.divisionCode) {
      subDivisionWhere.division = { productCode: filters.divisionCode };
    }
    if (filters.subdivisionCode) {
      subDivisionWhere.lobCode = filters.subdivisionCode;
    }

    const subDivisions = await prisma.subDivisions.findMany({
      where: subDivisionWhere,
      orderBy: { lobName: "asc" },
      select: {
        lobCode: true,
        lobName: true,
        division: { select: { productCode: true, companyName: true } },
        divisionEr: {
          select: { name: true, email: true, isActive: true, isDeleted: true, createdAt: true },
        },
        divisionHead: {
          select: { name: true, email: true, isActive: true, isDeleted: true, createdAt: true },
        },
      },
    });

    function isEligibleDivisionAccount(
      account: { name: string | null; email: string; isActive: boolean; isDeleted: boolean; createdAt: Date } | null,
    ): boolean {
      if (!account || !account.isActive || account.isDeleted) return false;
      if (testUserEmails.has(account.email.trim().toLowerCase())) return false; // test account — excluded
      if (createdAtFilter) {
        if (createdAtFilter.gte && account.createdAt < createdAtFilter.gte) return false;
        if (createdAtFilter.lte && account.createdAt > createdAtFilter.lte) return false;
      }
      return true;
    }

    const divisionRows: MonthlyRow[] = [];
    for (const sd of subDivisions) {
      const er = isEligibleDivisionAccount(sd.divisionEr) ? sd.divisionEr : null;
      const head = isEligibleDivisionAccount(sd.divisionHead) ? sd.divisionHead : null;
      if (!er && !head) continue; // no eligible ER/Head — this subdivision doesn't count

      const earliestCreatedAt = [er, head]
        .filter((a): a is NonNullable<typeof a> => Boolean(a))
        .reduce((min, a) => (a.createdAt < min ? a.createdAt : min), (er ?? head)!.createdAt);

      divisionRows.push({
        category: "Division ER/Head",
        name: sd.lobName,
        employeeId: null,
        employeeNo: null,
        email: null,
        role: er && head ? "ER & Head" : er ? "ER Only" : "Head Only",
        nicOrPassport: null,
        divisionCode: sd.division.productCode,
        divisionName: sd.division.companyName,
        subdivisionCode: sd.lobCode,
        subdivisionName: sd.lobName,
        erName: er ? (er.name || er.email) : null,
        erEmail: er?.email ?? null,
        headName: head ? (head.name || head.email) : null,
        headEmail: head?.email ?? null,
        status: "Active",
        createdAt: earliestCreatedAt,
        groupName: null,
        groupedAccounts: null,
        dedupeKeys: [er?.email, head?.email].filter((e): e is string => Boolean(e)),
      });
    }

    // ---- 3. System User Accounts ----
    // Excludes Division ER/Head (bucket 2), admins, and — no candidates —
    // both CANDIDATE (candidate portal login) and EMPLOYEE (employee login,
    // already represented by bucket 1) roles.
    const systemUserWhere: Record<string, unknown> = {
      isActive: true,
      isDeleted: false,
      role: { notIn: [...DIVISION_ER_HEAD_ROLES, ...ADMIN_ROLES, Role.CANDIDATE, Role.EMPLOYEE] },
      NOT: { tags: { has: "TEST" } },
      ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
    };
    const systemUsers = await prisma.user.findMany({
      where: systemUserWhere,
      orderBy: { createdAt: "asc" },
      select: { name: true, email: true, role: true, createdAt: true },
    });

    const seenSystemEmail = new Set<string>();
    const systemRows: MonthlyRow[] = [];
    for (const u of systemUsers) {
      const email = u.email.trim().toLowerCase();
      if (isPlusAddressedEmail(email)) continue; // remove system-user emails using +addressing
      if (seenSystemEmail.has(email)) continue; // no duplicate system user emails
      seenSystemEmail.add(email);
      systemRows.push({
        category: "System User",
        name: u.name ?? "",
        employeeId: null,
        employeeNo: null,
        email: u.email,
        role: u.role,
        nicOrPassport: null,
        divisionCode: null,
        divisionName: null,
        subdivisionCode: null,
        subdivisionName: null,
        erName: null,
        erEmail: null,
        headName: null,
        headEmail: null,
        status: "Active",
        createdAt: u.createdAt,
        groupName: null,
        groupedAccounts: null,
        dedupeKeys: [u.email],
      });
    }

    // ---- Combine & dedupe by email across all three buckets ----
    // Employee rows are never dropped here — they're already deduped by
    // NIC/passport above, the reliable identity key. Two different employees
    // can legitimately share an email (data entry quirk, family/shared
    // address), and email-based dedup would wrongly collapse them into one.
    // Their emails are still registered so a later Division ER/Head or System
    // User row representing the SAME person (same email) isn't double-counted.
    // A Division ER/Head or System User row is dropped only once every
    // identity it represents has already been seen elsewhere (relevant to
    // Division ER/Head rows, which can carry two identities — ER and Head).
    const seenGlobalEmail = new Set<string>();
    for (const row of employeeRows) {
      for (const k of row.dedupeKeys.map((e) => e.trim().toLowerCase()).filter(Boolean)) {
        seenGlobalEmail.add(k);
      }
    }
    const deduped = [...employeeRows, ...divisionRows, ...systemRows].filter((row) => {
      if (row.category === "Active Employee") return true;
      const keys = row.dedupeKeys.map((e) => e.trim().toLowerCase()).filter(Boolean);
      if (keys.length === 0) return true;
      if (keys.every((k) => seenGlobalEmail.has(k))) return false;
      for (const k of keys) seenGlobalEmail.add(k);
      return true;
    });

    // ---- Merge/annotate User Group members ----
    // Only rows with a direct login email (Active Employee, System User) can
    // be grouped — a Division ER/Head row represents a subdivision assignment,
    // not a single account. When 2+ of a group's accounts appear in this
    // report, they merge into one row. When only 1 appears (e.g. the other
    // member's role is excluded from this bucket), that row is still
    // annotated with the group's full roster, not just what's visible here.
    const CATEGORY_RANK: Record<MonthlyRow["category"], number> = {
      "Active Employee": 0,
      "Division ER/Head": 1,
      "System User": 2,
    };
    const groupBuckets = new Map<string, { name: string; rows: MonthlyRow[] }>();
    const soloRows: MonthlyRow[] = [];
    for (const row of deduped) {
      const email = row.email?.trim().toLowerCase();
      const group = email ? emailToGroup.get(email) : undefined;
      if (!group) {
        soloRows.push(row);
        continue;
      }
      const bucket = groupBuckets.get(group.id) ?? { name: group.name, rows: [] };
      bucket.rows.push(row);
      groupBuckets.set(group.id, bucket);
    }
    const mergedRows: MonthlyRow[] = [];
    for (const [groupId, { name, rows }] of groupBuckets) {
      const roster = groupRoster.get(groupId) ?? [];
      const groupedAccounts = roster
        .map((m) => `${m.name || "—"} <${m.email}> (${m.role})`)
        .join("\n");
      if (rows.length === 1) {
        soloRows.push({ ...rows[0], groupName: name, groupedAccounts });
        continue;
      }
      const primary = [...rows].sort(
        (a, b) =>
          CATEGORY_RANK[a.category] - CATEGORY_RANK[b.category] ||
          a.createdAt.getTime() - b.createdAt.getTime(),
      )[0];
      mergedRows.push({ ...primary, groupName: name, groupedAccounts });
    }

    return [...soloRows, ...mergedRows]
      .sort(
        (a, b) =>
          a.category.localeCompare(b.category) || a.name.localeCompare(b.name),
      )
      .map(({ dedupeKeys: _dedupeKeys, ...row }) => ({
        ...row,
        createdAt: formatReportDateTime(row.createdAt),
      }));
  }

  async getAllReportDataForExport(
    reportKey: AdminReportKey,
    filters: AdminReportFilters,
  ): Promise<Record<string, unknown>[]> {
    const probe = await this.getReportData(reportKey, filters, 1, 1);
    const total = probe.pagination.total;
    if (total === 0) return [];
    const result = await this.getReportData(reportKey, filters, 1, total);
    return result.data;
  }
}

function paginate<T>(
  data: T[],
  total: number,
  page: number,
  limit: number,
): PaginatedReportResult<Record<string, unknown>> {
  const totalPages = Math.ceil(total / limit) || 1;
  return {
    data: data.map((row) =>
      sanitizeReportRow(row as Record<string, unknown>),
    ),
    pagination: {
      total,
      page,
      limit,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
}

function emptyPage(page: number, limit: number) {
  return paginate([], 0, page, limit);
}

export const adminAnalyticsService = new AdminAnalyticsService();
