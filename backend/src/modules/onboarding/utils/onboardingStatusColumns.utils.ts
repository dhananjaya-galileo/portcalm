// Offer letter status and onboarding status shown as two separate columns on
// the HRBP Local / Expat onboarding table and their Excel export. Both are
// derived here so the table and the export always use the same logic.

export const OFFER_LETTER_STATUSES = [
  "SENT",
  "ACCEPTED",
  "REJECTED",
  "CANCELLED",
] as const;
export type OfferLetterStatus = (typeof OFFER_LETTER_STATUSES)[number];

export const ONBOARDING_PROGRESS_STATUSES = [
  "IN_PROGRESS",
  "JOINED",
  "REJECTED",
  "CANCELLED",
  "ONBOARDED",
] as const;
export type OnboardingProgressStatus =
  (typeof ONBOARDING_PROGRESS_STATUSES)[number];

// Filter value for rows where the offer letter has not been sent yet ("-").
export const OFFER_NOT_SENT = "NOT_SENT";

const CANDIDATE_ROLE = "CANDIDATE";

type StatusSourceForm = {
  status?: string | null;
  candidateType?: string | null;
  // SELF visa immigration health check result (EXPAT only)
  healthCheckResultStatus?: string | null;
  // Division ER marked the candidate as joined (LOCAL only)
  divisionErMarkJoined?: boolean | null;
  currentRole?: string | null;
  transactions: Array<{
    role: string;
    action: string;
    actedAt: Date | string;
  }>;
};

export type OnboardingStatusColumns = {
  offerLetterStatus: OfferLetterStatus | null;
  onboardingStatus: OnboardingProgressStatus | null;
};

/**
 * Offer letter status — from the candidate's own (CANDIDATE role) actions:
 *  - latest action APPROVED → ACCEPTED, REJECTED → REJECTED
 *  - offer reached the candidate but no response, and the form was cancelled
 *    (HRBP cancel/withdraw or the 14-day auto-withdraw) → CANCELLED
 *  - offer reached the candidate, no response yet → SENT
 *  - offer not sent yet → null
 *
 * Onboarding status — GM (final) approval is the source of truth:
 *  - form APPROVED → ONBOARDED
 *  - form REJECTED / CANCELLED (at any stage) → REJECTED / CANCELLED
 *  - LOCAL: Division ER marked as joined, GM not approved yet → JOINED
 *  - still in the workflow (any step, offer accepted or not) → IN_PROGRESS
 *  - EXPAT: the visa workflows have no candidate step, so offer acceptance
 *    is never recorded. Health check passed (SELF result APPROVED)
 *    → ONBOARDED, otherwise → IN_PROGRESS (rejected / cancelled as above)
 */
export function deriveOnboardingStatusColumns(
  form: StatusSourceForm,
): OnboardingStatusColumns {
  const lastCandidateAction = form.transactions
    .filter((t) => t.role === CANDIDATE_ROLE)
    .reduce<StatusSourceForm["transactions"][number] | undefined>(
      (latest, t) =>
        !latest || new Date(t.actedAt) > new Date(latest.actedAt) ? t : latest,
      undefined,
    );

  let offerLetterStatus: OfferLetterStatus | null = null;
  if (lastCandidateAction?.action === "APPROVED") {
    offerLetterStatus = "ACCEPTED";
  } else if (lastCandidateAction?.action === "REJECTED") {
    offerLetterStatus = "REJECTED";
  } else if (lastCandidateAction || form.currentRole === CANDIDATE_ROLE) {
    offerLetterStatus = form.status === "CANCELLED" ? "CANCELLED" : "SENT";
  }

  let onboardingStatus: OnboardingProgressStatus | null = null;
  if (form.status === "REJECTED") {
    onboardingStatus = "REJECTED";
  } else if (form.status === "CANCELLED") {
    onboardingStatus = "CANCELLED";
  } else if (form.candidateType === "EXPAT") {
    if (form.healthCheckResultStatus === "APPROVED") {
      onboardingStatus = "ONBOARDED";
    } else if (form.status) {
      onboardingStatus = "IN_PROGRESS";
    }
  } else if (form.status === "APPROVED") {
    onboardingStatus = "ONBOARDED";
  } else if (form.divisionErMarkJoined) {
    onboardingStatus = "JOINED";
  } else if (form.status) {
    onboardingStatus = "IN_PROGRESS";
  }

  return { offerLetterStatus, onboardingStatus };
}

/** Filter match for a status column; `emptyValue` selects rows showing "-". */
export function matchesStatusColumnFilter(
  value: string | null | undefined,
  filter: string | undefined,
  emptyValue?: string,
): boolean {
  if (!filter || filter === "all") return true;
  if (emptyValue && filter === emptyValue) return !value;
  return value === filter;
}
