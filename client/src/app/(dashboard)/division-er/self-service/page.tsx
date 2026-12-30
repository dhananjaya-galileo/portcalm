"use client";

import SelfServiceApprovalsPage from "@/components/modules/employee-self-service/SelfServiceApprovalsPage";

export default function DivisionErSelfServicePage() {
  return (
    <SelfServiceApprovalsPage
      title="Division ER Self Service Approvals"
      description="Review employees' document uploads and profile update submissions pending your approval."
      showOrgFilters={false}
    />
  );
}

