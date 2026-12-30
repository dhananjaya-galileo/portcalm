import { BillingCategory } from "../../../../prisma/generated/prisma/client";
import { Role } from "../../../config/roles";

const REVENUE_CATEGORIES = [BillingCategory.HR_REVENUE, BillingCategory.VISA_REVENUE];

// Roles that may view both revenue reports on their In Progress and Approved tabs.
export const REVENUE_REPORT_VIEW_ROLES = [
  Role.SUPER_ADMIN,
  Role.SENIOR_MANAGER_HR,
  Role.HR_MANAGER,
  Role.GM,
  Role.GENERAL_HR_MANAGER,
  Role.VISA_TEAM_HEAD,
  Role.HRBP_HEAD,
  Role.PAYROLL_HEAD,
  Role.FINANCE_HEAD,
  Role.HR_DATA_ANALYST,
  Role.CLIENT_SERVICE_HEAD,
  Role.ONBOARDING_HEAD,
];

// Roles that may view every billing report but not generate, edit or create anything.
export const BILLING_READ_ONLY_ROLES = [Role.ONBOARDING_HEAD, Role.HRBP_HEAD];

// Roles that may only see a subset of billing categories. Roles not listed here are unrestricted.
export const ROLE_BILLING_CATEGORY_SCOPE: Partial<Record<Role, BillingCategory[]>> = {
  [Role.HR_DATA_ANALYST]: [BillingCategory.LEP, BillingCategory.RVP, BillingCategory.ONB, BillingCategory.HRM, ...REVENUE_CATEGORIES],
  [Role.HR_MANAGER]: REVENUE_CATEGORIES,
  [Role.CLIENT_SERVICE_HEAD]: REVENUE_CATEGORIES,
};

/**
 * Intersects the requested categories (comma-separated or undefined) with the role's allowed scope.
 * Returns undefined when the role is unrestricted (caller keeps the requested filter as-is),
 * otherwise the allowed list — possibly empty, meaning nothing should match.
 */
export function scopeBillingCategories(
  role: string | undefined,
  requested: string | undefined,
): BillingCategory[] | undefined {
  const allowed = role ? ROLE_BILLING_CATEGORY_SCOPE[role as Role] : undefined;
  if (!allowed) return undefined;
  if (!requested) return allowed;
  const requestedCats = requested.split(",").map((c) => c.trim()).filter(Boolean);
  return allowed.filter((c) => requestedCats.includes(c));
}
