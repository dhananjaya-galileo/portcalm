"use client";

import CandidateTablePage from "@/components/common/onboarding-role/CandidateTablePage";

export default function TotalPage() {
  return (
    <CandidateTablePage
      title="Onboarding Reviewer - Total"
      description="View all candidates from onboarding team"
      baseRoute="/onboarding/reviewer/total"
      emptyMessage="No candidates found."
      showExport={true}
    />
  );
}
