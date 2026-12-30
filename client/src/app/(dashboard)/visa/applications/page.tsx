"use client";

import VisaCandidateTablePage from "@/components/common/onboarding-role/VisaCandidateTablePage";
import { getVisaTeamCandidates, getVisaTeamCandidatesPaginated } from "@/api/visa-team";

export default function ApplicationsPage() {
  return (
    <VisaCandidateTablePage
      title="Visa Applications"
      description="View and manage visa applications"
      baseRoute="/visa/applications"
      emptyMessage="No visa applications found."
      filter="total"
      hideEmployeeId={true}
      serverFetchFn={(
  status,
  page,
  pageSize,
  pendingPoliceClearance,
  filters,
) =>
  getVisaTeamCandidatesPaginated(
    status as Exclude<typeof status, "all"> | undefined,
    page,
    pageSize,
    pendingPoliceClearance,
    filters,
  )
}
    />
  );
}
