"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useBackNavigation } from "@/hooks/useBackNavigation";
import { useVisaBasePath } from "@/contexts/VisaBasePathContext";
import { getCandidateDetailsById } from "@/api/onboarding-team";
import OnboardingCandidateDetailsView from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";
import type { OnboardingCandidateData } from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";
import { toActionData } from "./visaTeamHeadDetailsUtils";
import ActionButtons from "./ActionButton";

interface VisaTeamHeadTotalDetailsPageProps {
  id: string;
  filter?: string;
}

export default function VisaTeamHeadTotalDetailsPage({
  id,
  filter = "total",
}: VisaTeamHeadTotalDetailsPageProps) {
  const router = useRouter();
  const basePath = useVisaBasePath();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<OnboardingCandidateData | null>(null);
  const [application, setApplication] = useState<ReturnType<
    typeof toActionData
  > | null>(null);
  const [error, setError] = useState<string | null>(null);

  const backHref = `${basePath}/${filter}`;
  const backLabel = "Back to list";
  const handleBack = useBackNavigation(backHref);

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
        setApplication(toActionData(candidateData as Record<string, unknown>));
      } else {
        setError(
          (res as { message?: string })?.message ||
            "Failed to fetch candidate details"
        );
        setData(null);
        setApplication(null);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setData(null);
      setApplication(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) fetchDetails();
  }, [id]);

  const handleActionSuccess = () => {
    handleBack();
    router.refresh();
  };

  // Action buttons only on pending/returned pages - not on total (candidate may not be in visa team approver section)
  const showActionButtons = false;

  return (
    <>
      <OnboardingCandidateDetailsView
        data={data}
        loading={loading}
        error={error}
        backHref={backHref}
        backLabel={backLabel}
        onRefresh={fetchDetails}
        headerActions={null}
        hasFixedActionBar={!!showActionButtons}
        showVisaSection={true}
      />

      {showActionButtons && application && (
        <ActionButtons
          id={application.id}
          data={application}
          onSuccess={handleActionSuccess}
          onRefresh={fetchDetails}
        />
      )}
    </>
  );
}
