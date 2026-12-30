"use client";

import VisaCandidateTablePage, { type ExportFilters } from "@/components/common/onboarding-role/VisaCandidateTablePage";

export default function ApprovedPage({
  baseRoute = "/visa/team/approved",
  fetchCandidatesFn,
  exportFn,
}: {
  baseRoute?: string;
  fetchCandidatesFn?: () => Promise<any>;
  exportFn?: (filters: ExportFilters) => Promise<Blob>;
}) {
  return (
    <VisaCandidateTablePage
      title="Approved Visa Applications"
      description="View all approved visa applications"
      status="APPROVED"
      baseRoute={baseRoute}
      emptyMessage="No visa applications have been approved yet."
      filter="approved"
      hideEmployeeId={true}
      fetchCandidatesFn={fetchCandidatesFn}
      exportFn={exportFn}
    />
  );
}
