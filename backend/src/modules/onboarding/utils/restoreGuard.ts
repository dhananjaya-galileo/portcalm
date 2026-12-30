import { Role } from "../../../config/roles";

/**
 * Roles that may restore a cancelled or withdrawn application directly, without
 * the Division ER / Division Head reopen approval chain (PP-1354).
 */
export const DIRECT_RESTORE_ROLES: Role[] = [
  Role.SUPER_ADMIN,
  Role.ONBOARDING_HEAD,
  Role.GENERAL_HR_MANAGER,
  Role.VISA_TEAM_HEAD,
];

/** Roles that may start a reopen request (approval chain). */
export const REOPEN_REQUEST_ROLES: Role[] = [Role.DIVISION_ER, Role.DIVISION_HEAD];

/** Every role allowed to call the restore endpoint. */
export const RESTORE_ENDPOINT_ROLES: Role[] = [
  ...REOPEN_REQUEST_ROLES,
  ...DIRECT_RESTORE_ROLES,
];

export interface RestoreGuardInput {
  /** DIRECT = restored at once; REOPEN_APPROVAL = restored after the reopen approvals. */
  mode: "DIRECT" | "REOPEN_APPROVAL";
  isExpat: boolean;
  /** Local candidates: the Offer Letter document has been generated. */
  hasLocalOfferLetter: boolean;
  /** Expat candidates: the LE visa has been issued. */
  isLeVisaIssued: boolean;
  hasPendingReOnboarding: boolean;
}

/**
 * Returns the reason a cancelled or withdrawn application cannot be restored, or
 * null when it may be. After the Offer Letter (local) or LE (expat) has been
 * issued the client rule (PP-725) is that the Re-Onboarding approval flow is used.
 */
export function getRestoreBlockReason(i: RestoreGuardInput): string | null {
  if (i.hasPendingReOnboarding) {
    return "A Re-Onboarding request is already pending for this candidate.";
  }
  if (!i.isExpat && i.hasLocalOfferLetter) {
    return "Offer Letter has already been issued for this candidate. Use the Re-Onboarding approval flow instead.";
  }
  if (i.isExpat && i.isLeVisaIssued && i.mode === "DIRECT") {
    return "LE has already been issued for this candidate and it cannot be restored directly. Use the reopen request or the Re-Onboarding approval flow instead.";
  }
  return null;
}
