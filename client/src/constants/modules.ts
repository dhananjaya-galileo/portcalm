export type Permission = {
  canRead: boolean;
  canWrite: boolean;
};

export type ModuleDefinition = {
  code: string;
  name: string;
  description?: string;
  category:
    | "AUTH"
    | "USER_MANAGEMENT"
    | "EMPLOYEE"
    | "ONBOARDING"
    | "VISA"
    | "PAYROLL"
    | "FINANCE"
    | "ATTENDANCE"
    | "LEAVE"
    | "PERFORMANCE"
    | "COMPLIANCE"
    | "DOCUMENTS"
    | "REPORTS"
    | "SETTINGS"
    | "SYSTEM";
};

export const ALL_MODULES: ModuleDefinition[] = [
  // =========================
  // AUTH & ACCESS
  // =========================
  {
    code: "AUTH",
    name: "Authentication",
    category: "AUTH",
  },
  {
    code: "RBAC_ROLE_MANAGEMENT",
    name: "Role Management",
    category: "USER_MANAGEMENT",
  },
  {
    code: "RBAC_PERMISSION_MANAGEMENT",
    name: "Permission Management",
    category: "USER_MANAGEMENT",
  },

  // =========================
  // USER MANAGEMENT
  // =========================
  {
    code: "USER_ACCOUNTS",
    name: "User Accounts",
    category: "USER_MANAGEMENT",
  },
  {
    code: "ADMIN_ACCOUNTS",
    name: "Admin Accounts",
    category: "USER_MANAGEMENT",
  },

  // =========================
  // EMPLOYEE MASTER
  // =========================
  {
    code: "EMPLOYEE_MASTER_DATA",
    name: "Employee Master Data",
    category: "EMPLOYEE",
  },
  {
    code: "EMPLOYEE_PROFILE",
    name: "Employee Profile",
    category: "EMPLOYEE",
  },
  {
    code: "EMPLOYEE_DOCUMENTS",
    name: "Employee Documents",
    category: "DOCUMENTS",
  },
  {
    code: "EMPLOYEE_CONTRACT_MANAGEMENT",
    name: "Employee Contract Management",
    category: "EMPLOYEE",
  },
  {
    code: "EMPLOYEE_TRANSFER",
    name: "Employee Transfer",
    category: "EMPLOYEE",
  },
  {
    code: "EMPLOYEE_RESIGNATION",
    name: "Employee Resignation",
    category: "EMPLOYEE",
  },
  {
    code: "EMPLOYEE_PROMOTION_INCREMENT",
    name: "Promotion / Increment",
    category: "EMPLOYEE",
  },

  // =========================
  // ONBOARDING
  // =========================
  {
    code: "ONBOARDING",
    name: "Onboarding",
    category: "ONBOARDING",
  },
  {
    code: "ONBOARDING_VISA_PROCESSING",
    name: "Visa Processing (Onboarding)",
    category: "VISA",
  },

  // =========================
  // VISA MODULES
  // =========================
  {
    code: "VISA_APPLICATIONS",
    name: "Visa Applications",
    category: "VISA",
  },
  {
    code: "VISA_RENEWALS",
    name: "Visa Renewals",
    category: "VISA",
  },
  {
    code: "VISA_STATUS_TRACKING",
    name: "Visa Status Tracking",
    category: "VISA",
  },

  // =========================
  // ATTENDANCE & SHIFT
  // =========================
  {
    code: "ATTENDANCE_SUMMARY",
    name: "Attendance Summary",
    category: "ATTENDANCE",
  },
  {
    code: "SHIFT_MANAGEMENT",
    name: "Shift Management",
    category: "ATTENDANCE",
  },
  {
    code: "OT_MANAGEMENT",
    name: "Overtime Management",
    category: "ATTENDANCE",
  },
  {
    code: "NO_PAY_MANAGEMENT",
    name: "No Pay Management",
    category: "ATTENDANCE",
  },

  // =========================
  // LEAVE
  // =========================
  {
    code: "LEAVE_MANAGEMENT",
    name: "Leave Management",
    category: "LEAVE",
  },
  {
    code: "LEAVE_APPROVALS",
    name: "Leave Approvals",
    category: "LEAVE",
  },

  // =========================
  // PAYROLL
  // =========================
  {
    code: "PAYROLL",
    name: "Payroll",
    category: "PAYROLL",
  },
  {
    code: "SALARY_COMPENSATION",
    name: "Salary Compensation",
    category: "PAYROLL",
  },
  {
    code: "PAYROLL_INSTRUCTION_SHEET",
    name: "Salary Instruction Sheet",
    category: "PAYROLL",
  },
  {
    code: "PAYROLL_PROCESSING",
    name: "Payroll Processing",
    category: "PAYROLL",
  },
  {
    code: "PAYROLL_REPORTS",
    name: "Payroll Reports",
    category: "REPORTS",
  },
  {
    code: "EPF_ETF_MANAGEMENT",
    name: "EPF / ETF Management",
    category: "PAYROLL",
  },
  {
    code: "STAMP_DUTY_MANAGEMENT",
    name: "Stamp Duty Management",
    category: "PAYROLL",
  },

  // =========================
  // FINANCE
  // =========================
  {
    code: "FINANCE",
    name: "Finance",
    category: "FINANCE",
  },
  {
    code: "INVOICE_MANAGEMENT",
    name: "Invoice Management",
    category: "FINANCE",
  },
  {
    code: "PAYMENT_COLLECTION",
    name: "Payment Collection",
    category: "FINANCE",
  },
  {
    code: "DIVISION_MANAGEMENT",
    name: "Division Management",
    category: "FINANCE",
  },
  {
    code: "FEE_MANAGEMENT",
    name: "Fee Management",
    category: "FINANCE",
  },

  // =========================
  // PERFORMANCE
  // =========================
  {
    code: "PROBATION_TRACKING",
    name: "Probation Tracking",
    category: "PERFORMANCE",
  },
  {
    code: "PERFORMANCE_REVIEWS",
    name: "Performance Reviews",
    category: "PERFORMANCE",
  },

  // =========================
  // DISCIPLINARY / CASES
  // =========================
  {
    code: "CASE_MANAGEMENT",
    name: "Case Management",
    category: "COMPLIANCE",
  },
  {
    code: "WARNING_LETTERS",
    name: "Warning Letters",
    category: "COMPLIANCE",
  },

  // =========================
  // COMPLIANCE & AUDIT
  // =========================
  {
    code: "COMPLIANCE_REPORTS",
    name: "Compliance Reports",
    category: "COMPLIANCE",
  },
  {
    code: "AUDIT_LOGS",
    name: "Audit Logs",
    category: "SYSTEM",
  },

  // =========================
  // DOCUMENTS & TEMPLATES
  // =========================
  {
    code: "DOCUMENT_TEMPLATE_ENGINE",
    name: "Document Template Engine",
    category: "DOCUMENTS",
  },

  // =========================
  // REPORTS
  // =========================
  {
    code: "DASHBOARD_ANALYTICS",
    name: "Dashboard Analytics",
    category: "REPORTS",
  },

  // =========================
  // SETTINGS
  // =========================
  {
    code: "SYSTEM_SETTINGS",
    name: "System Settings",
    category: "SETTINGS",
  },
];
