"use client";

import CandidateTablePage from "@/components/common/onboarding-role/CandidateTablePage";
import { CandidateOnboardingStatus } from "@/types/candidate-onboarding-status";

export default function RevertPage() {
  return (
    <CandidateTablePage
      title="Onboarding Reviewer – Reverted"
      description="Candidates reverted for correction"
      status={CandidateOnboardingStatus.REVERTED}
      baseRoute="/onboarding/reviewer/reverted"
      emptyMessage="No reverted candidates found."
      showExport={true}
    />
  );
}
