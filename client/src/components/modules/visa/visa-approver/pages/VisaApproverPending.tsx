"use client";

import VisaApproverTablePage from "../VisaApproverTablePage";

export default function VisaApproverPending() {
  return (
    <VisaApproverTablePage
      title="Visa Approver – Pending"
      description="Applications awaiting your approval"
      status="PENDING"
      baseRoute="/visa/approver/pending"
      emptyMessage="No pending applications found."
      showExport={true}
    />
  );
}
