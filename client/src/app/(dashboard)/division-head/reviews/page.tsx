"use client";

import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { HRIS_EMPLOYEE_APPROVAL_ROLES } from "@/config/hr-role.config";
import { PerformanceReviewsPanel } from "@/components/modules/shared/PerformanceReviewsPanel";

export default function DivisionHeadReviewsPage() {
  return (
    <HrGuard allowedRoles={HRIS_EMPLOYEE_APPROVAL_ROLES}>
      <PerformanceReviewsPanel canApprove roleLabel="Division Head" />
    </HrGuard>
  );
}