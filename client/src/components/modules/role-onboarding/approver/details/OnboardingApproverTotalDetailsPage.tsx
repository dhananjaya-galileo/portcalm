"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";

import {
  getCandidateDetailsById,
  updateCandidateInductionCompletion,
} from "@/api/onboarding-team";
import OnboardingCandidateDetailsView from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";
import type { OnboardingCandidateData } from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";
import OnboardingInductionCompletionCard from "@/components/common/onboarding-role/OnboardingInductionCompletionCard";

export default function OnboardingApproverTotalDetailsPage({
  id,
}: {
  id: string;
}) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<OnboardingCandidateData | null>(null);
  const [error, setError] = useState<string | null>(null);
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
    <OnboardingCandidateDetailsView
      data={data}
      loading={loading}
      error={error}
      backHref="/onboarding/approver/total"
      backLabel="Back to list"
      onRefresh={fetchDetails}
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
