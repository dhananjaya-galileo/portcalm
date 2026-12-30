import { parseAgreementValidityYears } from "../config/contractPeriod.config";
import { daysUntil } from "./otherRequestsReport";

/**
 * Division-level reports for Client Service (requirement section 9):
 * division agreement expiry and billing sign-off.
 */
export const DIVISION_LEVEL_TABS = ["agreements", "billing"] as const;
export type DivisionLevelTab = (typeof DIVISION_LEVEL_TABS)[number];

// ---- Agreement expiry ----
/** Alert points before expiry, in weeks (12 / 8 / 6). */
export const AGREEMENT_ALERT_WEEKS = [12, 8, 6] as const;

export const AGREEMENT_STAGES = [
  "EXPIRED",
  "WITHIN_6_WEEKS",
  "WITHIN_8_WEEKS",
  "WITHIN_12_WEEKS",
  "ACTIVE",
  "NOT_SET",
] as const;
export type AgreementStage = (typeof AGREEMENT_STAGES)[number];

export const AGREEMENT_STAGE_LABELS: Record<AgreementStage, string> = {
  EXPIRED: "Agreement Expired",
  WITHIN_6_WEEKS: "Expiring ≤ 6 Weeks",
  WITHIN_8_WEEKS: "Expiring in 6–8 Weeks",
  WITHIN_12_WEEKS: "Expiring in 8–12 Weeks",
  ACTIVE: "Active (> 12 Weeks)",
  NOT_SET: "Agreement Dates Not Set",
};

/**
 * Agreement expiry = signed date + validity period (whole years, 1–4, the
 * same format the contract-period rules parse). Null when either is missing.
 */
export function agreementExpiryDate(
  signedDate: Date | null,
  validityPeriod: string | null,
): Date | null {
  const years = parseAgreementValidityYears(validityPeriod);
  if (!signedDate || !years) return null;
  const expiry = new Date(signedDate);
  expiry.setFullYear(expiry.getFullYear() + years);
  return expiry;
}

export function classifyAgreement(now: Date, expiry: Date | null) {
  if (!expiry) return { stage: "NOT_SET" as AgreementStage, daysLeft: null };
  const daysLeft = daysUntil(now, expiry);
  const stage: AgreementStage =
    daysLeft < 0
      ? "EXPIRED"
      : daysLeft <= 6 * 7
        ? "WITHIN_6_WEEKS"
        : daysLeft <= 8 * 7
          ? "WITHIN_8_WEEKS"
          : daysLeft <= 12 * 7
            ? "WITHIN_12_WEEKS"
            : "ACTIVE";
  return { stage, daysLeft };
}

// ---- Billing sign-off ----
export const BILLING_STAGES = [
  "PENDING_SIGN_OFF",
  "NOT_SUBMITTED",
  "SIGNED_OFF",
  "REJECTED",
] as const;
export type BillingStage = (typeof BILLING_STAGES)[number];

export const BILLING_STAGE_LABELS: Record<BillingStage, string> = {
  PENDING_SIGN_OFF: "Sign-off Pending",
  NOT_SUBMITTED: "Not Yet Submitted",
  SIGNED_OFF: "Signed Off",
  REJECTED: "Rejected",
};

export const BILLING_CATEGORY_LABELS: Record<string, string> = {
  LEP: "Landing Endorsement Processing",
  RVP: "Resident Visa Processing",
  ONB: "Onboarding Processing Fee",
  HRM: "HR Management Fee",
  HR_REVENUE: "HR Revenue",
  VISA_REVENUE: "Visa Revenue",
};

/** Mirrors BillingService: SUBMITTED waits on the first step, IN_PROGRESS on currentStepOrder. */
export function classifyBillingReport(status: string): BillingStage {
  if (status === "APPROVED") return "SIGNED_OFF";
  if (status === "REJECTED") return "REJECTED";
  if (status === "SUBMITTED" || status === "IN_PROGRESS") return "PENDING_SIGN_OFF";
  return "NOT_SUBMITTED";
}

export const DIVISION_LEVEL_TAB_STAGES: Record<
  DivisionLevelTab,
  { keys: readonly string[]; labels: Record<string, string> }
> = {
  agreements: { keys: AGREEMENT_STAGES, labels: AGREEMENT_STAGE_LABELS },
  billing: { keys: BILLING_STAGES, labels: BILLING_STAGE_LABELS },
};
