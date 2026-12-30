/**
 * Onboarding workflow a candidate belongs to. Bulk "Request Correction" targets
 * must come from a single group's earlier roles, since LOCAL / POEA / LE-EntryVisa
 * candidates run through three different (and incompatible) workflows.
 */
export type WorkflowGroup = "LOCAL" | "POEA" | "LE_ENTRY_VISA";

export interface WorkflowGroupCandidate {
  isExpat: boolean;
  entryType?: "LE" | "ENTRY_VISA" | "POEA" | null;
}

export const getCandidateWorkflowGroup = (
  candidate: WorkflowGroupCandidate,
): WorkflowGroup => {
  if (!candidate.isExpat) return "LOCAL";
  return candidate.entryType === "POEA" ? "POEA" : "LE_ENTRY_VISA";
};

export const CORRECTION_TARGET_ROLES_BY_GROUP: Record<
  WorkflowGroup,
  { value: string; label: string }[]
> = {
  LOCAL: [
    { value: "ONBOARDING_REVIEWER", label: "Onboarding Reviewer" },
    { value: "ONBOARDING_APPROVER", label: "Onboarding Approver" },
  ],
  POEA: [
    { value: "POEA_VISA_PROCESSOR", label: "POEA Visa Processor" },
    { value: "VISA_APPROVER", label: "Visa Approver" },
    { value: "VISA_TEAM_HEAD", label: "Visa Team Head" },
  ],
  LE_ENTRY_VISA: [
    { value: "VISA_REVIEWER", label: "Visa Reviewer" },
    { value: "VISA_APPROVER", label: "Visa Approver" },
    { value: "VISA_TEAM_HEAD", label: "Visa Team Head" },
  ],
};

/** Toast message for a selection that spans incompatible workflows. */
export const getMixedWorkflowWarning = (
  groups: Set<WorkflowGroup>,
): string =>
  groups.has("LOCAL")
    ? "You've selected both Local and Expat candidates. Select candidates of the same type to request a correction."
    : "You've selected both POEA and Entry Visa/LE candidates. Select either POEA or Entry Visa/LE candidates only, For request correction.";
