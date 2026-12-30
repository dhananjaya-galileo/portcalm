"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  discardOnboardingDraft,
  getCurrentOnboardingDraft,
  OnboardingDraft,
  upsertOnboardingDraft,
} from "@/api/onboarding-draft";
import {
  BulkCandidateDraftState,
  BulkWizardStep,
  isBulkOnboardingDraft,
  serializeBulkUiState,
} from "@/lib/bulk-onboarding/draftUtils";

type SaveStatus = "idle" | "saving" | "saved" | "error";

type Options = {
  step: BulkWizardStep;
  candidateStates: BulkCandidateDraftState[];
  selectedRowIndex: number;
  editingRowIndex: number | null;
  enabled?: boolean;
  debounceMs?: number;
};

export function useBulkOnboardingDraft({
  step,
  candidateStates,
  selectedRowIndex,
  editingRowIndex,
  enabled = true,
  debounceMs = 3000,
}: Options) {
  const [draftId, setDraftId] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [pendingDraft, setPendingDraft] = useState<OnboardingDraft | null>(null);
  const [showResumePrompt, setShowResumePrompt] = useState(false);
  const [draftReady, setDraftReady] = useState(false);
  const initialLoadDone = useRef(false);
  const initialPersistDone = useRef(false);
  const saveTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!enabled || initialLoadDone.current) return;
    initialLoadDone.current = true;

    void (async () => {
      try {
        const res = await getCurrentOnboardingDraft();
        if (res?.success && res.data && isBulkOnboardingDraft(res.data)) {
          setPendingDraft(res.data);
          setShowResumePrompt(true);
        } else {
          setDraftReady(true);
        }
      } catch {
        setDraftReady(true);
      }
    })();
  }, [enabled]);

  const persistDraft = useCallback(async () => {
    if (!draftReady || candidateStates.length === 0) return;

    const uiState = serializeBulkUiState({
      step,
      candidateStates,
      selectedRowIndex,
      editingRowIndex,
    });

    const completedSteps: string[] = [];
    if (step !== "upload") completedSteps.push("upload");
    if (step === "documents" || step === "submit") completedSteps.push("review");
    if (step === "submit") completedSteps.push("documents");

    setSaveStatus("saving");
    try {
      const res = await upsertOnboardingDraft({
        formData: { bulkCandidateCount: candidateStates.length },
        currentStep: step,
        completedSteps,
        partiallyFilledSteps: [],
        uiState,
      });
      if (res?.success && res.data?.id) {
        setDraftId(res.data.id);
        setLastSavedAt(new Date(res.data.lastSavedAt));
        setSaveStatus("saved");
      } else {
        setSaveStatus("error");
      }
    } catch {
      setSaveStatus("error");
    }
  }, [
    candidateStates,
    draftReady,
    editingRowIndex,
    selectedRowIndex,
    step,
  ]);

  useEffect(() => {
    if (!draftReady || candidateStates.length === 0) return;

    if (!initialPersistDone.current) {
      initialPersistDone.current = true;
      void persistDraft();
      return;
    }

    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = window.setTimeout(() => {
      void persistDraft();
    }, debounceMs);

    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [candidateStates, debounceMs, draftReady, persistDraft, step]);

  const resumeDraft = useCallback(() => {
    if (!pendingDraft) return null;
    setDraftId(pendingDraft.id);
    setLastSavedAt(new Date(pendingDraft.lastSavedAt));
    setShowResumePrompt(false);
    setDraftReady(true);
    setSaveStatus("saved");
    initialPersistDone.current = true;
    return pendingDraft;
  }, [pendingDraft]);

  const startFresh = useCallback(async () => {
    try {
      await discardOnboardingDraft();
    } catch {
      // ignore
    }
    setPendingDraft(null);
    setShowResumePrompt(false);
    setDraftId(null);
    setLastSavedAt(null);
    setDraftReady(true);
    setSaveStatus("idle");
    initialPersistDone.current = false;
  }, []);

  const clearDraftAfterSubmit = useCallback(async () => {
    try {
      await discardOnboardingDraft();
    } catch {
      // ignore
    }
    setDraftId(null);
    setLastSavedAt(null);
    setSaveStatus("idle");
  }, []);

  const registerDraftId = useCallback((id: string) => {
    setDraftId((prev) => prev ?? id);
  }, []);

  return {
    draftId,
    lastSavedAt,
    saveStatus,
    pendingDraft,
    showResumePrompt,
    draftReady,
    resumeDraft,
    startFresh,
    clearDraftAfterSubmit,
    persistDraft,
    registerDraftId,
  };
}
