"use client";

import CandidateTablePage from "@/components/common/onboarding-role/CandidateTablePage";
import { CandidateOnboardingStatus } from "@/types/candidate-onboarding-status";

export default function PendingPage() {
  return (
    <CandidateTablePage
      title="Onboarding Reviewer - Pending"
      description="Candidates waiting for review"
      status={CandidateOnboardingStatus.PENDING}
      baseRoute="/onboarding/reviewer/pending"
      emptyMessage="No pending candidates found."
      showExport={true}
    />
  );
}
