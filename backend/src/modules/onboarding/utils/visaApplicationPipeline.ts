import { Role } from "../../../config/roles";
import { EventStatus } from "../../../../prisma/generated/prisma/enums";

/**
 * Stages of a new (onboarding) visa application as reported on the Client
 * Service "New Visa Applications" page. A candidate can sit in more than one
 * stage at once (e.g. waiting at Visa Review while the Police Clearance letter
 * is still outstanding), so stages are flags rather than a single status.
 */
export const VISA_APPLICATION_STAGES = [
  "PENDING_DIVISION_HEAD",
  "PENDING_VISA_REVIEW",
  "PENDING_VISA_APPROVAL",
  "PENDING_VISA_HEAD",
  "PENDING_MANAGEMENT",
  "CORRECTION_WITH_DIVISION",
  "PENDING_PC_LETTER",
  "PENDING_PCEC",
  "PENDING_WO_CONFIRMATION",
  "WO_APPROVED",
  "WO_ON_HOLD",
  "WO_CANCELLED",
  "PENDING_DIE",
  "NOT_ISSUED_WITH_DIE",
  "LE_ISSUED",
  "EV_ISSUED",
  "LE_EXPIRING",
  "EV_EXPIRING",
  "LE_EXPIRED",
  "EV_EXPIRED",
  // Dependant onboarding (spouse / children added to an existing employee)
  // runs its own approval workflow — see classifyDependantApplication.
  "DEPENDANT_PENDING_DIVISION_HEAD",
  "DEPENDANT_PENDING_VISA_REVIEW",
  "DEPENDANT_PENDING_VISA_APPROVAL",
  "DEPENDANT_PENDING_VISA_HEAD",
  "DEPENDANT_PENDING_MANAGEMENT",
  "DEPENDANT_CORRECTION_WITH_DIVISION",
] as const;

export type VisaApplicationStage = (typeof VISA_APPLICATION_STAGES)[number];

/**
 * The PCEC and DIE stages are worked in batches typed CANDIDATE / DEPENDANT /
 * EMPLOYEE (PcecBatchType, DieBatchType). Their views get one tab per type:
 * new candidates, dependants of existing employees, and existing employees
 * (RV renewal / restamping).
 */
export const BATCHED_STAGES = ["PENDING_PCEC", "PENDING_DIE"] as const;
export type BatchedStage = (typeof BATCHED_STAGES)[number];

export const BATCH_TYPES = ["CANDIDATE", "DEPENDANT", "EMPLOYEE"] as const;
export type BatchKind = (typeof BATCH_TYPES)[number];

export const BATCH_TYPE_LABELS: Record<BatchKind, string> = {
  CANDIDATE: "Candidate",
  DEPENDANT: "Dependant",
  EMPLOYEE: "Employee",
};

/**
 * LE / EV issuance is tracked per visa holder rather than per application:
 * the candidate, each dependant onboarded with them, and each dependant later
 * added to an existing employee is counted on their own. Their views get one
 * tab per holder kind.
 */
export const ISSUANCE_STAGES = [
  "NOT_ISSUED_WITH_DIE",
  "LE_ISSUED",
  "EV_ISSUED",
  "LE_EXPIRING",
  "EV_EXPIRING",
  "LE_EXPIRED",
  "EV_EXPIRED",
] as const;
export type IssuanceStage = (typeof ISSUANCE_STAGES)[number];

export const HOLDER_KINDS = ["CANDIDATE", "DEPENDANT"] as const;
export type HolderKind = (typeof HOLDER_KINDS)[number];

export const isIssuanceStage = (s: string): s is IssuanceStage =>
  (ISSUANCE_STAGES as readonly string[]).includes(s);

export const VISA_APPLICATION_STAGE_LABELS: Record<VisaApplicationStage, string> = {
  PENDING_DIVISION_HEAD: "Pending Division Head Approval",
  PENDING_VISA_REVIEW: "Pending Visa Review",
  PENDING_VISA_APPROVAL: "Pending Visa Approval",
  PENDING_VISA_HEAD: "Pending Visa Head",
  PENDING_MANAGEMENT: "Pending SM HR / CEO",
  CORRECTION_WITH_DIVISION: "Correction with Division",
  PENDING_PC_LETTER: "Pending Police Clearance Letter",
  PENDING_PCEC: "Pending PCEC Approval",
  PENDING_WO_CONFIRMATION: "Pending WO Confirmation",
  WO_APPROVED: "WO Approved",
  WO_ON_HOLD: "WO On Hold",
  WO_CANCELLED: "WO Cancelled",
  PENDING_DIE: "Pending DIE Approval",
  NOT_ISSUED_WITH_DIE: "LE / EV Not Yet Issued",
  LE_ISSUED: "LE Issued",
  EV_ISSUED: "EV Issued",
  LE_EXPIRING: "LE Expiring",
  EV_EXPIRING: "EV Expiring",
  LE_EXPIRED: "LE Expired – Reapply Due",
  EV_EXPIRED: "EV Expired – Reapply Due",
  DEPENDANT_PENDING_DIVISION_HEAD: "Dependant – Pending Division Head Approval",
  DEPENDANT_PENDING_VISA_REVIEW: "Dependant – Pending Visa Review",
  DEPENDANT_PENDING_VISA_APPROVAL: "Dependant – Pending Visa Approval",
  DEPENDANT_PENDING_VISA_HEAD: "Dependant – Pending Visa Head",
  DEPENDANT_PENDING_MANAGEMENT: "Dependant – Pending SM HR / CEO",
  DEPENDANT_CORRECTION_WITH_DIVISION: "Dependant – Correction with Division",
};

export const DEPENDANT_STAGE_FOR: Partial<Record<VisaApplicationStage, VisaApplicationStage>> = {
  PENDING_DIVISION_HEAD: "DEPENDANT_PENDING_DIVISION_HEAD",
  PENDING_VISA_REVIEW: "DEPENDANT_PENDING_VISA_REVIEW",
  PENDING_VISA_APPROVAL: "DEPENDANT_PENDING_VISA_APPROVAL",
  PENDING_VISA_HEAD: "DEPENDANT_PENDING_VISA_HEAD",
  PENDING_MANAGEMENT: "DEPENDANT_PENDING_MANAGEMENT",
  CORRECTION_WITH_DIVISION: "DEPENDANT_CORRECTION_WITH_DIVISION",
};

/**
 * Validity rules mirror the Division ER "LE Reapply" page
 * (`getLeReapplyCandidatesByScope`): days are counted from
 * landingEndorsementIssuedDate — 30 for the LE entry type, 90 for
 * ENTRY_VISA / POEA — so "expired" here means "listed for reapply" there.
 */
export const LE_VALIDITY_DAYS = 30;
export const EV_VALIDITY_DAYS = 90;
/** LE_REAPPLY event statuses that take a candidate off the reapply list. */
export const OPEN_LE_REAPPLY_STATUSES: EventStatus[] = ["PENDING", "IN_APPROVAL", "REJECTED"];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Workflow role the form is currently waiting on → reported stage. */
const ROLE_STAGE: Partial<Record<string, VisaApplicationStage>> = {
  [Role.DIVISION_HEAD]: "PENDING_DIVISION_HEAD",
  [Role.VISA_REVIEWER]: "PENDING_VISA_REVIEW",
  [Role.POEA_VISA_PROCESSOR]: "PENDING_VISA_REVIEW",
  [Role.VISA_APPROVER]: "PENDING_VISA_APPROVAL",
  [Role.VISA_TEAM_HEAD]: "PENDING_VISA_HEAD",
  [Role.SENIOR_MANAGER_HR]: "PENDING_MANAGEMENT",
  [Role.CEO]: "PENDING_MANAGEMENT",
  [Role.GM]: "PENDING_MANAGEMENT",
};

const DIVISION_ROLES: string[] = [Role.DIVISION_ER, Role.DIVISION_HEAD];
const ACTIVE_FORM_STATUSES = ["PENDING", "IN_PROGRESS"];

export interface PipelineTransaction {
  role: string;
  action: string;
  comment: string | null;
  actedAt: Date;
}

export interface PipelineVisa {
  id: string;
  relationWithCandidate: string | null;
  passportFullName: string;
  passportNumber: string;
  passportNationality: string;
  isLeVisaIssued: boolean | null;
  isEntryVisaIssued: boolean | null;
  landingEndorsementIssuedDate: Date | null;
  landingEndorsementReissuedDate: Date | null;
  entryVisaIssuedDate: Date | null;
  entryVisaReissuedDate: Date | null;
  arrivalDateToSriLanka: Date | null;
  isHcuCleared: boolean | null;
  documents: { id: string; isApproved: boolean | null }[];
}

export interface PipelineInput {
  form: {
    status: string;
    currentStepOrder: number;
    currentRole: string | null;
    /** Newest first. */
    transactions: PipelineTransaction[];
  };
  candidate: {
    createdAt: Date;
    entryType: string | null;
    /** Has an LE_REAPPLY event in OPEN_LE_REAPPLY_STATUSES. */
    hasOpenLeReapply: boolean;
    isLeVisaIssued: boolean | null;
    isEntryVisaIssued: boolean | null;
    isRvIssued: boolean | null;
    hasSelfPoliceClearance: boolean;
    hasApprovedSelfPoliceClearance: boolean;
    hasApprovedPoliceClearanceLetter: boolean;
    visaImmigration: PipelineVisa[];
    pcecBatches: { status: string; isApproved: boolean }[];
    dieBatches: { status: string }[];
    woConfirmation: {
      status: string;
      isHold: boolean;
      notes: string | null;
    } | null;
  };
  now: Date;
  expiryWindowDays: number;
}

export interface PipelineResult {
  stages: VisaApplicationStage[];
  correction: { reason: string | null; returnedByRole: string; returnedAt: Date } | null;
  woCancelReason: string | null;
  leExpiryDate: Date | null;
  evExpiryDate: Date | null;
  /** Days since the application last moved (latest workflow action). */
  agingDays: number;
  /** LE / EV issuance of every visa record (candidate and dependants). */
  holders: (VisaHolderResult & { visa: PipelineVisa })[];
}

type HolderVisa = Pick<
  PipelineVisa,
  "landingEndorsementIssuedDate" | "arrivalDateToSriLanka" | "isHcuCleared"
>;

export interface VisaHolderInput {
  visa: HolderVisa;
  /** Main applicant's entry type: LE → LE_*, ENTRY_VISA / POEA → EV_*. */
  entryType: string | null;
  /**
   * Main-applicant flags set once the LE / EV is issued (invitation letter
   * generated). null when the issue date alone confirms it, as for dependants
   * added to an existing employee.
   */
  issueFlags: { le: boolean | null; ev: boolean | null } | null;
  /** Holder's application has been sent to DIE. */
  inDie: boolean;
  /** Open LE reapply or RV issued — no longer tracked for expiry. */
  expiryClosed: boolean;
  now: Date;
  expiryWindowDays: number;
}

export interface VisaHolderResult {
  /** Subset of ISSUANCE_STAGES. */
  stages: VisaApplicationStage[];
  leExpiryDate: Date | null;
  evExpiryDate: Date | null;
}

function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * DAY_MS);
}

/**
 * Same per-record conditions as the LE Reapply page: an issue date is
 * recorded, the holder hasn't arrived in Sri Lanka and isn't HCU cleared.
 */
function isAwaitingArrival(v: HolderVisa) {
  return (
    v.landingEndorsementIssuedDate != null &&
    v.arrivalDateToSriLanka == null &&
    v.isHcuCleared === false
  );
}

/**
 * LE / EV issuance of a single visa record — the candidate's own or a
 * dependant's. Shared by onboarding candidates and dependants added to an
 * existing employee so both follow the same rules.
 */
export function classifyVisaHolder(input: VisaHolderInput): VisaHolderResult {
  const { visa, entryType, issueFlags, inDie, expiryClosed, now, expiryWindowDays } = input;
  const stages: VisaApplicationStage[] = [];

  // LE / EV counts as issued only once an actual issue date is recorded.
  // Both store the issue date in landingEndorsementIssuedDate. Which one it is
  // follows entryType — the same field the expiry logic below uses — since the
  // isLeVisaIssued / isEntryVisaIssued flags go stale if entryType changes
  // after issuance. The flags decide only when entryType is empty.
  const isLeEntry = entryType === "LE";
  const isEvEntry = entryType === "ENTRY_VISA" || entryType === "POEA";
  const flagLe = issueFlags ? !!issueFlags.le : !isEvEntry;
  const flagEv = issueFlags ? !!issueFlags.ev : isEvEntry;
  const issued = !!visa.landingEndorsementIssuedDate && (flagLe || flagEv);
  const leIssued = issued && (isLeEntry || (!isEvEntry && flagLe));
  const evIssued = issued && (isEvEntry || (!isLeEntry && flagEv));

  if (inDie && !leIssued && !evIssued && !visa.arrivalDateToSriLanka) {
    stages.push("NOT_ISSUED_WITH_DIE");
  }
  if (leIssued) stages.push("LE_ISSUED");
  if (evIssued) stages.push("EV_ISSUED");

  // Expiry follows the LE Reapply page: the entry type picks the validity
  // (LE → LE_*, ENTRY_VISA / POEA → EV_*) for a record still awaiting arrival.
  // Holders without an entry type, with an open reapply, or with an RV
  // issued are skipped.
  let leExpiryDate: Date | null = null;
  let evExpiryDate: Date | null = null;
  if ((isLeEntry || isEvEntry) && !expiryClosed && isAwaitingArrival(visa)) {
    const validityDays = isLeEntry ? LE_VALIDITY_DAYS : EV_VALIDITY_DAYS;
    const expiry = addDays(visa.landingEndorsementIssuedDate!, validityDays);
    const expired = expiry <= now;
    const expiring = !expired && expiry <= addDays(now, expiryWindowDays);

    if (isLeEntry) {
      leExpiryDate = expiry;
      if (expired) stages.push("LE_EXPIRED");
      if (expiring) stages.push("LE_EXPIRING");
    } else {
      evExpiryDate = expiry;
      if (expired) stages.push("EV_EXPIRED");
      if (expiring) stages.push("EV_EXPIRING");
    }
  }

  return { stages, leExpiryDate, evExpiryDate };
}

/**
 * Mirrors the Visa Team Head's "Police Clearance – Offer Letters" pending tab
 * (`getCandidatesWithoutPoliceClearance`): any clearance (self or dependent)
 * is still missing and no approved expat offer letter exists. Workflow
 * status / step is deliberately ignored, as it is on that tab.
 */
export function isPendingPoliceClearanceLetter(
  candidate: Pick<
    PipelineInput["candidate"],
    "hasSelfPoliceClearance" | "hasApprovedPoliceClearanceLetter" | "visaImmigration"
  >,
) {
  // `relationWithCandidate: { not: "SELF" }` in Prisma also excludes NULL.
  const dependentMissingPc = candidate.visaImmigration.some(
    (v) =>
      v.relationWithCandidate != null &&
      v.relationWithCandidate !== "SELF" &&
      v.documents.length === 0,
  );
  return (
    (!candidate.hasSelfPoliceClearance || dependentMissingPc) &&
    !candidate.hasApprovedPoliceClearanceLetter
  );
}

/**
 * Police clearance is worked from the Visa Team Head's page whichever visa
 * review step the form technically sits at, so that page shows Visa Reviewer /
 * POEA Visa Processor as "Visa Team Head". Mirror it for PC-letter rows.
 */
const PC_LETTER_OWNED_ROLES: string[] = [Role.VISA_REVIEWER, Role.POEA_VISA_PROCESSOR];

export function resolveCurrentlyWithRole(
  currentRole: string | null,
  stages: VisaApplicationStage[],
) {
  if (
    currentRole &&
    stages.includes("PENDING_PC_LETTER") &&
    PC_LETTER_OWNED_ROLES.includes(currentRole)
  ) {
    return Role.VISA_TEAM_HEAD;
  }
  return currentRole;
}

/**
 * A correction is a form sent back to the division by a reviewing role
 * (Division Head / Visa Reviewer / Team Head / SM HR …) that the division
 * hasn't resubmitted yet. Once the division acts, its own transaction becomes
 * the latest non-PENDING one and the item drops off.
 */
export function findOpenCorrection(form: PipelineInput["form"]): PipelineResult["correction"] {
  if (!ACTIVE_FORM_STATUSES.includes(form.status)) return null;
  if (!form.currentRole || !DIVISION_ROLES.includes(form.currentRole)) return null;
  const lastAction = form.transactions.find((t) => t.action !== "PENDING");
  if (lastAction?.action !== "RETURNED" || lastAction.role === Role.DIVISION_ER) return null;
  return {
    reason: lastAction.comment,
    returnedByRole: lastAction.role,
    returnedAt: lastAction.actedAt,
  };
}

function daysSince(date: Date, now: Date) {
  return Math.max(0, Math.floor((now.getTime() - date.getTime()) / DAY_MS));
}

/**
 * Dependant onboarding forms (`applicantType = DEPENDANT`) walk the same
 * approval roles as a new candidate, but have no PC-letter / PCEC / DIE
 * tracking of their own here — once SM HR approves they move to the Visa
 * Team's LE work order and leave the approval pipeline.
 */
export function classifyDependantApplication(input: {
  form: PipelineInput["form"];
  now: Date;
}): Pick<PipelineResult, "stages" | "correction" | "agingDays"> {
  const { form, now } = input;
  const stages: VisaApplicationStage[] = [];

  const correction = findOpenCorrection(form);
  if (correction) {
    stages.push("DEPENDANT_CORRECTION_WITH_DIVISION");
  } else if (ACTIVE_FORM_STATUSES.includes(form.status) && form.currentRole) {
    const stage = ROLE_STAGE[form.currentRole];
    const dependantStage = stage && DEPENDANT_STAGE_FOR[stage];
    if (dependantStage) stages.push(dependantStage);
  }

  const lastMovedAt = form.transactions[0]?.actedAt ?? now;
  return { stages, correction, agingDays: daysSince(lastMovedAt, now) };
}

export function classifyVisaApplication(input: PipelineInput): PipelineResult {
  const { form, candidate, now, expiryWindowDays } = input;
  const stages: VisaApplicationStage[] = [];
  const isActive = ACTIVE_FORM_STATUSES.includes(form.status);

  const correction = findOpenCorrection(form);
  if (correction) stages.push("CORRECTION_WITH_DIVISION");

  // Mirrors the Visa Reviewer's pending queue, which only lists candidates
  // whose own and every dependent's police clearance is approved.
  const allPoliceClearancesApproved =
    candidate.hasApprovedSelfPoliceClearance &&
    candidate.visaImmigration
      .filter((v) => v.relationWithCandidate !== "SELF")
      .every((v) => v.documents.some((d) => d.isApproved));

  if (isActive && !correction && form.currentRole) {
    const stage = ROLE_STAGE[form.currentRole];
    if (stage && (stage !== "PENDING_VISA_REVIEW" || allPoliceClearancesApproved)) {
      stages.push(stage);
    }
  }

  if (isPendingPoliceClearanceLetter(candidate)) stages.push("PENDING_PC_LETTER");

  // Mirrors the Visa Team Head's PCEC page: an OPEN, not-yet-approved batch.
  if (candidate.pcecBatches.some((b) => b.status === "OPEN" && !b.isApproved)) {
    stages.push("PENDING_PCEC");
  }

  let woCancelReason: string | null = null;
  const wo = candidate.woConfirmation;
  if (wo) {
    if (wo.status === "APPROVED") stages.push("WO_APPROVED");
    else if (wo.status === "REJECTED") {
      stages.push("WO_CANCELLED");
      woCancelReason = wo.notes;
    } else if (wo.isHold) stages.push("WO_ON_HOLD");
    else stages.push("PENDING_WO_CONFIRMATION");
  }

  // A DIE batch stays OPEN until SM HR approves it (approval also closes it).
  if (candidate.dieBatches.some((b) => b.status === "OPEN")) stages.push("PENDING_DIE");

  // Issuance is per visa holder. The application carries the candidate's own
  // result; dependants are reported as holders of their own.
  const holders = candidate.visaImmigration.map((visa) => ({
    visa,
    ...classifyVisaHolder({
      visa,
      entryType: candidate.entryType,
      issueFlags: { le: candidate.isLeVisaIssued, ev: candidate.isEntryVisaIssued },
      inDie: candidate.dieBatches.length > 0,
      expiryClosed: candidate.hasOpenLeReapply || !!candidate.isRvIssued,
      now,
      expiryWindowDays,
    }),
  }));
  const self = holders.find((h) => h.visa.relationWithCandidate === "SELF");
  if (self) stages.push(...self.stages);

  const lastMovedAt = form.transactions[0]?.actedAt ?? candidate.createdAt;
  const agingDays = daysSince(lastMovedAt, now);

  return {
    stages,
    correction,
    woCancelReason,
    leExpiryDate: self?.leExpiryDate ?? null,
    evExpiryDate: self?.evExpiryDate ?? null,
    agingDays,
    holders,
  };
}
