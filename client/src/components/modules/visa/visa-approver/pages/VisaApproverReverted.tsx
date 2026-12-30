"use client";

import VisaApproverTablePage from "../VisaApproverTablePage";

export default function VisaApproverReverted() {
  return (
    <VisaApproverTablePage
      title="Visa Approver – Reverted"
      description="Applications sent back for correction"
      status="RETURNED"
      baseRoute="/visa/approver/reverted"
      emptyMessage="No reverted applications found."
      showExport={true}
    />
  );
}
