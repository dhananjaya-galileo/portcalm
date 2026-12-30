import { toDayKey } from "./healthCheckReport";

/**
 * RV application stages for the Client Service "RV Applications" report.
 *
 * Flow (see RvWorkOrderService / VisaTeamService): after passport
 * acknowledgement the employee lands in an RV batch (application submitted,
 * Visa Team prepares it) → an RV request batch is generated with the DIE
 * request letter, which is then approved / signed and goes to DIE → Visa Team
 * records the RV stamp + issued date. The passport is handed over to the Visa
 * Team at acknowledgement and marked collected when returned.
 *
 * Note: Employee.isRvIssued flips to true when the request letter is
 * *generated*, not when DIE issues the visa, so it is not used as "issued".
 */
export const RV_APPLICATION_STAGES = [
  "SUBMITTED",
  "WITH_VISA_TEAM",
  "WITH_DIE",
  "ISSUED",
  "PASSPORT_WITH_VISA_TEAM",
] as const;

export type RvApplicationStage = (typeof RV_APPLICATION_STAGES)[number];

export const RV_APPLICATION_STAGE_LABELS: Record<RvApplicationStage, string> = {
  SUBMITTED: "Submitted",
  WITH_VISA_TEAM: "Pending with Visa Team",
  WITH_DIE: "Pending with DIE",
  ISSUED: "RV Issued",
  PASSPORT_WITH_VISA_TEAM: "Passport with Visa Team",
};

export const RV_APPLICATION_TYPES = ["NEW", "RENEWAL", "DEPENDENT"] as const;
export type RvApplicationType = (typeof RV_APPLICATION_TYPES)[number];

export const RV_APPLICATION_TYPE_LABELS: Record<RvApplicationType, string> = {
  NEW: "New",
  RENEWAL: "Renewal",
  DEPENDENT: "Dependent",
};

const DAY_MS = 24 * 60 * 60 * 1000;

export interface RvApplicationInput {
  isDependent: boolean;
  purpose: "ONBOARDING" | "RENEWAL";
  submittedAt: Date;
  requestBatch: { status: string } | null;
  /** DIE request letter for this cycle approved / signed → sent to DIE. */
  letterApproved: boolean;
  issuedDate: Date | null;
  hasRvStamp: boolean;
  passportHandedOver: boolean;
  passportCollected: boolean;
  now: Date;
}

export interface RvApplicationResult {
  stages: RvApplicationStage[];
  type: RvApplicationType;
  /** Days since submission while not yet issued; null once issued. */
  agingDays: number | null;
}

export function classifyRvApplication(input: RvApplicationInput): RvApplicationResult {
  const stages: RvApplicationStage[] = ["SUBMITTED"];

  // Only an RV with a recorded issued date counts as issued. A stamp upload or
  // a closed request batch without the date stays with DIE until it is entered.
  const issued = !!input.issuedDate;
  const sentToDie =
    !!input.requestBatch &&
    (input.letterApproved || input.hasRvStamp || input.requestBatch.status === "CLOSED");

  if (issued) stages.push("ISSUED");
  else if (sentToDie) stages.push("WITH_DIE");
  else stages.push("WITH_VISA_TEAM");

  if (input.passportHandedOver && !input.passportCollected) {
    stages.push("PASSPORT_WITH_VISA_TEAM");
  }

  const agingDays = issued
    ? null
    : Math.max(
        0,
        Math.round(
          (Date.parse(`${toDayKey(input.now)}T00:00:00Z`) -
            Date.parse(`${toDayKey(input.submittedAt)}T00:00:00Z`)) /
            DAY_MS,
        ),
      );

  return {
    stages,
    type: input.isDependent ? "DEPENDENT" : input.purpose === "RENEWAL" ? "RENEWAL" : "NEW",
    agingDays,
  };
}
