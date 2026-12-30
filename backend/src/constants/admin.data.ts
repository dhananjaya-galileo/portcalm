export const SUPER_ADMIN = {
    name: "System Administrator",
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
    confirmPassword: process.env.ADMIN_PASSWORD,
    phone: "+1234567890",
    team: "corporate hr",
    isAccepted: true,
}

export const SUPER_ADMIN_MODULES = [
    {
        moduleCode: "AUTH",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "ROLE_MANAGEMENT",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "AUDIT_LOGS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "WORKFLOW_ENGINE",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "APPROVALS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "NOTIFICATIONS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "DASHBOARDS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "REPORTING_ANALYTICS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "EMPLOYEE_MASTER_DATA",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "CANDIDATE_MANAGEMENT",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "OFFER_MANAGEMENT",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "ONBOARDING_LOCAL",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "ONBOARDING_EXPAT",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "ONBOARDING_APPROVALS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "VISA_MANAGEMENT",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "VISA_APPLICATIONS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "VISA_APPROVALS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "POEA_PROCESSING",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "HEALTH_CHECK",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "PCEC_SUBMISSIONS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "DIE_SUBMISSIONS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "DEPENDENT_MANAGEMENT",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "EMPLOYEE_CONTRACT_MANAGEMENT",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "TEMPLATE_ENGINE",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "DOCUMENT_UPLOADS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "WORK_ORDERS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "VISA_BILLING",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "PETTY_CASH",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "PETTY_CASH_APPROVALS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "TRUST_RECEIPT",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "RECEIPT_MANAGEMENT",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "FOREX_RATE",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "RECONCILIATION_REPORTS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "CORE_HRIS_OPERATIONS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "EMPLOYEE_SELF_SERVICE",
        canRead: true,
        canWrite: false,
    },
    {
        moduleCode: "PROBATION_TRACKING",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "PAYROLL_RULES_ENGINE",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "ATTENDANCE_INPUTS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "SHIFT_ROSTER",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "STATUTORY_CONFIG",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "PAYROLL_PROCESSING",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "PAYROLL_APPROVALS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "PAYROLL_COMPLIANCE",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "PAYROLL_ADJUSTMENTS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "PAYROLL_REPORTS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "PAYSLIPS",
        canRead: true,
        canWrite: true,
    },
    {
        moduleCode: "BANK_FILE_GENERATION",
        canRead: true,
        canWrite: true,
    },
]