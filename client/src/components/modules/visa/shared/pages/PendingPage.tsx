"use client";

import VisaCandidateTablePage, { type ExportFilters } from "@/components/common/onboarding-role/VisaCandidateTablePage";

export default function PendingPage({
  baseRoute = "/visa/team/pending",
  fetchCandidatesFn,
  serverFetchFn,
  exportFn,
}: {
  baseRoute?: string;
  fetchCandidatesFn?: () => Promise<any>;
  serverFetchFn?: (...args: any[]) => Promise<any>;
  exportFn?: (filters: ExportFilters) => Promise<Blob>;
}) {
  return (
    <VisaCandidateTablePage
      title="Pending Visa Applications"
      description="Review visa applications waiting for approval"
      status="PENDING"
      baseRoute={baseRoute}
      emptyMessage="No pending visa applications found."
      filter="pending"
      hideEmployeeId={true}
      fetchCandidatesFn={fetchCandidatesFn}
      serverFetchFn={serverFetchFn}
      exportFn={exportFn}
    />
  );
}
