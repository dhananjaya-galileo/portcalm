"use client";

import CandidateTablePage from "@/components/common/onboarding-role/CandidateTablePage";
import { CandidateOnboardingStatus } from "@/types/candidate-onboarding-status";

export default function ApprovePage() {
  return (
    <CandidateTablePage
      title="Onboarding Reviewer – Approved"
      description="Successfully approved candidates"
      status={CandidateOnboardingStatus.APPROVED}
      baseRoute="/onboarding/reviewer/approved"
      emptyMessage="No approved candidates found."
      showExport={true}
    />
  );
}
