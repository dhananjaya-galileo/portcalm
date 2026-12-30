"use client";

import CandidateTablePage from "@/components/common/onboarding-role/CandidateTablePage";
import { CandidateOnboardingStatus } from "@/types/candidate-onboarding-status";

export default function PendingPage() {
  return (
    <CandidateTablePage
      title="Onboarding Approver - Pending"
      description="Candidates waiting for approval"
      status={CandidateOnboardingStatus.PENDING}
      baseRoute="/onboarding/approver/pending"
      emptyMessage="No pending candidates found."
      showExport={true}
    />
  );
}
