import axios from "axios";
import dotenv from "dotenv";
import { generatePassword, seedBlockers } from "./seedSafety";

dotenv.config();








const BASE_URL = process.env.BACKEND_BASE_URL!;
let token = "";

const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

/* ===========================
   HELPERS
=========================== */

function authHeader() {
  return {
    headers: {
      "auth-token": token,
    },
  };
}

async function step(title: string, fn: () => Promise<void>) {
  try {
    console.log(`\n🚀 ${title}`);
    await fn();
    console.log(`✅ ${title} completed`);
  } catch (err: any) {
    console.error(`❌ ${title} failed`);
    console.error(err.response?.data || err.message);
    process.exit(1);
  }
}

/* ===========================
   STEPS
=========================== */

async function createAdmin() {
  await api.post("/users/admin/setup/super-admin", {
    name: "System Administrator",
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
    confirmPassword: process.env.ADMIN_PASSWORD,
    phone: "+1234567890",
    team: "corporate hr",
    modules: [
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
    ],
  });
}

async function loginAdmin() {
  const res = await api.post("/users/auth/login", {
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  });

  token = res.data.data.token;
}

async function createRoles() {
  await api.post(
    "/users/admin/create-roles",
    [
      {
        name: "FINANCE_TEAM",
        displayName: "Finance Team",
        description:
          "Finance team member handling payroll, invoices, and approvals",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "AUDIT_LOGS", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          { moduleCode: "DASHBOARDS", canRead: true, canWrite: false },
          { moduleCode: "REPORTING_ANALYTICS", canRead: true, canWrite: true },
          { moduleCode: "VISA_BILLING", canRead: true, canWrite: true },
          { moduleCode: "PETTY_CASH", canRead: true, canWrite: true },
          { moduleCode: "TRUST_RECEIPT", canRead: true, canWrite: true },
          { moduleCode: "FOREX_RATE", canRead: true, canWrite: true },
          {
            moduleCode: "RECONCILIATION_REPORTS",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "PAYROLL_APPROVALS", canRead: true, canWrite: true },
          { moduleCode: "PAYROLL_REPORTS", canRead: true, canWrite: true },
          {
            moduleCode: "BANK_FILE_GENERATION",
            canRead: true,
            canWrite: true,
          },
        ],
      },
      {
        name: "FINANCE_HEAD",
        displayName: "Finance Head",
        description:
          "Finance team member handling payroll, invoices, and approvals",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "AUDIT_LOGS", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          { moduleCode: "DASHBOARDS", canRead: true, canWrite: false },
          { moduleCode: "REPORTING_ANALYTICS", canRead: true, canWrite: true },
          { moduleCode: "VISA_BILLING", canRead: true, canWrite: true },
          { moduleCode: "PETTY_CASH", canRead: true, canWrite: true },
          {
            moduleCode: "PETTY_CASH_APPROVALS",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "TRUST_RECEIPT", canRead: true, canWrite: true },
          { moduleCode: "FOREX_RATE", canRead: true, canWrite: true },
          {
            moduleCode: "RECONCILIATION_REPORTS",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "PAYROLL_APPROVALS", canRead: true, canWrite: true },
          { moduleCode: "PAYROLL_REPORTS", canRead: true, canWrite: true },
          {
            moduleCode: "BANK_FILE_GENERATION",
            canRead: true,
            canWrite: true,
          },
        ],
      },
      {
        name: "HRBP",
        displayName: "HR Business Partner",
        description: "HR Business Partner managing employee HR operations",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "AUDIT_LOGS", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          { moduleCode: "DASHBOARDS", canRead: true, canWrite: false },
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
          { moduleCode: "OFFER_MANAGEMENT", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_LOCAL", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_EXPAT", canRead: true, canWrite: true },
          {
            moduleCode: "ONBOARDING_APPROVALS",
            canRead: true,
            canWrite: true,
          },
          {
            moduleCode: "EMPLOYEE_CONTRACT_MANAGEMENT",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "TEMPLATE_ENGINE", canRead: true, canWrite: true },
          { moduleCode: "DOCUMENT_UPLOADS", canRead: true, canWrite: true },
          {
            moduleCode: "CORE_HRIS_OPERATIONS",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "PROBATION_TRACKING", canRead: true, canWrite: true },
        ],
      },
      {
        name: "HRBP_HEAD",
        displayName: "HRBP Head",
        description: "Head of HR Business Partners",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "AUDIT_LOGS", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          { moduleCode: "DASHBOARDS", canRead: true, canWrite: false },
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
          { moduleCode: "OFFER_MANAGEMENT", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_LOCAL", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_EXPAT", canRead: true, canWrite: true },
          {
            moduleCode: "ONBOARDING_APPROVALS",
            canRead: true,
            canWrite: true,
          },
          {
            moduleCode: "EMPLOYEE_CONTRACT_MANAGEMENT",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "TEMPLATE_ENGINE", canRead: true, canWrite: true },
          { moduleCode: "DOCUMENT_UPLOADS", canRead: true, canWrite: true },
          {
            moduleCode: "CORE_HRIS_OPERATIONS",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "PROBATION_TRACKING", canRead: true, canWrite: true },
        ],
      },
      {
        name: "DIVISION_ER",
        displayName: "Division ER",
        description: "Division-level HR responsible for local HR activities",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "AUDIT_LOGS", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          { moduleCode: "DASHBOARDS", canRead: true, canWrite: false },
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
          { moduleCode: "OFFER_MANAGEMENT", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_LOCAL", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_EXPAT", canRead: true, canWrite: true },
          {
            moduleCode: "ONBOARDING_APPROVALS",
            canRead: true,
            canWrite: true,
          },
          {
            moduleCode: "EMPLOYEE_CONTRACT_MANAGEMENT",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "TEMPLATE_ENGINE", canRead: true, canWrite: true },
          { moduleCode: "DOCUMENT_UPLOADS", canRead: true, canWrite: true },
          {
            moduleCode: "CORE_HRIS_OPERATIONS",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "PROBATION_TRACKING", canRead: true, canWrite: true },
        ],
      },
      {
        name: "DIVISION_HEAD",
        displayName: "Division Head",
        description:
          "Head of Division ER overseeing HR operations across divisions",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "AUDIT_LOGS", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          { moduleCode: "DASHBOARDS", canRead: true, canWrite: false },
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
          { moduleCode: "OFFER_MANAGEMENT", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_LOCAL", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_EXPAT", canRead: true, canWrite: true },
          {
            moduleCode: "ONBOARDING_APPROVALS",
            canRead: true,
            canWrite: true,
          },
          {
            moduleCode: "EMPLOYEE_CONTRACT_MANAGEMENT",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "TEMPLATE_ENGINE", canRead: true, canWrite: true },
          { moduleCode: "DOCUMENT_UPLOADS", canRead: true, canWrite: true },
          {
            moduleCode: "CORE_HRIS_OPERATIONS",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "PROBATION_TRACKING", canRead: true, canWrite: true },
        ],
      },
      {
        name: "ONBOARDING_REVIEWER",
        displayName: "Onboarding Reviewer",
        description: "Reviews onboarding documents and employee details",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "AUDIT_LOGS", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          { moduleCode: "DASHBOARDS", canRead: true, canWrite: false },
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
          { moduleCode: "OFFER_MANAGEMENT", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_LOCAL", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_EXPAT", canRead: true, canWrite: true },
          {
            moduleCode: "ONBOARDING_APPROVALS",
            canRead: true,
            canWrite: true,
          },
          {
            moduleCode: "EMPLOYEE_CONTRACT_MANAGEMENT",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "TEMPLATE_ENGINE", canRead: true, canWrite: true },
          { moduleCode: "DOCUMENT_UPLOADS", canRead: true, canWrite: true },
          {
            moduleCode: "CORE_HRIS_OPERATIONS",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "PROBATION_TRACKING", canRead: true, canWrite: true },
        ],
      },
      {
        name: "ONBOARDING_APPROVER",
        displayName: "Onboarding Approver",
        description: "Approves onboarding requests and final submissions",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "AUDIT_LOGS", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          { moduleCode: "DASHBOARDS", canRead: true, canWrite: false },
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
          { moduleCode: "OFFER_MANAGEMENT", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_LOCAL", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_EXPAT", canRead: true, canWrite: true },
          {
            moduleCode: "ONBOARDING_APPROVALS",
            canRead: true,
            canWrite: true,
          },
          {
            moduleCode: "EMPLOYEE_CONTRACT_MANAGEMENT",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "TEMPLATE_ENGINE", canRead: true, canWrite: true },
          { moduleCode: "DOCUMENT_UPLOADS", canRead: true, canWrite: true },
          {
            moduleCode: "CORE_HRIS_OPERATIONS",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "PROBATION_TRACKING", canRead: true, canWrite: true },
        ],
      },
      {
        name: "VISA_REVIEWER",
        displayName: "Visa Reviewer",
        description: "Reviews visa applications and supporting documents",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "AUDIT_LOGS", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          { moduleCode: "DASHBOARDS", canRead: true, canWrite: false },
          { moduleCode: "REPORTING_ANALYTICS", canRead: true, canWrite: false },
          {
            moduleCode: "EMPLOYEE_MASTER_DATA",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "VISA_MANAGEMENT", canRead: true, canWrite: true },
          { moduleCode: "VISA_APPLICATIONS", canRead: true, canWrite: true },
          { moduleCode: "VISA_APPROVALS", canRead: true, canWrite: true },
          { moduleCode: "POEA_PROCESSING", canRead: true, canWrite: true },
          { moduleCode: "HEALTH_CHECK", canRead: true, canWrite: true },
          { moduleCode: "PCEC_SUBMISSIONS", canRead: true, canWrite: true },
          { moduleCode: "DIE_SUBMISSIONS", canRead: true, canWrite: true },
          {
            moduleCode: "DEPENDENT_MANAGEMENT",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "WORK_ORDERS", canRead: true, canWrite: true },
          { moduleCode: "PETTY_CASH", canRead: true, canWrite: true },
          {
            moduleCode: "PETTY_CASH_APPROVALS",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "TRUST_RECEIPT", canRead: true, canWrite: true },
          { moduleCode: "RECEIPT_MANAGEMENT", canRead: true, canWrite: true },
          {
            moduleCode: "RECONCILIATION_REPORTS",
            canRead: true,
            canWrite: false,
          },
        ],
      },
      {
        name: "VISA_TEAM_HEAD",
        displayName: "Visa Team Head",
        description: "Leads visa processing team and approves visa workflows",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "AUDIT_LOGS", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          { moduleCode: "DASHBOARDS", canRead: true, canWrite: false },
          { moduleCode: "REPORTING_ANALYTICS", canRead: true, canWrite: false },
          {
            moduleCode: "EMPLOYEE_MASTER_DATA",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "VISA_MANAGEMENT", canRead: true, canWrite: true },
          { moduleCode: "VISA_APPLICATIONS", canRead: true, canWrite: true },
          { moduleCode: "VISA_APPROVALS", canRead: true, canWrite: true },
          { moduleCode: "POEA_PROCESSING", canRead: true, canWrite: true },
          { moduleCode: "HEALTH_CHECK", canRead: true, canWrite: true },
          { moduleCode: "PCEC_SUBMISSIONS", canRead: true, canWrite: true },
          { moduleCode: "DIE_SUBMISSIONS", canRead: true, canWrite: true },
          {
            moduleCode: "DEPENDENT_MANAGEMENT",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "WORK_ORDERS", canRead: true, canWrite: true },
          { moduleCode: "PETTY_CASH", canRead: true, canWrite: true },
          {
            moduleCode: "PETTY_CASH_APPROVALS",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "TRUST_RECEIPT", canRead: true, canWrite: true },
          { moduleCode: "RECEIPT_MANAGEMENT", canRead: true, canWrite: true },
          {
            moduleCode: "RECONCILIATION_REPORTS",
            canRead: true,
            canWrite: false,
          },
        ],
      },
      {
        name: "VISA_TEAM",
        displayName: "Visa Team Head",
        description: "Leads visa processing team and approves visa workflows",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "AUDIT_LOGS", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          { moduleCode: "DASHBOARDS", canRead: true, canWrite: false },
          { moduleCode: "REPORTING_ANALYTICS", canRead: true, canWrite: false },
          {
            moduleCode: "EMPLOYEE_MASTER_DATA",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "VISA_MANAGEMENT", canRead: true, canWrite: true },
          { moduleCode: "VISA_APPLICATIONS", canRead: true, canWrite: true },
          { moduleCode: "VISA_APPROVALS", canRead: true, canWrite: true },
          { moduleCode: "POEA_PROCESSING", canRead: true, canWrite: true },
          { moduleCode: "HEALTH_CHECK", canRead: true, canWrite: true },
          { moduleCode: "PCEC_SUBMISSIONS", canRead: true, canWrite: true },
          { moduleCode: "DIE_SUBMISSIONS", canRead: true, canWrite: true },
          {
            moduleCode: "DEPENDENT_MANAGEMENT",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "WORK_ORDERS", canRead: true, canWrite: true },
          { moduleCode: "PETTY_CASH", canRead: true, canWrite: true },
          {
            moduleCode: "PETTY_CASH_APPROVALS",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "TRUST_RECEIPT", canRead: true, canWrite: true },
          { moduleCode: "RECEIPT_MANAGEMENT", canRead: true, canWrite: true },
          {
            moduleCode: "RECONCILIATION_REPORTS",
            canRead: true,
            canWrite: false,
          },
        ],
      },
      {
        name: "POEA_VISA_PROCESSOR",
        displayName: "POEA Visa Processor",
        description: "Processes POEA and government visa documentation",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "AUDIT_LOGS", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          { moduleCode: "DASHBOARDS", canRead: true, canWrite: false },
          { moduleCode: "REPORTING_ANALYTICS", canRead: true, canWrite: false },
          {
            moduleCode: "EMPLOYEE_MASTER_DATA",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "VISA_MANAGEMENT", canRead: true, canWrite: true },
          { moduleCode: "VISA_APPLICATIONS", canRead: true, canWrite: true },
          { moduleCode: "VISA_APPROVALS", canRead: true, canWrite: true },
          { moduleCode: "POEA_PROCESSING", canRead: true, canWrite: true },
          { moduleCode: "HEALTH_CHECK", canRead: true, canWrite: true },
          { moduleCode: "PCEC_SUBMISSIONS", canRead: true, canWrite: true },
          { moduleCode: "DIE_SUBMISSIONS", canRead: true, canWrite: true },
          {
            moduleCode: "DEPENDENT_MANAGEMENT",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "WORK_ORDERS", canRead: true, canWrite: true },
          { moduleCode: "PETTY_CASH", canRead: true, canWrite: true },
          {
            moduleCode: "PETTY_CASH_APPROVALS",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "TRUST_RECEIPT", canRead: true, canWrite: true },
          { moduleCode: "RECEIPT_MANAGEMENT", canRead: true, canWrite: true },
          {
            moduleCode: "RECONCILIATION_REPORTS",
            canRead: true,
            canWrite: false,
          },
        ],
      },
      {
        name: "SENIOR_MANAGER_HR",
        displayName: "Senior Manager HR",
        description: "Senior HR manager responsible for strategic HR decisions",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "AUDIT_LOGS", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          { moduleCode: "DASHBOARDS", canRead: true, canWrite: false },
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
          { moduleCode: "OFFER_MANAGEMENT", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_LOCAL", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_EXPAT", canRead: true, canWrite: true },
          {
            moduleCode: "ONBOARDING_APPROVALS",
            canRead: true,
            canWrite: true,
          },
          {
            moduleCode: "EMPLOYEE_CONTRACT_MANAGEMENT",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "TEMPLATE_ENGINE", canRead: true, canWrite: true },
          { moduleCode: "DOCUMENT_UPLOADS", canRead: true, canWrite: true },
          {
            moduleCode: "CORE_HRIS_OPERATIONS",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "PROBATION_TRACKING", canRead: true, canWrite: true },
        ],
      },
      {
        name: "GM",
        displayName: "General Manager",
        description: "General Manager with operational oversight",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "AUDIT_LOGS", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          { moduleCode: "DASHBOARDS", canRead: true, canWrite: false },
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
          { moduleCode: "OFFER_MANAGEMENT", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_LOCAL", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_EXPAT", canRead: true, canWrite: true },
          {
            moduleCode: "ONBOARDING_APPROVALS",
            canRead: true,
            canWrite: true,
          },
          {
            moduleCode: "EMPLOYEE_CONTRACT_MANAGEMENT",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "TEMPLATE_ENGINE", canRead: true, canWrite: true },
          { moduleCode: "DOCUMENT_UPLOADS", canRead: true, canWrite: true },
          {
            moduleCode: "CORE_HRIS_OPERATIONS",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "PROBATION_TRACKING", canRead: true, canWrite: true },
        ],
      },
      {
        name: "CEO",
        displayName: "Chief Executive Officer",
        description: "Chief Executive Officer with highest business authority",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "AUDIT_LOGS", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          { moduleCode: "DASHBOARDS", canRead: true, canWrite: false },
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
          { moduleCode: "OFFER_MANAGEMENT", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_LOCAL", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_EXPAT", canRead: true, canWrite: true },
          {
            moduleCode: "ONBOARDING_APPROVALS",
            canRead: true,
            canWrite: true,
          },
          {
            moduleCode: "EMPLOYEE_CONTRACT_MANAGEMENT",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "TEMPLATE_ENGINE", canRead: true, canWrite: true },
          { moduleCode: "DOCUMENT_UPLOADS", canRead: true, canWrite: true },
          {
            moduleCode: "CORE_HRIS_OPERATIONS",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "PROBATION_TRACKING", canRead: true, canWrite: true },
        ],
      },
      {
        name: "COO",
        displayName: "Chief Operating Officer",
        description: "Chief Executive Officer with highest business authority",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "AUDIT_LOGS", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          { moduleCode: "DASHBOARDS", canRead: true, canWrite: false },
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
          { moduleCode: "OFFER_MANAGEMENT", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_LOCAL", canRead: true, canWrite: true },
          { moduleCode: "ONBOARDING_EXPAT", canRead: true, canWrite: true },
          {
            moduleCode: "ONBOARDING_APPROVALS",
            canRead: true,
            canWrite: true,
          },
          {
            moduleCode: "EMPLOYEE_CONTRACT_MANAGEMENT",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "TEMPLATE_ENGINE", canRead: true, canWrite: true },
          { moduleCode: "DOCUMENT_UPLOADS", canRead: true, canWrite: true },
          {
            moduleCode: "CORE_HRIS_OPERATIONS",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "PROBATION_TRACKING", canRead: true, canWrite: true },
        ],
      },
      {
        name: "CANDIDATE",
        displayName: "Candidate",
        description: "Job candidate undergoing recruitment or onboarding",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          {
            moduleCode: "CANDIDATE_MANAGEMENT",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "OFFER_MANAGEMENT", canRead: true, canWrite: false },
          { moduleCode: "ONBOARDING_LOCAL", canRead: true, canWrite: false },
          { moduleCode: "ONBOARDING_EXPAT", canRead: true, canWrite: false },
          { moduleCode: "DOCUMENT_UPLOADS", canRead: true, canWrite: true },
          {
            moduleCode: "EMPLOYEE_SELF_SERVICE",
            canRead: true,
            canWrite: true,
          },
        ],
      },
      {
        name: "EMPLOYEE",
        displayName: "Employee",
        description: "Active employee of the organization",
        isSystemRole: true,
        modules: [
          { moduleCode: "AUTH", canRead: true, canWrite: false },
          { moduleCode: "NOTIFICATIONS", canRead: true, canWrite: false },
          {
            moduleCode: "EMPLOYEE_SELF_SERVICE",
            canRead: true,
            canWrite: true,
          },
          { moduleCode: "PAYSLIPS", canRead: true, canWrite: false },
        ],
      },
    ],
    authHeader(),
  );
}

async function createModules() {
  await api.post(
    "/users/admin/create-modules",
    {
      modules: [
        {
          code: "AUTH",
          name: "Authentication & Access",
          description: "Login, authentication, and session management.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "ROLE_MANAGEMENT",
          name: "Role & Permission Management",
          description:
            "Role creation, permission assignment, and access control.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "AUDIT_LOGS",
          name: "Audit Logs",
          description: "System activity logs and compliance tracking.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "WORKFLOW_ENGINE",
          name: "Workflow Engine",
          description: "Workflow definitions, steps, and automation logic.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "APPROVALS",
          name: "Approvals Management",
          description:
            "Approval actions across onboarding, payroll, and finance.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "NOTIFICATIONS",
          name: "Notifications",
          description: "System notifications, alerts, and email triggers.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "DASHBOARDS",
          name: "Dashboards",
          description: "Operational and management dashboards.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "REPORTING_ANALYTICS",
          name: "Reporting & Analytics",
          description: "Advanced reports and analytical insights.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "EMPLOYEE_MASTER_DATA",
          name: "Employee Master Data",
          description: "Core employee profile and employment details.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "CANDIDATE_MANAGEMENT",
          name: "Candidate Management",
          description: "Candidate records and recruitment pipeline.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "OFFER_MANAGEMENT",
          name: "Offer Management",
          description: "Offer letter creation and approvals.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "ONBOARDING_LOCAL",
          name: "Local Onboarding",
          description: "Onboarding workflow for local employees.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "ONBOARDING_EXPAT",
          name: "Expat Onboarding",
          description: "Onboarding workflow for expatriate employees.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "ONBOARDING_APPROVALS",
          name: "Onboarding Approvals",
          description: "Approval flow for onboarding processes.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "VISA_MANAGEMENT",
          name: "Visa Management",
          description: "Visa lifecycle and status management.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "VISA_APPLICATIONS",
          name: "Visa Applications",
          description: "Visa application creation and tracking.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "VISA_APPROVALS",
          name: "Visa Approvals",
          description: "Visa review and approval workflows.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "POEA_PROCESSING",
          name: "POEA Processing",
          description: "POEA compliance and processing tasks.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "HEALTH_CHECK",
          name: "Health Check",
          description: "Medical and health verification records.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "PCEC_SUBMISSIONS",
          name: "PCEC Submissions",
          description: "PCEC document submission and tracking.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "DIE_SUBMISSIONS",
          name: "DIE Submissions",
          description: "Department of Immigration submissions.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "DEPENDENT_MANAGEMENT",
          name: "Dependent Management",
          description: "Employee dependents and spouse records.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "EMPLOYEE_CONTRACT_MANAGEMENT",
          name: "Employee Contract Management",
          description: "Employment contracts and renewals.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "TEMPLATE_ENGINE",
          name: "Template Engine",
          description: "Document and letter template configuration.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "DOCUMENT_UPLOADS",
          name: "Document Uploads",
          description: "Centralized document upload and storage.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "WORK_ORDERS",
          name: "Work Orders",
          description: "Operational work orders and billing triggers.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "VISA_BILLING",
          name: "Visa Billing",
          description: "Visa-related billing and invoicing.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "PETTY_CASH",
          name: "Petty Cash",
          description: "Petty cash management.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "PETTY_CASH_APPROVALS",
          name: "Petty Cash Approvals",
          description: "Approval workflow for petty cash requests.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "TRUST_RECEIPT",
          name: "Trust Receipt",
          description: "Trust receipt tracking and settlement.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "RECEIPT_MANAGEMENT",
          name: "Receipt Management",
          description: "Expense and receipt tracking.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "FOREX_RATE",
          name: "Forex Rate Management",
          description: "Foreign exchange rate configuration.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "RECONCILIATION_REPORTS",
          name: "Reconciliation Reports",
          description: "Financial reconciliation and reports.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "CORE_HRIS_OPERATIONS",
          name: "Core HRIS Operations",
          description: "Core HR system operations.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "EMPLOYEE_SELF_SERVICE",
          name: "Employee Self Service",
          description: "Employee self-service portal.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "PROBATION_TRACKING",
          name: "Probation Tracking",
          description: "Probation period and confirmation tracking.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "PAYROLL_RULES_ENGINE",
          name: "Payroll Rules Engine",
          description: "Payroll rules and configuration engine.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "ATTENDANCE_INPUTS",
          name: "Attendance Inputs",
          description: "Attendance data entry and imports.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "SHIFT_ROSTER",
          name: "Shift Roster",
          description: "Employee shift and roster management.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "STATUTORY_CONFIG",
          name: "Statutory Configuration",
          description: "EPF, ETF, and statutory settings.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "PAYROLL_PROCESSING",
          name: "Payroll Processing",
          description: "Payroll execution and salary calculation.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "PAYROLL_APPROVALS",
          name: "Payroll Approvals",
          description: "Payroll approval workflows.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "PAYROLL_COMPLIANCE",
          name: "Payroll Compliance",
          description: "Payroll statutory and compliance checks.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "PAYROLL_ADJUSTMENTS",
          name: "Payroll Adjustments",
          description: "Manual payroll adjustments and corrections.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "PAYROLL_REPORTS",
          name: "Payroll Reports",
          description: "Payroll summaries and reports.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "PAYSLIPS",
          name: "Payslips",
          description: "Payslip generation and employee access.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
        {
          code: "BANK_FILE_GENERATION",
          name: "Bank File Generation",
          description: "Salary bank file creation and disbursement.",
          isActive: true,
          canRead: false,
          canWrite: false,
        },
      ],
    },
    authHeader(),
  );
}

async function createWorkflows() {
  // Local Onboarding Workflow
  await api.post(
    "/users/admin/create-workflow",
    {
      workflow: {
        code: "LOCAL_ONBOARDING_PROCESSING",
        name: "Local Onboarding Workflow",
        isActive: true,
      },
      workflowSteps: [
        {
          stepOrder: 0,
          role: "DIVISION_ER",
          conditionField: "candidateType",
          conditionValue: "LOCAL",
        },
        {
          stepOrder: 1,
          role: "DIVISION_HEAD",
          conditionField: "candidateType",
          conditionValue: "LOCAL",
        },
        {
          stepOrder: 2,
          role: "ONBOARDING_REVIEWER",
          conditionField: "candidateType",
          conditionValue: "LOCAL",
        },
        {
          stepOrder: 3,
          role: "ONBOARDING_APPROVER",
          conditionField: "candidateType",
          conditionValue: "LOCAL",
        },
        {
          stepOrder: 4,
          role: "SENIOR_MANAGER_HR",
          conditionField: "candidateType",
          conditionValue: "LOCAL",
        },
        {
          stepOrder: 5,
          role: "CANDIDATE",
          conditionField: "candidateType",
          conditionValue: "LOCAL",
        },
        {
          stepOrder: 6,
          role: "GM",
          conditionField: "candidateType",
          conditionValue: "LOCAL",
        },
      ],
    },
    authHeader()
  );

  // POEA Visa Processing Workflow
  await api.post(
    "/users/admin/create-workflow",
    {
      workflow: {
        code: "VISA_PROCESSING_POEA",
        name: "Visa Workflow for POEA",
        isActive: true,
      },
      workflowSteps: [
        {
          stepOrder: 0,
          role: "DIVISION_ER",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 1,
          role: "DIVISION_HEAD",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 2,
          role: "POEA_VISA_PROCESSOR",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 3,
          role: "VISA_TEAM_HEAD",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 4,
          role: "SENIOR_MANAGER_HR",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 5,
          role: "CEO",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 6,
          role: "VISA_REVIEWER",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 7,
          role: "SENIOR_MANAGER_HR",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 8,
          role: "VISA_REVIEWER",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 9,
          role: "CANDIDATE",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
      ],
    },
    authHeader()
  );

  // LE/Entry Visa Processing Workflow
  await api.post(
    "/users/admin/create-workflow",
    {
      workflow: {
        code: "VISA_PROCESSING_LE_ENTRY_VISA",
        name: "Visa Workflow for LE/Entry Visa",
        isActive: true,
      },
      workflowSteps: [
        {
          stepOrder: 0,
          role: "DIVISION_ER",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 1,
          role: "DIVISION_HEAD",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 2,
          role: "VISA_REVIEWER",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 3,
          role: "VISA_TEAM_HEAD",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 4,
          role: "SENIOR_MANAGER_HR",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 5,
          role: "CEO",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 6,
          role: "VISA_REVIEWER",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 7,
          role: "SENIOR_MANAGER_HR",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 8,
          role: "VISA_REVIEWER",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
        {
          stepOrder: 9,
          role: "CANDIDATE",
          conditionField: "candidateType",
          conditionValue: "EXPAT",
        },
      ],
    },
    authHeader()
  );
}

// Role users get a random password each. They are printed once at the end of the run
// and are not stored anywhere else.
const createdLogins: { role: string; email: string; password: string }[] = [];

async function createUsersForAllRoles() {
  const roles = [
    "FINANCE_HEAD",
    "FINANCE_TEAM",
    "HRBP",
    "HRBP_HEAD",
    "DIVISION_ER",
    "DIVISION_HEAD",
    "ONBOARDING_REVIEWER",
    "ONBOARDING_APPROVER",
    "VISA_REVIEWER",
    "VISA_TEAM_HEAD",
    "VISA_TEAM",
    "POEA_VISA_PROCESSOR",
    "SENIOR_MANAGER_HR",
    "GM",
    "CEO",
    "COO",
  ];

  for (const role of roles) {
    const email = `${role.toLowerCase().replace(/_/g, ".")}@gmail.com`;
    const password = generatePassword();

    try {
      await api.post(
        "/users/admin",
        {
          name: role.replace(/_/g, " "),
          email,
          role,
          phone: "+91840000000",
          password,
          sendWelcomeEmail: false,
        },
        authHeader()
      );

      createdLogins.push({ role, email, password });
      console.log(`👤 Created user for role: ${role}`);
    } catch (err: any) {
      console.warn(`⚠️ Skipped ${role}:`, err.response?.data?.message);
    }
  }
}

/* ===========================
   RUN
=========================== */

async function runSeed() {
  const blockers = seedBlockers(process.env);
  if (blockers.length) {
    console.error("❌ Seed not started:\n - " + blockers.join("\n - "));
    process.exit(1);
  }

  console.log("🌱 Starting backend seed...");

  await step("Create Admin User", createAdmin);
  await step("Login Admin", loginAdmin);
  await step("Create roles", createRoles);
  await step("Create users", createUsersForAllRoles);
  await step("Create modules", createModules);
  await step("Create workflows", createWorkflows);

  if (createdLogins.length) {
    console.log("\nRole users created (shown once, not saved):");
    for (const l of createdLogins) console.log(`  ${l.role}  ${l.email}  ${l.password}`);
  }

  console.log("\n🎉 Seeding completed successfully");
  process.exit(0);
}

runSeed();
