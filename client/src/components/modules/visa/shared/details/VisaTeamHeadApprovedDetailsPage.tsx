"use client";

import { useVisaBasePath } from "@/contexts/VisaBasePathContext";
import { useEffect, useState } from "react";
import { getCandidateDetailsById } from "@/api/onboarding-team";
import OnboardingCandidateDetailsView from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";
import type { OnboardingCandidateData } from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";

interface VisaTeamHeadApprovedDetailsPageProps {
  id: string;
  filter?: string;
}

export default function VisaTeamHeadApprovedDetailsPage({
  id,
  filter = "approved",
}: VisaTeamHeadApprovedDetailsPageProps) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<OnboardingCandidateData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const basePath = useVisaBasePath();
  const backHref = `${basePath}/${filter}`;
  const backLabel = "Back to approved list";

  const fetchDetails = async () => {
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
      if (candidateData) {
        setData(candidateData);
      } else {
        setError(
          (res as { message?: string })?.message ||
            "Failed to fetch candidate details"
        );
        setData(null);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) fetchDetails();
  }, [id]);

  return (
    <OnboardingCandidateDetailsView
      data={data}
      loading={loading}
      error={error}
      backHref={backHref}
      backLabel={backLabel}
      onRefresh={fetchDetails}
      headerActions={null}
      showVisaSection={true}
    />
  );
}
