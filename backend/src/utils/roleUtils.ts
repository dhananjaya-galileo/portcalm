// roleUtils.ts
export const roles = [
  {
    name: "SUPER_ADMIN",
    description: "System super administrator with full platform access",
    isSystemRole: true,
  },
  {
    name: "CENTRAL_HR",
    description: "Central HR responsible for global HR operations",
    isSystemRole: true,
  },
  {
    name: "FINANCE_Head",
    description:
      "Finance team member handling payroll, invoices, and approvals",
    isSystemRole: true,
  },
  {
    name: "HRBP",
    description: "HR Business Partner managing employee HR operations",
    isSystemRole: true,
  },
  {
    name: "HRBP_HEAD",
    description: "Head of HR Business Partners",
    isSystemRole: true,
  },
  {
    name: "DIVISION_ER",
    description: "Division ER responsible for local HR activities",
    isSystemRole: true,
  },
  {
    name: "DIVISION_HEAD",
    description:
      "Head of Division ER overseeing HR operations across divisions",
    isSystemRole: true,
  },
  {
    name: "ONBOARDING_REVIEWER",
    description: "Reviews onboarding documents and employee details",
    isSystemRole: true,
  },
  {
    name: "ONBOARDING_APPROVER",
    description: "Approves onboarding requests and final submissions",
    isSystemRole: true,
  },
  {
    name: "VISA_REVIEWER",
    description: "Reviews visa applications and supporting documents",
    isSystemRole: true,
  },
  {
    name: "VISA_TEAM_HEAD",
    description: "Leads visa processing team and approves visa workflows",
    isSystemRole: true,
  },
  {
    name: "POEA_VISA_PROCESSOR",
    description: "Processes POEA and government visa documentation",
    isSystemRole: true,
  },
  {
    name: "SENIOR_MANAGER_HR",
    description: "Senior HR manager responsible for strategic HR decisions",
    isSystemRole: true,
  },
  {
    name: "GM",
    description: "General Manager with operational oversight",
    isSystemRole: true,
  },
  {
    name: "CEO",
    description: "Chief Executive Officer with highest business authority",
    isSystemRole: true,
  },
  {
    name: "CANDIDATE",
    description: "Job candidate undergoing recruitment or onboarding",
    isSystemRole: true,
  },
  {
    name: "EMPLOYEE",
    description: "Active employee of the organization",
    isSystemRole: true,
  },
];

// Function to get description by role name
export function getRoleDescription(roleName: string): string | null {
  const role = roles.find((r) => r.name === roleName);
  return role ? role.description : null;
}
