"use client";

import VisaCandidateTablePage, { type ExportFilters } from "@/components/common/onboarding-role/VisaCandidateTablePage";

export default function TotalPage({
  baseRoute = "/visa/team/total",
  exportFn,
}: {
  baseRoute?: string;
  exportFn?: (filters: ExportFilters) => Promise<Blob>;
}) {
  return (
    <VisaCandidateTablePage
      title="All Visa Applications"
      description="View and manage all visa applications"
      status="all"
      baseRoute={baseRoute}
      emptyMessage="No visa applications found."
      filter="total"
      hideEmployeeId={true}
      exportFn={exportFn}
    />
  );
}
