import { Role } from "../../../config/roles";
import { toDayKey } from "./healthCheckReport";

/**
 * RV renewal stages for the Client Service "Renewals" report.
 *
 * Flow (see ExtendRvService): Division submits a RENEWAL EmployeeEvent → it
 * walks the configurable RENEWAL approval template (REJECTED = sent back to
 * the division, resubmit puts it back to PENDING) → on final approval the
 * employee joins a RENEWAL PCEC batch (letters generated = submitted to PCEC,
 * APPROVED = cleared) → DIE → HCU / RV with the Visa Team → new RV issued.
 *
 * On submission the old RV is archived to previousResidenceVisas and the
 * current issued date / number are cleared, so while a renewal is in flight
 * the RV that is actually expiring is the latest archived one.
 */
export const RENEWAL_STAGES = [
  "RV_EXPIRED",
  "RV_EXPIRING",
  "PENDING_DIVISION_SUBMIT",
  "PENDING_DIVISION_HEAD",
  "PENDING_VISA_REVIEW",
  "PENDING_VISA_APPROVAL",
  "PENDING_VISA_HEAD",
  "PENDING_OTHER_APPROVAL",
  "CORRECTION_WITH_DIVISION",
  "PENDING_VISA_TEAM",
  "PENDING_PCEC",
  "PENDING_DIE",
  "RENEWED",
] as const;

export type RenewalStage = (typeof RENEWAL_STAGES)[number];

export const RENEWAL_STAGE_LABELS: Record<RenewalStage, string> = {
  RV_EXPIRED: "RV Expired",
  RV_EXPIRING: "RV Expiring",
  PENDING_DIVISION_SUBMIT: "Pending Division Submission",
  PENDING_DIVISION_HEAD: "Pending Division Head Approval",
  PENDING_VISA_REVIEW: "Pending Visa Review",
  PENDING_VISA_APPROVAL: "Pending Visa Approval",
  PENDING_VISA_HEAD: "Pending Visa Head",
  PENDING_OTHER_APPROVAL: "Pending Other Approval",
  CORRECTION_WITH_DIVISION: "Correction with Division",
  PENDING_VISA_TEAM: "Pending Visa Team Process",
  PENDING_PCEC: "Pending PCEC",
  PENDING_DIE: "Pending DIE",
  RENEWED: "Renewed",
};

/** Same 6-week window ExtendRvService uses for renewal eligibility. */
export const RENEWAL_ELIGIBILITY_DAYS = 42;

const ROLE_STAGE: Partial<Record<string, RenewalStage>> = {
  [Role.DIVISION_HEAD]: "PENDING_DIVISION_HEAD",
  [Role.VISA_REVIEWER]: "PENDING_VISA_REVIEW",
  [Role.VISA_APPROVER]: "PENDING_VISA_APPROVAL",
  [Role.VISA_TEAM_HEAD]: "PENDING_VISA_HEAD",
};

const DAY_MS = 24 * 60 * 60 * 1000;

function dayDiff(fromKey: string, toKey: string) {
  return Math.round(
    (Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)) / DAY_MS,
  );
}

export interface RenewalInput {
  now: Date;
  expiryWindowDays: number;
  /** Days ahead a contract end makes a renewal due; defaults to RENEWAL_ELIGIBILITY_DAYS. */
  contractWindowDays?: number;
  /**
   * A completed renewal stops counting as "Renewed" once the new RV or contract
   * is due again, so the employee is due for the next cycle. Off = renewed until
   * a new request is raised.
   */
  reopenRenewedWhenDue?: boolean;
  currentRv: { expiryDate: Date | null; issuedDate: Date | null };
  archivedExpiryDate: Date | null;
  contractEndDate: Date | null;
  event: {
    status: string;
    createdAt: Date;
    pendingRole: string | null;
    lastActionAt: Date | null;
  } | null;
  /** This cycle's RENEWAL PCEC batch membership (created after the event). */
  pcec: { approved: boolean; lettersGenerated: boolean } | null;
  pcecCleared: boolean;
  /** This cycle's DIE batch membership (created after the event). */
  die: { approved: boolean; submitted: boolean } | null;
}

export interface RenewalResult {
  stages: RenewalStage[];
  inProgress: boolean;
  rvExpiryDate: Date | null;
  /** Negative once expired. */
  daysToExpiry: number | null;
  /** Days since the renewal last moved; null when no renewal is in flight. */
  agingDays: number | null;
}

/**
 * Approved and the new RV has been issued since the request was raised.
 * Compared by calendar day: the issued date is date-only (midnight), so an RV
 * issued the same day as the request would otherwise look older than it.
 */
function isRenewalCompleted(
  event: { status: string; createdAt: Date },
  rvIssuedDate: Date | null,
) {
  return (
    event.status === "APPROVED" &&
    !!rvIssuedDate &&
    toDayKey(rvIssuedDate) >= toDayKey(event.createdAt)
  );
}

/**
 * Whether the latest renewal request is still running: awaiting approval, sent
 * back for correction, or approved with the new RV not issued yet. Shared by
 * the tracker and the RV extension request so both block the same employees.
 */
export function isRenewalInProgress(
  event: { status: string; createdAt: Date } | null,
  rvIssuedDate: Date | null,
) {
  return (
    !!event &&
    !isRenewalCompleted(event, rvIssuedDate) &&
    ["PENDING", "IN_APPROVAL", "REJECTED", "APPROVED"].includes(event.status)
  );
}

export function classifyRenewal(input: RenewalInput): RenewalResult {
  const stages: RenewalStage[] = [];
  const todayKey = toDayKey(input.now);
  const { event } = input;

  const completed = !!event && isRenewalCompleted(event, input.currentRv.issuedDate);
  const inProgress = isRenewalInProgress(event, input.currentRv.issuedDate);

  const rvExpiryDate = inProgress
    ? (input.archivedExpiryDate ?? input.currentRv.expiryDate)
    : input.currentRv.expiryDate;
  const daysToExpiry = rvExpiryDate ? dayDiff(todayKey, toDayKey(rvExpiryDate)) : null;

  if (daysToExpiry !== null) {
    if (daysToExpiry < 0) stages.push("RV_EXPIRED");
    else if (daysToExpiry <= input.expiryWindowDays) stages.push("RV_EXPIRING");
  }

  const contractDays = input.contractEndDate
    ? dayDiff(todayKey, toDayKey(input.contractEndDate))
    : null;
  const contractDue =
    contractDays !== null && contractDays >= 0 && contractDays <= (input.contractWindowDays ?? RENEWAL_ELIGIBILITY_DAYS);
  const rvDue = daysToExpiry !== null && daysToExpiry <= input.expiryWindowDays;
  const renewed = completed && !(input.reopenRenewedWhenDue && (rvDue || contractDue));

  if (renewed) stages.push("RENEWED");

  if (!inProgress) {
    // A renewal that just completed has a fresh RV; don't ask for another.
    if (!renewed && (rvDue || contractDue)) stages.push("PENDING_DIVISION_SUBMIT");
    return { stages, inProgress, rvExpiryDate, daysToExpiry, agingDays: null };
  }

  if (event!.status === "REJECTED") {
    stages.push("CORRECTION_WITH_DIVISION");
  } else if (event!.status === "PENDING" || event!.status === "IN_APPROVAL") {
    stages.push(
      (event!.pendingRole && ROLE_STAGE[event!.pendingRole]) || "PENDING_OTHER_APPROVAL",
    );
  } else {
    // Fully approved: PCEC → DIE → HCU / RV, with the Visa Team in between.
    const pcecDone = input.pcecCleared || !!input.pcec?.approved;
    if (!pcecDone && input.pcec?.lettersGenerated) stages.push("PENDING_PCEC");
    else if (pcecDone && input.die && !input.die.approved && input.die.submitted)
      stages.push("PENDING_DIE");
    else stages.push("PENDING_VISA_TEAM");
  }

  const lastMovedAt = event!.lastActionAt ?? event!.createdAt;
  const agingDays = Math.max(0, dayDiff(toDayKey(lastMovedAt), todayKey));

  return { stages, inProgress, rvExpiryDate, daysToExpiry, agingDays };
}
