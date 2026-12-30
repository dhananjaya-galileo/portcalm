"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";

import {
  confirmUserByCandidateId,
  getCandidateDetailsById,
  updateCandidateInductionCompletion,
} from "@/api/onboarding-team";
import toast from "react-hot-toast";
import { CANCELLED_ONBOARDING_MESSAGE } from "@/utils/onboarding-workflow";
import { Button } from "@/components/ui/button";
import OnboardingCandidateDetailsView from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";
import type { OnboardingCandidateData } from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";
import OnboardingInductionCompletionCard from "@/components/common/onboarding-role/OnboardingInductionCompletionCard";
import { canShowOnboardingProceedActions } from "@/utils/onboarding-workflow";

export default function OnboardingReviewerTotalDetailsPage({
  id,
}: {
  id: string;
}) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<OnboardingCandidateData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [savingInduction, setSavingInduction] = useState(false);

  const fetchDetails = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getCandidateDetailsById(id);
      const candidateData =
        res?.success && res?.data
          ? (res.data as OnboardingCandidateData)
          : res?.data != null
            ? (res.data as OnboardingCandidateData)
            : res &&
                typeof res === "object" &&
                ("fullName" in res || "employeeId" in res)
              ? (res as unknown as OnboardingCandidateData)
              : null;
      if (candidateData) setData(candidateData);
      else
        setError(
          (res as { message?: string })?.message ||
            "Failed to fetch candidate details",
        );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) fetchDetails();
  }, [id, fetchDetails]);

  const handleConfirm = async () => {
    setConfirming(true);
    try {
      await confirmUserByCandidateId(id);
      toast.success("Candidate confirmed successfully.");
      await fetchDetails();
    } catch (error: unknown) {
      toast.error(
        error instanceof Error
          ? error.message
          : CANCELLED_ONBOARDING_MESSAGE,
      );
    } finally {
      setConfirming(false);
    }
  };

  const handleInductionSave = async (payload: {
    inductionCompleted: boolean;
    inductionDate: string | null;
  }) => {
    try {
      setSavingInduction(true);
      const res = await updateCandidateInductionCompletion(id, payload);
      if (!res?.success) {
        throw new Error(res?.message || "Failed to update induction status");
      }
      toast.success("Induction details updated.");
      await fetchDetails();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update induction status",
      );
    } finally {
      setSavingInduction(false);
    }
  };

  const offerAccepted =
    (data?.offerStatus ?? "").toString().toUpperCase() === "ACCEPTED";
  const notYetConfirmed =
    offerAccepted &&
    !(data as Record<string, unknown>).onBoardingReviewerConfirmed &&
    canShowOnboardingProceedActions(String(data?.status ?? ""));

  const headerActions = notYetConfirmed ? (
    <Button
      onClick={handleConfirm}
      disabled={confirming}
      size="default"
      variant="default"
      className="gap-2 bg-green-600 cursor-pointer hover:bg-green-700 text-white rounded-xl px-4 py-2 flex items-center justify-center"
    >
      {confirming ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          Confirming…
        </>
      ) : (
        <>
          <ShieldCheck className="h-4 w-4" />
          <span>Confirm Candidate</span>
        </>
      )}
    </Button>
  ) : undefined;

  return (
    <OnboardingCandidateDetailsView
      data={data}
      loading={loading}
      error={error}
      backHref="/onboarding/reviewer/total"
      backLabel="Back to list"
      onRefresh={fetchDetails}
      headerActions={headerActions}
      headerExtra={
        <OnboardingInductionCompletionCard
          key={`${data?.inductionCompleted}-${data?.inductionDate ?? ""}`}
          data={data}
          saving={savingInduction}
          onSave={handleInductionSave}
        />
      }
    />
  );
}
