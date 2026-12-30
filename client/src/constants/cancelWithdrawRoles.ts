/** Roles that may cancel or withdraw an onboarding candidate at any workflow stage. */
export const CANCEL_WITHDRAW_ALLOWED_ROLES = [
  "SUPER_ADMIN",
  "DIVISION_ER",
  "DIVISION_HEAD",
  "HRBP",
  "HRBP_HEAD",
  "ONBOARDING_REVIEWER",
  "ONBOARDING_APPROVER",
  "ONBOARDING_HEAD",
  "SENIOR_MANAGER_HR",
  "GENERAL_HR_MANAGER",
  "GM",
  "VISA_REVIEWER",
  "VISA_APPROVER",
  "VISA_TEAM_HEAD",
  "VISA_TEAM",
  "POEA_VISA_PROCESSOR",
] as const;

export type CancelWithdrawAllowedRole =
  (typeof CANCEL_WITHDRAW_ALLOWED_ROLES)[number];

/**
 * Roles that see the restore / reopen action. Division ER and Division Head send a reopen
 * request for approval; the others restore directly. Only possible before the Offer Letter
 * (local) or LE (expat) has been issued. After that, Re-Onboarding is used.
 */
export const RESTORE_ALLOWED_ROLES = [
  "SUPER_ADMIN",
  "DIVISION_ER",
  "DIVISION_HEAD",
  "ONBOARDING_HEAD",
  "GENERAL_HR_MANAGER",
  "VISA_TEAM_HEAD",
] as const;
