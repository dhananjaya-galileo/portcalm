import { Role } from "../../../config/roles";

/**
 * Cancelled / rejected items for the Client Service "Cancelled / Rejected"
 * report, grouped by who stopped them.
 *
 * Sources: onboarding forms set REJECTED / CANCELLED (the actor role and
 * comment are on the closing ApprovalTransaction), WO confirmations (PCEC
 * cover letters) rejected by the division, and LE reapply / re-stamp /
 * renewal requests cancelled outright.
 *
 * The system has no reject action for PCEC or DIE themselves — those buckets
 * only fill if such an action is added later (its role maps here).
 */
export const CANCELLATION_BUCKETS = [
  "BY_DIVISION",
  "BY_VISA_TEAM",
  "BY_PCEC",
  "BY_DIE",
  "BY_HR_MANAGEMENT",
  "BY_CANDIDATE",
  "BY_SYSTEM",
] as const;
export type CancellationBucket = (typeof CANCELLATION_BUCKETS)[number];

export const CANCELLATION_BUCKET_LABELS: Record<CancellationBucket, string> = {
  BY_DIVISION: "By Division",
  BY_VISA_TEAM: "By Visa Team",
  BY_PCEC: "By PCEC",
  BY_DIE: "By DIE",
  BY_HR_MANAGEMENT: "By HR / Management",
  BY_CANDIDATE: "By Candidate",
  BY_SYSTEM: "Auto (System)",
};

export const CANCELLATION_OUTCOMES = ["REJECTED", "CANCELLED", "WITHDRAWN"] as const;
export type CancellationOutcome = (typeof CANCELLATION_OUTCOMES)[number];

export const CANCELLATION_SOURCES = [
  "ONBOARDING",
  "WO_CONFIRMATION",
  "LE_REAPPLY",
  "RESTAMPING",
  "RENEWAL",
] as const;
export type CancellationSource = (typeof CANCELLATION_SOURCES)[number];

export const CANCELLATION_SOURCE_LABELS: Record<CancellationSource, string> = {
  ONBOARDING: "Visa / Onboarding Application",
  WO_CONFIRMATION: "LE / EV Work Order",
  LE_REAPPLY: "LE Reapply",
  RESTAMPING: "Re-stamp",
  RENEWAL: "RV Renewal",
};

const ROLE_BUCKET: Partial<Record<string, CancellationBucket>> = {
  [Role.DIVISION_ER]: "BY_DIVISION",
  [Role.DIVISION_HEAD]: "BY_DIVISION",
  [Role.VISA_REVIEWER]: "BY_VISA_TEAM",
  [Role.VISA_APPROVER]: "BY_VISA_TEAM",
  [Role.VISA_TEAM_HEAD]: "BY_VISA_TEAM",
  [Role.VISA_TEAM]: "BY_VISA_TEAM",
  [Role.POEA_VISA_PROCESSOR]: "BY_VISA_TEAM",
  CANDIDATE: "BY_CANDIDATE",
  SYSTEM: "BY_SYSTEM",
  PCEC: "BY_PCEC",
  DIE: "BY_DIE",
};

/** Which group an acting role belongs to; unknown roles are HR / management. */
export function bucketForRole(role: string | null | undefined): CancellationBucket {
  if (!role) return "BY_SYSTEM";
  return ROLE_BUCKET[role] ?? "BY_HR_MANAGEMENT";
}

/** Candidate withdrawals are recorded as "[Withdrawn] reason" on a CANCELLED action. */
export function outcomeFor(action: string, comment: string | null): CancellationOutcome {
  if (action === "CANCELLED") {
    return comment?.startsWith("[Withdrawn]") ? "WITHDRAWN" : "CANCELLED";
  }
  return "REJECTED";
}
