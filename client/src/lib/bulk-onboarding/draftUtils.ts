import type { BulkCandidateParsedRow } from "@/api/onboarding-division/bulkCandidates";
import type { OnboardingDraft, OnboardingDraftDocument } from "@/api/onboarding-draft";
import { fieldNameToDocumentType } from "@/api/onboarding-draft";

export const BULK_DRAFT_MODE = "bulk";

export type BulkWizardStep = "upload" | "review" | "documents" | "submit";

export interface BulkCandidateDraftState {
  row: BulkCandidateParsedRow;
  policeClearanceWaived: boolean;
  submitStatus: "pending" | "submitting" | "success" | "error";
  submitError?: string;
  draftDocumentIds: Record<string, string>;
  draftDocumentNames: Record<string, string>;
}

export function bulkDraftFieldName(rowNumber: number, backendField: string) {
  return `BULK-R${rowNumber}-${backendField}`;
}

export function parseBulkDraftFieldName(
  fieldName: string,
): { rowNumber: number; backendField: string } | null {
  const match = fieldName.match(/^BULK-R(\d+)-(.+)$/);
  if (!match) return null;
  return { rowNumber: Number(match[1]), backendField: match[2]! };
}

export function isBulkOnboardingDraft(draft: OnboardingDraft | null): boolean {
  if (!draft) return false;

  const ui = draft.uiState as {
    mode?: string;
    candidates?: unknown[];
    step?: string;
  } | null;

  if (ui?.mode === BULK_DRAFT_MODE) return true;

  const bulkCount = (draft.formData as { bulkCandidateCount?: number })
    ?.bulkCandidateCount;
  if (typeof bulkCount === "number" && bulkCount > 0) return true;

  if (Array.isArray(ui?.candidates) && ui.candidates.length > 0) return true;

  const bulkSteps = new Set(["upload", "review", "documents", "submit"]);
  if (ui?.step && bulkSteps.has(ui.step) && Array.isArray(ui.candidates)) {
    return true;
  }

  return (draft.documents ?? []).some((doc) =>
    doc.fieldName.startsWith("BULK-R"),
  );
}

export function serializeBulkUiState(params: {
  step: BulkWizardStep;
  candidateStates: BulkCandidateDraftState[];
  selectedRowIndex: number;
  editingRowIndex: number | null;
}) {
  return {
    mode: BULK_DRAFT_MODE,
    step: params.step,
    selectedRowIndex: params.selectedRowIndex,
    editingRowIndex: params.editingRowIndex,
    candidates: params.candidateStates.map((c) => ({
      row: c.row,
      policeClearanceWaived: c.policeClearanceWaived,
      submitStatus: c.submitStatus,
      submitError: c.submitError,
      draftDocumentIds: c.draftDocumentIds,
      draftDocumentNames: c.draftDocumentNames,
    })),
  };
}

export function restoreBulkStateFromDraft(draft: OnboardingDraft): {
  step: BulkWizardStep;
  candidateStates: BulkCandidateDraftState[];
  selectedRowIndex: number;
  editingRowIndex: number | null;
} {
  const ui = draft.uiState as {
    step?: BulkWizardStep;
    selectedRowIndex?: number;
    editingRowIndex?: number | null;
    candidates?: BulkCandidateDraftState[];
  };

  const candidates = (ui.candidates ?? []).map((c) => ({
    row: c.row,
    policeClearanceWaived: c.policeClearanceWaived ?? false,
    submitStatus: c.submitStatus ?? "pending",
    submitError: c.submitError,
    draftDocumentIds: { ...(c.draftDocumentIds ?? {}) },
    draftDocumentNames: { ...(c.draftDocumentNames ?? {}) },
  }));

  for (const doc of draft.documents ?? []) {
    const parsed = parseBulkDraftFieldName(doc.fieldName);
    if (!parsed) continue;
    const candidate = candidates.find((c) => c.row.rowNumber === parsed.rowNumber);
    if (!candidate) continue;
    candidate.draftDocumentIds[parsed.backendField] = doc.id;
    candidate.draftDocumentNames[parsed.backendField] = doc.fileName;
  }

  return {
    step: ui.step ?? "review",
    candidateStates: candidates,
    selectedRowIndex: ui.selectedRowIndex ?? 0,
    editingRowIndex: ui.editingRowIndex ?? null,
  };
}

export function getBulkDraftSummary(draft: OnboardingDraft) {
  const restored = restoreBulkStateFromDraft(draft);
  const candidates = restored.candidateStates;
  const validCount = candidates.filter((c) => c.row.isValid).length;
  return {
    ...restored,
    totalCount: candidates.length,
    validCount,
    invalidCount: candidates.length - validCount,
  };
}

export function documentTypeForBackendField(backendField: string): string {
  return fieldNameToDocumentType(backendField);
}

export async function resolveBulkSubmitFiles(state: {
  files: Record<string, File>;
  draftDocumentIds: Record<string, string>;
  draftDocumentNames: Record<string, string>;
}): Promise<Record<string, File>> {
  const { downloadOnboardingDraftDocument } = await import(
    "@/api/onboarding-draft"
  );
  const result: Record<string, File> = { ...state.files };

  for (const [field, docId] of Object.entries(state.draftDocumentIds)) {
    if (result[field]) continue;
    const name = state.draftDocumentNames[field] || field;
    result[field] = await downloadOnboardingDraftDocument(docId, name);
  }

  return result;
}
