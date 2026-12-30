import { Role } from "../../../config/roles";
import { toDayKey } from "./healthCheckReport";

/**
 * Stages of an approval-event request (LE reapply, re-stamp) for the Client
 * Service reports.
 *
 * Flow: the division raises a Candidate/EmployeeEvent → it walks the
 * configurable approval template (REJECTED = sent back to the division,
 * resubmit returns it to PENDING; CANCELLED = withdrawn) → once fully
 * approved the Visa Team batches it (LE work order / PCEC batch) → PCEC
 * (letters generated = submitted, approved = cleared) → DIE → issued.
 */
export const REQUEST_STAGES = [
  "PENDING_DIVISION_HEAD",
  "PENDING_VISA_REVIEW",
  "PENDING_VISA_APPROVAL",
  "PENDING_VISA_HEAD",
  "PENDING_OTHER_APPROVAL",
  "CORRECTION_WITH_DIVISION",
  "PENDING_VISA_TEAM",
  "PENDING_PCEC",
  "PENDING_DIE",
  "COMPLETED",
  "CANCELLED",
] as const;

export type RequestStage = (typeof REQUEST_STAGES)[number];

export const REQUEST_STAGE_LABELS: Record<RequestStage, string> = {
  PENDING_DIVISION_HEAD: "Pending Division Head Approval",
  PENDING_VISA_REVIEW: "Pending Visa Review",
  PENDING_VISA_APPROVAL: "Pending Visa Approval",
  PENDING_VISA_HEAD: "Pending Visa Head",
  PENDING_OTHER_APPROVAL: "Pending Other Approval",
  CORRECTION_WITH_DIVISION: "Correction with Division",
  PENDING_VISA_TEAM: "Pending Visa Team Process",
  PENDING_PCEC: "Pending PCEC",
  PENDING_DIE: "Pending DIE",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

const ROLE_STAGE: Partial<Record<string, RequestStage>> = {
  [Role.DIVISION_HEAD]: "PENDING_DIVISION_HEAD",
  [Role.VISA_REVIEWER]: "PENDING_VISA_REVIEW",
  [Role.POEA_VISA_PROCESSOR]: "PENDING_VISA_REVIEW",
  [Role.VISA_APPROVER]: "PENDING_VISA_APPROVAL",
  [Role.VISA_TEAM_HEAD]: "PENDING_VISA_HEAD",
};

const DAY_MS = 24 * 60 * 60 * 1000;

export interface RequestPipelineInput {
  now: Date;
  event: {
    status: string;
    createdAt: Date;
    pendingRole: string | null;
    lastActionAt: Date | null;
  };
  /** This request's PCEC batch membership (created after the event). */
  pcec: { approved: boolean; lettersGenerated: boolean } | null;
  pcecCleared?: boolean;
  /** This request's DIE batch membership (created after the event). */
  die: { approved: boolean; submitted: boolean } | null;
  /** The end result (e.g. new LE issued, restamp applied) is on record. */
  completed: boolean;
}

export interface RequestPipelineResult {
  stage: RequestStage;
  /** Days since the request last moved; null once completed / cancelled. */
  agingDays: number | null;
}

export function classifyRequest(input: RequestPipelineInput): RequestPipelineResult {
  const { event } = input;
  let stage: RequestStage;

  if (event.status === "CANCELLED") stage = "CANCELLED";
  else if (event.status === "REJECTED") stage = "CORRECTION_WITH_DIVISION";
  else if (event.status === "PENDING" || event.status === "IN_APPROVAL") {
    stage = (event.pendingRole && ROLE_STAGE[event.pendingRole]) || "PENDING_OTHER_APPROVAL";
  } else if (input.completed) stage = "COMPLETED";
  else {
    // Fully approved: Visa Team → PCEC → DIE, with the Visa Team in between.
    const pcecDone = !!input.pcecCleared || !!input.pcec?.approved;
    if (!pcecDone && input.pcec?.lettersGenerated) stage = "PENDING_PCEC";
    else if (input.die && !input.die.approved && input.die.submitted) stage = "PENDING_DIE";
    else stage = "PENDING_VISA_TEAM";
  }

  const open = stage !== "COMPLETED" && stage !== "CANCELLED";
  const lastMovedAt = event.lastActionAt ?? event.createdAt;
  const agingDays = open
    ? Math.max(
        0,
        Math.round(
          (Date.parse(`${toDayKey(input.now)}T00:00:00Z`) -
            Date.parse(`${toDayKey(lastMovedAt)}T00:00:00Z`)) /
            DAY_MS,
        ),
      )
    : null;

  return { stage, agingDays };
}
