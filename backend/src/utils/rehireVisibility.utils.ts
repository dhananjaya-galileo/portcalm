import { Role } from "../config/roles";
import { REJOIN_HRBP_STEP_OFFSET } from "../constants/rehireCompliance.constants";

/** Roles allowed to see every step of a rehire-compliance approval chain, including virtual steps. */
const REHIRE_FULL_VISIBILITY_ROLES: ReadonlySet<Role> = new Set([
  Role.GENERAL_HR_MANAGER,
  Role.GM,
  Role.HR_MANAGER,
  Role.SUPER_ADMIN,
]);

interface TimelineTransaction {
  stepOrder: number;
  action: string;
  actedAt: Date | string;
  [key: string]: unknown;
}

/**
 * Strips previous-employment context from a candidate's approval timeline for
 * roles that must not see it — the Current Division Head and Division ER.
 * Every other role sees the timeline unfiltered. Two independent things get
 * stripped:
 *
 * 1. Real steps left over from the previous division's cycle. A rejoin
 *    reuses the same OnboardingForm, so the transaction history mixes the
 *    old division's approvals (same real stepOrder values, older actedAt)
 *    with the new cycle's. Step 0 (DIVISION_ER) is always re-approved fresh
 *    to kick off a rejoin's resubmission — its latest APPROVED transaction
 *    is therefore the current cycle's boundary regardless of how far the new
 *    cycle has progressed (even before the new DIVISION_HEAD step is acted
 *    on). Applies whenever `isRejoin` is true.
 *
 * 2. Virtual-step rows (HRBP of previous division, Previous Division Head,
 *    and the entire GM-HR/GM/HR_MANAGER reopen chain), positioned above
 *    `divisionHeadStepOrder` (the real DIVISION_HEAD step of the current
 *    cycle, snapshotted once that step is approved). Only applies when
 *    `isRehireRestricted` is true — the pre-existing short-tenure-only
 *    rejoin gate (`isHrbpRequired` without `isRehireRestricted`) also uses a
 *    virtual HRBP step but is not, per the current spec, subject to this
 *    part of the restriction.
 */
export function filterTimelineForRole<T extends TimelineTransaction>(
  transactions: T[],
  role: string | undefined,
  divisionHeadStepOrder: number | null | undefined,
  isRehireRestricted: boolean | null | undefined,
  isRejoin: boolean | null | undefined,
): T[] {
  if (
    !role ||
    (!isRejoin && !isRehireRestricted) ||
    REHIRE_FULL_VISIBILITY_ROLES.has(role as Role)
  ) {
    return transactions;
  }

  if (role !== Role.DIVISION_ER && role !== Role.DIVISION_HEAD) {
    return transactions;
  }

  const isVirtualRehireStep = (stepOrder: number) =>
    isRehireRestricted &&
    divisionHeadStepOrder != null &&
    stepOrder >= divisionHeadStepOrder + REJOIN_HRBP_STEP_OFFSET;

  let cycleStartTime: number | null = null;
  if (isRejoin) {
    const cycleStart = transactions
      .filter((t) => t.stepOrder === 0 && t.action === "APPROVED")
      .sort((a, b) => new Date(b.actedAt).getTime() - new Date(a.actedAt).getTime())[0];
    cycleStartTime = cycleStart ? new Date(cycleStart.actedAt).getTime() : null;
  }

  return transactions.filter((t) => {
    if (isVirtualRehireStep(t.stepOrder)) return false;
    if (cycleStartTime != null && new Date(t.actedAt).getTime() < cycleStartTime) {
      return false;
    }
    return true;
  });
}
