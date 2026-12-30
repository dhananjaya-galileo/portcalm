"use client";

import CandidateTablePage from "@/components/common/onboarding-role/CandidateTablePage";
import { CandidateOnboardingStatus } from "@/types/candidate-onboarding-status";

export default function ApprovePage() {
  return (
    <CandidateTablePage
      title="Onboarding Approver – Approved"
      description="Successfully approved candidates"
      status={CandidateOnboardingStatus.APPROVED}
      baseRoute="/onboarding/approver/approved"
      emptyMessage="No approved candidates found."
      showExport={true}
    />
  );
}
