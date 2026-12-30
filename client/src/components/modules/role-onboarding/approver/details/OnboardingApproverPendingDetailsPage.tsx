"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useBackNavigation } from "@/hooks/useBackNavigation";

import { getCandidateDetailsById } from "@/api/onboarding-team";
import {
  approveCandidateByOnboardingApprover,
  requestCorrectionByOnboardingApprover,
  rejectCandidateByOnboardingApprover,
  updateCandidateInductionCompletion,
} from "@/api/onboarding-team";
import OnboardingCandidateDetailsView from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";
import type { OnboardingCandidateData } from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";
import OnboardingActionButtons from "@/components/common/onboarding-role/OnboardingActionButtons";
import OnboardingInductionCompletionCard from "@/components/common/onboarding-role/OnboardingInductionCompletionCard";
import { CANCELLED_ONBOARDING_MESSAGE } from "@/utils/onboarding-workflow";
import {
  getActiveChangeRequestForCandidate,
  rejectOfferLetterChangeRequest,
} from "@/api/offer-letter-change-requests";
import OfferLetterChangeRequestBanner, {
  type ActiveOfferLetterChangeRequest,
} from "@/components/common/onboarding-role/OfferLetterChangeRequestBanner";

export default function OnboardingApproverPendingDetailsPage({
  id,
}: {
  id: string;
}) {
  const handleBack = useBackNavigation("/onboarding/approver/pending");
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<OnboardingCandidateData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingInduction, setSavingInduction] = useState(false);
  const [changeRequest, setChangeRequest] =
    useState<ActiveOfferLetterChangeRequest | null>(null);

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
    if (id) {
      fetchDetails();
      getActiveChangeRequestForCandidate(id)
        .then((res) =>
          setChangeRequest(
            res?.success ? (res.data as ActiveOfferLetterChangeRequest | null) : null,
          ),
        )
        .catch(() => setChangeRequest(null));
    }
  }, [id, fetchDetails]);

  const handleApprove = async (comment: string) => {
    try {
      const res = await approveCandidateByOnboardingApprover(id, comment);
      if (res?.success) {
        toast.success("Candidate approved successfully!");
        handleBack();
      } else {
        toast.error(res?.message || CANCELLED_ONBOARDING_MESSAGE);
        throw new Error(res?.message);
      }
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : CANCELLED_ONBOARDING_MESSAGE,
      );
      throw err;
    }
  };

  const handleReject = async (comment: string) => {
    if (!comment.trim()) {
      toast.error("Comment is required to reject!");
      throw new Error("Comment required");
    }
    if (changeRequest) {
      const res = await rejectOfferLetterChangeRequest(id, comment);
      if (res?.success) {
        toast.success(
          "Change request rejected. Original offer letter remains unchanged.",
        );
        handleBack();
      } else {
        toast.error(res?.message || "Failed to reject change request");
        throw new Error(res?.message);
      }
      return;
    }
    const res = await rejectCandidateByOnboardingApprover(id, comment);
    if (res?.success) {
      toast.success("Candidate rejected.");
      handleBack();
    } else {
      toast.error(res?.message || "Failed to reject candidate");
      throw new Error(res?.message);
    }
  };

  const handleCorrection = async (comment: string) => {
    if (!comment.trim()) {
      toast.error("Comment is required to request correction!");
      throw new Error("Comment required");
    }
    const res = await requestCorrectionByOnboardingApprover(id, comment);
    if (res?.success) {
      toast.success("Correction request sent.");
      handleBack();
    } else {
      toast.error(res?.message || "Failed to request correction");
      throw new Error(res?.message);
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

  return (
    <>
      <OnboardingCandidateDetailsView
        data={data}
        loading={loading}
        error={error}
        backHref="/onboarding/approver/pending"
        backLabel="Back to pending"
        onRefresh={fetchDetails}
        headerActions={null}
        headerExtra={
          <>
            <OfferLetterChangeRequestBanner changeRequest={changeRequest} />
            <OnboardingInductionCompletionCard
              key={`${data?.inductionCompleted}-${data?.inductionDate ?? ""}`}
              data={data}
              saving={savingInduction}
              onSave={handleInductionSave}
            />
          </>
        }
        hasFixedActionBar
      />

      {!loading && !error && data && (
        <OnboardingActionButtons
          id={id}
          fullName={data.fullName ?? ""}
          positionAppliedFor={data.positionAppliedFor ?? ""}
          status={String(data.status ?? "")}
          onApprove={handleApprove}
          onRequestCorrection={handleCorrection}
          onReject={changeRequest ? handleReject : undefined}
          rejectLabel={changeRequest ? "Reject Change Request" : "Reject"}
          correctionCommentRequired={true}
        />
      )}
    </>
  );
}
