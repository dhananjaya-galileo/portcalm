import { toDayKey } from "./healthCheckReport";
import { REQUEST_STAGE_LABELS, REQUEST_STAGES } from "./requestPipeline";

/**
 * Stage definitions for the Client Service "Other Requests" report tabs
 * (section 8): re-stamp, resignation / termination, offer funnel, passport
 * expiry, and other requests (official letters, internal transfers).
 */

export const OTHER_REQUEST_TABS = [
  "local",
  "restamp",
  "exits",
  "offers",
  "passports",
  "requests",
] as const;
export type OtherRequestTab = (typeof OTHER_REQUEST_TABS)[number];

// ---- Re-stamp: the shared approval → Visa Team → PCEC → DIE pipeline ----
export const RESTAMP_STAGES = REQUEST_STAGES;
export const RESTAMP_STAGE_LABELS = { ...REQUEST_STAGE_LABELS, COMPLETED: "Re-stamped" };

// ---- Resignation / termination ----
export const EXIT_STAGES = [
  "RESIGNATION",
  "TERMINATION",
  "PENDING_DIVISION_ER",
  "PENDING_SUPERVISOR",
  "PENDING_DIVISION_HEAD",
  "EXIT_CHECKLIST",
  "PENDING_GM_SIGN_OFF",
  "READY_TO_FINALIZE",
  "COMPLETED",
  "REJECTED_WITHDRAWN",
] as const;
export type ExitStage = (typeof EXIT_STAGES)[number];

export const EXIT_STAGE_LABELS: Record<ExitStage, string> = {
  RESIGNATION: "Resignations",
  TERMINATION: "Terminations",
  PENDING_DIVISION_ER: "Pending Division ER",
  PENDING_SUPERVISOR: "Pending Supervisor",
  PENDING_DIVISION_HEAD: "Pending Division Head",
  EXIT_CHECKLIST: "Exit Checklist",
  PENDING_GM_SIGN_OFF: "Pending GM Sign-off",
  READY_TO_FINALIZE: "Ready to Finalize",
  COMPLETED: "Exit Completed",
  REJECTED_WITHDRAWN: "Rejected / Withdrawn",
};

const RESIGNATION_STATUS_STAGE: Record<string, ExitStage> = {
  PENDING_DIVISION_ER: "PENDING_DIVISION_ER",
  PENDING_SUPERVISOR_APPROVAL: "PENDING_SUPERVISOR",
  PENDING_DIVISION_HEAD_APPROVAL: "PENDING_DIVISION_HEAD",
  // Approved resignations move into the exit process once the discontinuation exists.
  APPROVED: "EXIT_CHECKLIST",
  REJECTED: "REJECTED_WITHDRAWN",
  WITHDRAWN: "REJECTED_WITHDRAWN",
};

const DISCONTINUATION_STATUS_STAGE: Record<string, ExitStage> = {
  PENDING_CHECKLIST: "EXIT_CHECKLIST",
  PENDING_GM_SIGN_OFF: "PENDING_GM_SIGN_OFF",
  READY_FOR_FINALIZE: "READY_TO_FINALIZE",
  COMPLETED: "COMPLETED",
};

export function classifyExit(input: {
  isResignation: boolean;
  resignationStatus: string | null;
  discontinuationStatus: string | null;
}): ExitStage[] {
  const stage = input.discontinuationStatus
    ? DISCONTINUATION_STATUS_STAGE[input.discontinuationStatus]
    : input.resignationStatus
      ? RESIGNATION_STATUS_STAGE[input.resignationStatus]
      : undefined;
  return [input.isResignation ? "RESIGNATION" : "TERMINATION", ...(stage ? [stage] : [])];
}

export function isOpenExit(stages: ExitStage[]) {
  return !stages.includes("COMPLETED") && !stages.includes("REJECTED_WITHDRAWN");
}

// ---- Offer funnel ----
export const OFFER_STAGES = [
  "OFFER_ISSUED",
  "AWAITING_RESPONSE",
  "OFFER_ACCEPTED",
  "OFFER_DECLINED",
  "ONBOARDED",
] as const;
export type OfferStage = (typeof OFFER_STAGES)[number];

export const OFFER_STAGE_LABELS: Record<OfferStage, string> = {
  OFFER_ISSUED: "Offer Issued",
  AWAITING_RESPONSE: "Awaiting Candidate Response",
  OFFER_ACCEPTED: "Offer Accepted",
  OFFER_DECLINED: "Offer Declined",
  ONBOARDED: "Onboarded",
};

export interface OfferInput {
  formStatus: string;
  currentStepOrder: number;
  /** Step order of the CANDIDATE step in this form's workflow; null if none. */
  candidateStepOrder: number | null;
  /** Newest first. */
  transactions: { role: string; action: string; stepOrder: number; actedAt: Date }[];
  onboardedAt: Date | null;
}

export interface OfferResult {
  stages: OfferStage[];
  issuedAt: Date | null;
  respondedAt: Date | null;
}

/**
 * Offer is issued once the form reaches the CANDIDATE step; the candidate's
 * APPROVED / REJECTED at that step is accept / decline (auto-withdraw on no
 * response is recorded as a CANDIDATE rejection too). An employee record
 * means onboarded.
 */
export function classifyOffer(input: OfferInput): OfferResult {
  const candidateTx = input.transactions.filter(
    (t) => t.role === "CANDIDATE" && (t.action === "APPROVED" || t.action === "REJECTED"),
  );
  const response = candidateTx[0];
  const onboarded = !!input.onboardedAt;

  const reachedCandidateStep =
    input.candidateStepOrder !== null &&
    (input.currentStepOrder >= input.candidateStepOrder || input.formStatus === "APPROVED");
  const issued = onboarded || !!response || reachedCandidateStep;

  if (!issued) return { stages: [], issuedAt: null, respondedAt: null };

  // The approval that moved the form onto the candidate step is the issue date.
  const issuingTx =
    input.candidateStepOrder !== null
      ? input.transactions.find(
          (t) => t.stepOrder === input.candidateStepOrder! - 1 && t.action === "APPROVED",
        )
      : undefined;

  const stages: OfferStage[] = ["OFFER_ISSUED"];
  const accepted = onboarded || response?.action === "APPROVED";
  if (accepted) stages.push("OFFER_ACCEPTED");
  else if (response?.action === "REJECTED") stages.push("OFFER_DECLINED");
  else stages.push("AWAITING_RESPONSE");
  if (onboarded) stages.push("ONBOARDED");

  return {
    stages,
    issuedAt: issuingTx?.actedAt ?? response?.actedAt ?? input.onboardedAt,
    respondedAt: response?.actedAt ?? null,
  };
}

// ---- Passport expiry ----
export const PASSPORT_STAGES = ["EXPIRED", "EXPIRING", "SELF", "DEPENDENT"] as const;
export type PassportStage = (typeof PASSPORT_STAGES)[number];

export const PASSPORT_STAGE_LABELS: Record<PassportStage, string> = {
  EXPIRED: "Passport Expired",
  EXPIRING: "Passport Expiring",
  SELF: "Staff",
  DEPENDENT: "Dependents",
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function daysUntil(now: Date, date: Date) {
  return Math.round(
    (Date.parse(`${toDayKey(date)}T00:00:00Z`) - Date.parse(`${toDayKey(now)}T00:00:00Z`)) /
      DAY_MS,
  );
}

// ---- Other requests: official letters + internal transfers ----
export const OTHER_REQUEST_STAGES = [
  "LETTER",
  "TRANSFER",
  "LETTER_PENDING_GENERATION",
  "LETTER_PENDING_APPROVAL",
  "LETTER_COMPLETED",
  "TRANSFER_IN_APPROVAL",
  "TRANSFER_LETTER",
  "TRANSFER_MOVE",
  "TRANSFER_COMPLETED",
  "TRANSFER_REJECTED",
] as const;
export type OtherRequestStage = (typeof OTHER_REQUEST_STAGES)[number];

export const OTHER_REQUEST_STAGE_LABELS: Record<OtherRequestStage, string> = {
  LETTER: "Official Letters",
  TRANSFER: "Internal Transfers",
  LETTER_PENDING_GENERATION: "Letter Pending Generation",
  LETTER_PENDING_APPROVAL: "Letter Pending Approval",
  LETTER_COMPLETED: "Letter Issued",
  TRANSFER_IN_APPROVAL: "Transfer In Approval",
  TRANSFER_LETTER: "Transfer Letter Pending",
  TRANSFER_MOVE: "Move-out / Move-in",
  TRANSFER_COMPLETED: "Transfer Completed",
  TRANSFER_REJECTED: "Transfer Rejected / Cancelled",
};

export function classifyLetter(status: string): OtherRequestStage[] {
  // Closed without a letter (rejected or cancelled): counted under Official Letters only, never as pending
  if (status === "REJECTED" || status === "CANCELLED") return ["LETTER"];
  if (status === "COMPLETED") return ["LETTER", "LETTER_COMPLETED"];
  if (status === "PENDING_GENERATION") return ["LETTER", "LETTER_PENDING_GENERATION"];
  return ["LETTER", "LETTER_PENDING_APPROVAL"];
}

export function classifyTransfer(status: string, stage: string): OtherRequestStage[] {
  if (status === "REJECTED" || status === "CANCELLED") return ["TRANSFER", "TRANSFER_REJECTED"];
  if (stage === "COMPLETED") return ["TRANSFER", "TRANSFER_COMPLETED"];
  if (stage === "APPROVAL_CHAIN") return ["TRANSFER", "TRANSFER_IN_APPROVAL"];
  if (stage === "AWAITING_LETTER_GENERATION" || stage === "AWAITING_FINAL_APPROVAL")
    return ["TRANSFER", "TRANSFER_LETTER"];
  return ["TRANSFER", "TRANSFER_MOVE"];
}

// ---- Local onboarding (new local requirement) ----
export const LOCAL_ONBOARDING_STAGES = [
  "PENDING_DIVISION_HEAD",
  "PENDING_ONBOARDING_TEAM",
  "PENDING_SM_HR_GM",
  "CORRECTION_WITH_DIVISION",
  "PENDING_CANDIDATE",
  "ONBOARDING_COMPLETE",
] as const;
export type LocalOnboardingStage = (typeof LOCAL_ONBOARDING_STAGES)[number];

export const LOCAL_ONBOARDING_STAGE_LABELS: Record<LocalOnboardingStage, string> = {
  PENDING_DIVISION_HEAD: "Pending Division Head (after ER)",
  PENDING_ONBOARDING_TEAM: "Pending Onboarding Team",
  PENDING_SM_HR_GM: "Pending SM HR / GM",
  CORRECTION_WITH_DIVISION: "Correction with Division",
  PENDING_CANDIDATE: "Offer with Candidate",
  ONBOARDING_COMPLETE: "Onboarding Complete",
};

const LOCAL_ROLE_STAGE: Record<string, LocalOnboardingStage> = {
  DIVISION_HEAD: "PENDING_DIVISION_HEAD",
  ONBOARDING_REVIEWER: "PENDING_ONBOARDING_TEAM",
  ONBOARDING_APPROVER: "PENDING_ONBOARDING_TEAM",
  HRBP: "PENDING_ONBOARDING_TEAM",
  SENIOR_MANAGER_HR: "PENDING_SM_HR_GM",
  GM: "PENDING_SM_HR_GM",
  CEO: "PENDING_SM_HR_GM",
  CANDIDATE: "PENDING_CANDIDATE",
};

const DIVISION_ROLES = ["DIVISION_ER", "DIVISION_HEAD"];

/**
 * Local onboarding form → stage. A correction is a form sent back to the
 * division by an upstream role (Onboarding Team / SM HR / GM …) that the
 * division hasn't resubmitted — it drops off as soon as they do. Forms still
 * with Division ER and never returned are drafts, not yet submitted.
 */
export function classifyLocalOnboarding(input: {
  status: string;
  currentRole: string | null;
  /** Newest first. */
  transactions: { role: string; action: string; comment: string | null; actedAt: Date }[];
}): {
  stage: LocalOnboardingStage | null;
  correction: { reason: string | null; returnedByRole: string } | null;
} {
  if (input.status === "APPROVED") return { stage: "ONBOARDING_COMPLETE", correction: null };
  if (input.status !== "PENDING" && input.status !== "IN_PROGRESS") {
    return { stage: null, correction: null };
  }

  if (input.currentRole && DIVISION_ROLES.includes(input.currentRole)) {
    const last = input.transactions.find((t) => t.action !== "PENDING");
    if (last?.action === "RETURNED" && !DIVISION_ROLES.includes(last.role)) {
      return {
        stage: "CORRECTION_WITH_DIVISION",
        correction: { reason: last.comment, returnedByRole: last.role },
      };
    }
  }

  const stage = input.currentRole ? (LOCAL_ROLE_STAGE[input.currentRole] ?? null) : null;
  return { stage, correction: null };
}

/** Stage keys + labels per tab, returned with each report so the UI stays in sync. */
export const OTHER_REQUEST_TAB_STAGES: Record<
  OtherRequestTab,
  { keys: readonly string[]; labels: Record<string, string> }
> = {
  restamp: { keys: RESTAMP_STAGES, labels: RESTAMP_STAGE_LABELS },
  exits: { keys: EXIT_STAGES, labels: EXIT_STAGE_LABELS },
  offers: { keys: OFFER_STAGES, labels: OFFER_STAGE_LABELS },
  passports: { keys: PASSPORT_STAGES, labels: PASSPORT_STAGE_LABELS },
  requests: { keys: OTHER_REQUEST_STAGES, labels: OTHER_REQUEST_STAGE_LABELS },
  local: { keys: LOCAL_ONBOARDING_STAGES, labels: LOCAL_ONBOARDING_STAGE_LABELS },
};
