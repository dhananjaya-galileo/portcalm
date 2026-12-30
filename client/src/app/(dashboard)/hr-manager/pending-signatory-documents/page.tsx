"use client";

import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { Role } from "@/constants/roles";
import { HrPageShell } from "@/components/modules/hrbp/HrPageShell";
import PendingSignatoryDocumentsPage from "@/components/modules/executive/pages/PendingSignatoryDocumentsPage";

export default function HrManagerPendingSignatoryDocumentsPage() {
  return (
    <HrGuard allowedRoles={[Role.HR_MANAGER]}>
      <HrPageShell
        title="Pending Signatory Documents"
        description="Documents pending your signature — resolved live from the Document Signatory Rules based on each candidate's basic salary."
        roleBadge
      >
        <PendingSignatoryDocumentsPage showDetailsLink={false} />
      </HrPageShell>
    </HrGuard>
  );
}
