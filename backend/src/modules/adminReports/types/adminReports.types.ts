// backend/src/modules/adminReports/types/adminReports.types.ts

export const REPORT_PAGE_SIZE_OPTIONS = [10, 25, 50, 100, 200] as const;
export const DEFAULT_REPORT_PAGE_SIZE = 50;

export type ReportPageSize = (typeof REPORT_PAGE_SIZE_OPTIONS)[number];

export enum AdminReportKey {
  TOTAL_USERS = "TOTAL_USERS",
  ACTIVE_USERS = "ACTIVE_USERS",
  INACTIVE_USERS = "INACTIVE_USERS",
  NEW_USERS = "NEW_USERS",
  UNIQUE_USERS = "UNIQUE_USERS",
  DELETED_USERS = "DELETED_USERS",
  UNLINKED_USERS = "UNLINKED_USERS",
  TOTAL_EMPLOYEES = "TOTAL_EMPLOYEES",
  NEW_EMPLOYEES = "NEW_EMPLOYEES",
  TOTAL_CANDIDATES = "TOTAL_CANDIDATES",
  DATE_WISE = "DATE_WISE",
  DEPARTMENT_WISE = "DEPARTMENT_WISE",
  DIVISION_WISE = "DIVISION_WISE",
  SUBDIVISION_WISE = "SUBDIVISION_WISE",
  LOGIN_ACTIVITY = "LOGIN_ACTIVITY",
  MONTHLY_REPORT = "MONTHLY_REPORT",
}

export const ADMIN_REPORT_DEFINITIONS: Array<{
  key: AdminReportKey;
  label: string;
  description: string;
  category: "users" | "employees" | "candidates" | "activity" | "breakdown" | "monthly";
}> = [
    {
      key: AdminReportKey.TOTAL_USERS,
      label: "Total Users",
      description: "Users matching applied filters (date range limits by created date)",
      category: "users",
    },
    {
      key: AdminReportKey.ACTIVE_USERS,
      label: "Active Users",
      description: "Users with active status",
      category: "users",
    },
    {
      key: AdminReportKey.INACTIVE_USERS,
      label: "Inactive Users",
      description: "Users marked inactive or deleted",
      category: "users",
    },
    {
      key: AdminReportKey.NEW_USERS,
      label: "New Users",
      description: "Daily count of users created within the date range",
      category: "users",
    },
    {
      key: AdminReportKey.UNIQUE_USERS,
      label: "Unique Users (Logged In)",
      description: "Daily count of users who logged in during the date range",
      category: "users",
    },
    {
      key: AdminReportKey.DELETED_USERS,
      label: "Deleted Users",
      description: "User accounts that have been soft-deleted",
      category: "users",
    },
    {
      key: AdminReportKey.UNLINKED_USERS,
      label: "Users Without HR Record",
      description: "User accounts with no matching Employee or Candidate record (e.g. admin/ops/finance/visa staff)",
      category: "users",
    },
    {
      key: AdminReportKey.TOTAL_EMPLOYEES,
      label: "Total Employees",
      description: "Employees matching applied filters (date range limits by created date)",
      category: "employees",
    },
    {
      key: AdminReportKey.NEW_EMPLOYEES,
      label: "New Employees",
      description: "Daily count of employees created within the date range",
      category: "employees",
    },
    {
      key: AdminReportKey.TOTAL_CANDIDATES,
      label: "Total Candidates",
      description: "Candidates with active system access, not yet converted to an employee",
      category: "candidates",
    },
    {
      key: AdminReportKey.DATE_WISE,
      label: "Date-wise Report",
      description: "Daily counts for users and employees",
      category: "breakdown",
    },
    {
      key: AdminReportKey.DEPARTMENT_WISE,
      label: "Department-wise Report",
      description: "Employee counts grouped by department",
      category: "breakdown",
    },
    {
      key: AdminReportKey.DIVISION_WISE,
      label: "Division-wise Report",
      description: "Employee counts grouped by division",
      category: "breakdown",
    },
    {
      key: AdminReportKey.SUBDIVISION_WISE,
      label: "Subdivision-wise Report",
      description: "Employee counts grouped by subdivision",
      category: "breakdown",
    },
    {
      key: AdminReportKey.LOGIN_ACTIVITY,
      label: "Login Activity",
      description: "User login history and last login details",
      category: "activity",
    },
    {
      key: AdminReportKey.MONTHLY_REPORT,
      label: "Monthly Report",
      description:
        "Active Employees, Active Division ER/Head accounts, and System User accounts — no candidates, no admin or test/dummy accounts, and no duplicate emails, NIC/passports, or plus-addressed system user emails",
      category: "monthly",
    },
  ];

export interface AdminReportFilters {
  fromDate?: string;
  toDate?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  departmentId?: string;
  employeeType?: "LOCAL" | "EXPAT";
  status?: "ACTIVE" | "INACTIVE";
  /** Monthly Report only — narrows the combined list to one stat card's bucket. */
  monthlyCategory?: "ACTIVE_EMPLOYEE" | "DIVISION_ER_HEAD" | "SYSTEM_USER";
}

export interface AdminReportSummary {
  users: {
    total: number;
    active: number;
    inactive: number;
    new: number;
    unique: number;
    deleted: number;
    unlinked: number;
    test: number;
  };
  employees: {
    total: number;
    new: number;
    active: number;
    inactive: number;
  };
  candidates: {
    total: number;
  };
  filters: AdminReportFilters;
  generatedAt: string;
}

export interface PaginatedReportResult<T> {
  data: T[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}
