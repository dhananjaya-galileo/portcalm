"use client";

import VisaCandidateTablePage, { type ExportFilters } from "@/components/common/onboarding-role/VisaCandidateTablePage";

export default function RevertedPage({
  baseRoute = "/visa/team/reverted",
  exportFn,
}: {
  baseRoute?: string;
  exportFn?: (filters: ExportFilters) => Promise<Blob>;
}) {
  return (
    <VisaCandidateTablePage
      title="Returned Visa Applications"
      description="Visa applications that have been returned for correction"
      status="RETURNED"
      baseRoute={baseRoute}
      emptyMessage="No visa applications have been returned yet."
      filter="reverted"
      hideEmployeeId={true}
      exportFn={exportFn}
    />
  );
}
