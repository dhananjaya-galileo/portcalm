import { Role } from "../config/roles";

/**
 * Step-order offsets for the rehire compliance approval workflow.
 *
 * All offsets are added to `OnboardingForm.divisionHeadStepOrder` (the real
 * DIVISION_HEAD step of the underlying standard workflow) — never to
 * `currentStepOrder`/a transaction's `stepOrder` directly — so the resulting
 * virtual step buckets never overlap across the different rehire stages.
 */
export const REJOIN_HRBP_STEP_OFFSET = 500;
export const REHIRE_PREV_DIVISION_HEAD_STEP_OFFSET = 1000;
export const REHIRE_REOPEN_GM_HR_STEP_OFFSET = 2000;
export const REHIRE_REOPEN_GM_STEP_OFFSET = 2001;
export const REHIRE_REOPEN_HR_MANAGER_STEP_OFFSET = 2002;

/** Ordered reopen chain: General Manager – HR -> General Manager – Operations -> Manager – HR. */
export const REHIRE_REOPEN_STAGES: { offset: number; role: Role }[] = [
  { offset: REHIRE_REOPEN_GM_HR_STEP_OFFSET, role: Role.GENERAL_HR_MANAGER },
  { offset: REHIRE_REOPEN_GM_STEP_OFFSET, role: Role.GM },
  { offset: REHIRE_REOPEN_HR_MANAGER_STEP_OFFSET, role: Role.HR_MANAGER },
];

/** Roles that make up the reopen/exemption approval chain — also the only roles with unredacted rehire visibility. */
export const REHIRE_FULL_VISIBILITY_ROLES: ReadonlySet<Role> = new Set([
  Role.GENERAL_HR_MANAGER,
  Role.GM,
  Role.HR_MANAGER,
  Role.SUPER_ADMIN,
]);

export const REHIRE_REJECTION_MESSAGE =
  "The onboarding request cannot be processed due to rehire restrictions.";

export const REHIRE_PERMANENT_REJECTION_MESSAGE =
  "This onboarding request has been permanently rejected due to rehire restrictions and cannot be resubmitted.";
