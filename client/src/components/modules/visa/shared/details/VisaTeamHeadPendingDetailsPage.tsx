"use client";

import { useVisaBasePath } from "@/contexts/VisaBasePathContext";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useBackNavigation } from "@/hooks/useBackNavigation";
import { getCandidateDetailsById } from "@/api/onboarding-team";
import OnboardingCandidateDetailsView from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";
import type { OnboardingCandidateData } from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";
import ActionButtons from "./ActionButton";
import { toActionData } from "./visaTeamHeadDetailsUtils";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import { canShowOnboardingProceedActions } from "@/utils/onboarding-workflow";

interface VisaTeamHeadPendingDetailsPageProps {
  id: string;
  filter?: string;
}

export default function VisaTeamHeadPendingDetailsPage({
  id,
  filter = "pending",
}: VisaTeamHeadPendingDetailsPageProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<OnboardingCandidateData | null>(null);
  const [application, setApplication] = useState<ReturnType<
    typeof toActionData
  > | null>(null);
  const [error, setError] = useState<string | null>(null);

  const basePath = useVisaBasePath();
  const backHref = `${basePath}/${filter}`;
  const backLabel = "Back to pending list";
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

  const role = useAuthStore((s) => s.auth?.user?.role);
  const isVisaTeam = role === Role.VISA_TEAM;

  const visaTeamAlreadyApproved =
    isVisaTeam &&
    Array.isArray(data?.timeline) &&
    data!.timeline.some((t) => t.role === "VISA_TEAM" && t.action === "APPROVED");

  const handleActionSuccess = () => {
    handleBack();
    router.refresh();
  };

  const showActionButtons =
    !loading &&
    !error &&
    application &&
    canShowOnboardingProceedActions(data?.status) &&
    !visaTeamAlreadyApproved &&
    (application.currentStep?.role === "VISA_TEAM_HEAD" ||
      (isVisaTeam && application.activeCarder === true));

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
