import { toDayKey } from "./healthCheckReport";

/**
 * Expat visa cancellation stages for the Client Service "Visa Cancellation &
 * LE Reapply" report.
 *
 * Flow (see VisaCancellationService): an expat EmployeeDiscontinuation is
 * eligible once the GM signs the service letter → Visa Team puts it in a
 * VisaCancellationBatch (PENDING: request letter generated, awaiting GM) →
 * GM approves (APPROVED: signed request goes to DIE) → COMPLETED once DIE
 * confirms. Nothing in the app sets COMPLETED yet, so "confirmed" only fills
 * once the Visa Team starts recording it.
 */
export const VISA_CANCELLATION_STAGES = [
  "TO_BE_CANCELLED",
  "AWAITING_EXIT_SIGN_OFF",
  "WITH_VISA_TEAM",
  "SUBMITTED_TO_DIE",
  "CONFIRMED_BY_DIE",
] as const;

export type VisaCancellationStage = (typeof VISA_CANCELLATION_STAGES)[number];

export const VISA_CANCELLATION_STAGE_LABELS: Record<VisaCancellationStage, string> = {
  TO_BE_CANCELLED: "To Be Cancelled",
  AWAITING_EXIT_SIGN_OFF: "Awaiting Exit Sign-off",
  WITH_VISA_TEAM: "Pending with Visa Team",
  SUBMITTED_TO_DIE: "Submitted to DIE",
  CONFIRMED_BY_DIE: "Confirmed by DIE",
};

const DAY_MS = 24 * 60 * 60 * 1000;

export interface VisaCancellationInput {
  now: Date;
  createdAt: Date;
  serviceLetterSignedAt: Date | null;
  isServiceLetterSigned: boolean;
  batch: { status: string; createdAt: Date; gmApprovedAt: Date | null } | null;
}

export interface VisaCancellationResult {
  stages: VisaCancellationStage[];
  /** Days since it last moved; null once confirmed by DIE. */
  agingDays: number | null;
}

export function classifyVisaCancellation(input: VisaCancellationInput): VisaCancellationResult {
  const { batch } = input;
  let stage: VisaCancellationStage;
  let lastMovedAt: Date;

  if (batch?.status === "COMPLETED") {
    stage = "CONFIRMED_BY_DIE";
    lastMovedAt = batch.gmApprovedAt ?? batch.createdAt;
  } else if (batch?.status === "APPROVED") {
    stage = "SUBMITTED_TO_DIE";
    lastMovedAt = batch.gmApprovedAt ?? batch.createdAt;
  } else if (batch) {
    stage = "WITH_VISA_TEAM";
    lastMovedAt = batch.createdAt;
  } else if (input.isServiceLetterSigned) {
    // Eligible and waiting for the Visa Team to batch it.
    stage = "WITH_VISA_TEAM";
    lastMovedAt = input.serviceLetterSignedAt ?? input.createdAt;
  } else {
    stage = "AWAITING_EXIT_SIGN_OFF";
    lastMovedAt = input.createdAt;
  }

  const confirmed = stage === "CONFIRMED_BY_DIE";
  const stages: VisaCancellationStage[] = confirmed ? [stage] : ["TO_BE_CANCELLED", stage];
  const agingDays = confirmed
    ? null
    : Math.max(
        0,
        Math.round(
          (Date.parse(`${toDayKey(input.now)}T00:00:00Z`) -
            Date.parse(`${toDayKey(lastMovedAt)}T00:00:00Z`)) /
            DAY_MS,
        ),
      );

  return { stages, agingDays };
}
