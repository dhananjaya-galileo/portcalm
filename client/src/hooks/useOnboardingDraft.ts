"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  discardOnboardingDraft,
  getCurrentOnboardingDraft,
  OnboardingDraft,
  upsertOnboardingDraft,
  UpsertOnboardingDraftPayload,
} from "@/api/onboarding-draft";

type SaveStatus = "idle" | "saving" | "saved" | "error";

type UseOnboardingDraftOptions = {
  formData: Record<string, unknown>;
  currentStep: string;
  completedSteps: string[];
  partiallyFilledSteps: string[];
  uiState: Record<string, unknown>;
  enabled?: boolean;
  debounceMs?: number;
};

export function useOnboardingDraft({
  formData,
  currentStep,
  completedSteps,
  partiallyFilledSteps,
  uiState,
  enabled = true,
  debounceMs = 4000,
}: UseOnboardingDraftOptions) {
  const [draftId, setDraftId] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [pendingDraft, setPendingDraft] = useState<OnboardingDraft | null>(
    null,
  );
  const [showResumePrompt, setShowResumePrompt] = useState(false);
  const [draftReady, setDraftReady] = useState(false);
  const initialLoadDone = useRef(false);
  const saveTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!enabled || initialLoadDone.current) return;

    initialLoadDone.current = true;
    void (async () => {
      try {
        const res = await getCurrentOnboardingDraft();
        if (res?.success && res.data?.id) {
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
    if (!draftReady) return;

    const payload: UpsertOnboardingDraftPayload = {
      formData,
      currentStep,
      completedSteps,
      partiallyFilledSteps,
      uiState,
    };

    setSaveStatus("saving");
    try {
      const res = await upsertOnboardingDraft(payload);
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
    completedSteps,
    currentStep,
    draftReady,
    formData,
    partiallyFilledSteps,
    uiState,
  ]);

  const resumeDraft = useCallback(() => {
    if (!pendingDraft) return null;
    setDraftId(pendingDraft.id);
    setLastSavedAt(new Date(pendingDraft.lastSavedAt));
    setShowResumePrompt(false);
    setDraftReady(true);
    setSaveStatus("saved");
    return pendingDraft;
  }, [pendingDraft]);

  const startFresh = useCallback(async () => {
    // Cancel any pending auto-save immediately to avoid a race condition where
    // the timer fires between the DELETE call and state reset, creating a new draft.
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = undefined;
    }
    try {
      await discardOnboardingDraft();
    } catch {
      // User can continue even if discard fails.
    }
    setPendingDraft(null);
    setShowResumePrompt(false);
    setDraftId(null);
    setDraftReady(true);
    setSaveStatus("idle");
  }, []);

  const clearDraftAfterSubmit = useCallback(async () => {
    try {
      await discardOnboardingDraft();
    } catch {
      // Submit already succeeded; ignore cleanup errors.
    }
    setDraftId(null);
    setPendingDraft(null);
    setLastSavedAt(null);
    setSaveStatus("idle");
  }, []);

  // Keep refs to the latest values so the unmount cleanup can use them
  // without capturing stale closures.
  const persistDraftRef = useRef(persistDraft);
  useEffect(() => {
    persistDraftRef.current = persistDraft;
  }, [persistDraft]);

  const draftReadyRef = useRef(draftReady);
  useEffect(() => {
    draftReadyRef.current = draftReady;
  }, [draftReady]);

  // True whenever a debounced save has been scheduled but not yet fired.
  const hasPendingSaveRef = useRef(false);

  // Flush any pending debounced save immediately when the form unmounts so
  // data filled just before closing is not lost.
  useEffect(() => {
    return () => {
      if (hasPendingSaveRef.current && draftReadyRef.current) {
        void persistDraftRef.current();
      }
    };
  }, []);

  useEffect(() => {
    if (!draftReady || !enabled) return;

    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }

    hasPendingSaveRef.current = true;
    saveTimerRef.current = window.setTimeout(() => {
      hasPendingSaveRef.current = false;
      void persistDraft();
    }, debounceMs);

    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [debounceMs, draftReady, enabled, persistDraft]);

  // When the user starts filling the form while the resume prompt is still
  // showing (i.e. they never clicked Resume or Start Fresh), automatically
  // treat it as "Start Fresh" so their new data gets saved as the draft
  // instead of the old candidate's data.
  const promptBaselineRef = useRef<string | null>(null);
  useEffect(() => {
    if (!showResumePrompt) {
      promptBaselineRef.current = null;
      return;
    }

    const currentStr = JSON.stringify(formData);

    if (promptBaselineRef.current === null) {
      // Capture the form state at the moment the prompt appeared.
      promptBaselineRef.current = currentStr;
      return;
    }

    if (currentStr !== promptBaselineRef.current) {
      // Form data changed while the prompt was showing — the user is filling a
      // new candidate's form without explicitly answering the prompt.
      // Discard the stale draft and enable saving for the new data.
      promptBaselineRef.current = null;
      void startFresh();
    }
  }, [formData, showResumePrompt, startFresh]);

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
  };
}
