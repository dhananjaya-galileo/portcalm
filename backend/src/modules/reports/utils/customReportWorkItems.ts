import { WORK_ITEM_STATUS } from "./customReportCatalog";

/**
 * Pure helpers that turn a row from one of the existing Client Service
 * reports (each with its own stage flags) into one Work Item: a single
 * stage, a status (pending / completed / cancelled-rejected) and who it is
 * currently with.
 */

export type WorkItemStatus = (typeof WORK_ITEM_STATUS)[keyof typeof WORK_ITEM_STATUS];

/** Stages that mean the item is finished successfully. */
const COMPLETED_STAGES = new Set([
  "LE_ISSUED",
  "EV_ISSUED",
  "LE_EXPIRING",
  "EV_EXPIRING",
  "LE_EXPIRED",
  "EV_EXPIRED",
  "ISSUED",
  "RENEWED",
  "CONFIRMED_BY_DIE",
  "COMPLETED",
  "OFFER_ACCEPTED",
  "ONBOARDED",
  "ONBOARDING_COMPLETE",
  "LETTER_COMPLETED",
  "TRANSFER_COMPLETED",
]);

/** Stages that mean the item ended without completing. */
const CLOSED_STAGES = new Set([
  "WO_CANCELLED",
  "FAILED",
  "CANCELLED",
  "REJECTED_WITHDRAWN",
  "OFFER_DECLINED",
  "TRANSFER_REJECTED",
]);

/**
 * Flags that describe what kind of item a row is (or an expiry warning)
 * rather than where it is in its process — used only when nothing better.
 */
const DESCRIPTIVE_STAGES = new Set([
  "RESIGNATION",
  "TERMINATION",
  "LETTER",
  "TRANSFER",
  "OFFER_ISSUED",
  "SUBMITTED",
  "TO_BE_CANCELLED",
  "RV_EXPIRED",
  "RV_EXPIRING",
  "PASSPORT_WITH_VISA_TEAM",
  "WO_APPROVED",
]);

/**
 * The one stage that best describes a row: where it is waiting if still
 * open, otherwise how it ended, otherwise its descriptive flag.
 */
export function pickStage(stages: readonly string[]): string | null {
  const open = stages.find(
    (s) => !COMPLETED_STAGES.has(s) && !CLOSED_STAGES.has(s) && !DESCRIPTIVE_STAGES.has(s),
  );
  return (
    open ??
    stages.find((s) => COMPLETED_STAGES.has(s)) ??
    stages.find((s) => CLOSED_STAGES.has(s)) ??
    stages[0] ??
    null
  );
}

export function statusOfStage(stage: string | null): WorkItemStatus {
  if (stage && COMPLETED_STAGES.has(stage)) return WORK_ITEM_STATUS.COMPLETED;
  if (stage && CLOSED_STAGES.has(stage)) return WORK_ITEM_STATUS.CLOSED;
  return WORK_ITEM_STATUS.PENDING;
}

const ROLE_LABELS: Record<string, string> = {
  DIVISION_ER: "Division ER",
  DIVISION_HEAD: "Division Head",
  VISA_REVIEWER: "Visa Reviewer",
  VISA_APPROVER: "Visa Approver",
  VISA_TEAM_HEAD: "Visa Team Head",
  VISA_TEAM: "Visa Team",
  POEA_VISA_PROCESSOR: "POEA Visa Processor",
  ONBOARDING_REVIEWER: "Onboarding Reviewer",
  ONBOARDING_APPROVER: "Onboarding Approver",
  SENIOR_MANAGER_HR: "Senior Manager HR",
  GENERAL_HR_MANAGER: "General Manager – HR",
  GM: "GM",
  CEO: "CEO",
  COO: "COO",
  HRBP: "HRBP",
  HRBP_HEAD: "HRBP Head",
  HR_OPS: "HR Ops",
  HR_MANAGER: "HR Manager",
  CANDIDATE: "Candidate",
  EMPLOYEE: "Employee",
};

export function roleLabel(role: string): string {
  return (
    ROLE_LABELS[role] ??
    role
      .toLowerCase()
      .split("_")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ")
  );
}

/**
 * Who a pending item is waiting with. External authorities (DIE, PCEC) are
 * stages, not system roles, so they are named as such; otherwise the row's
 * own current role wins, then a mapping from the stage.
 */
export function currentlyWith(
  status: WorkItemStatus,
  stage: string | null,
  rowRole: string | null | undefined,
): string | null {
  if (status !== WORK_ITEM_STATUS.PENDING) return null;
  const s = stage ?? "";
  if (s.includes("DIE")) return "DIE (external)";
  if (s.includes("PCEC")) return "PCEC (external)";
  if (rowRole) return roleLabel(rowRole);

  if (s.includes("CORRECTION_WITH_DIVISION") || s === "PENDING_DIVISION_SUBMIT" || s === "RV_EXPIRING" || s === "RV_EXPIRED") {
    return "Division";
  }
  if (s.includes("DIVISION_HEAD")) return "Division Head";
  if (s.includes("DIVISION_ER")) return "Division ER";
  if (s.includes("VISA_REVIEW")) return "Visa Reviewer";
  if (s.includes("VISA_APPROVAL")) return "Visa Approver";
  if (s.includes("VISA_HEAD") || s === "PENDING_PC_LETTER") return "Visa Team Head";
  if (s.includes("VISA_TEAM") || s.startsWith("WO_") || s === "PENDING_WO_CONFIRMATION" || s === "OVERDUE") {
    return "Visa Team";
  }
  if (["TO_BE_CONDUCTED", "AWAITING_BOOKING", "SLOT_NOT_AVAILABLE", "BOOKED_FORWARD"].includes(s)) {
    return "Visa Team";
  }
  if (s.includes("MANAGEMENT") || s === "PENDING_SM_HR_GM") return "SM HR / GM / CEO";
  if (s === "PENDING_GM_SIGN_OFF") return "GM";
  if (s === "PENDING_SUPERVISOR") return "Supervisor";
  if (s === "PENDING_ONBOARDING_TEAM") return "Onboarding Team";
  if (s === "PENDING_CANDIDATE" || s === "AWAITING_RESPONSE") return "Candidate";
  return null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** YYYY-MM-DD for a Date / ISO string / day key; null when absent or invalid. */
export function toDateKey(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/** The day an item started waiting, from its aging in days. */
export function waitingSince(agingDays: number | null | undefined, now = new Date()): string | null {
  if (agingDays === null || agingDays === undefined) return null;
  return toDateKey(new Date(now.getTime() - agingDays * DAY_MS));
}

/** Whole days between two day keys / dates (end ≥ start), or null. */
export function daysBetween(start: string | Date | null | undefined, end: string | Date | null | undefined) {
  const a = toDateKey(start);
  const b = toDateKey(end);
  if (!a || !b) return null;
  const diff = Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);
  return diff >= 0 ? diff : null;
}
