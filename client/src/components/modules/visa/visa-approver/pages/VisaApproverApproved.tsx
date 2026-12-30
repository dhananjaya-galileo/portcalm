"use client";

import VisaApproverTablePage from "../VisaApproverTablePage";

export default function VisaApproverApproved() {
  return (
    <VisaApproverTablePage
      title="Visa Approver – Approved"
      description="Applications you have approved"
      status="APPROVED"
      baseRoute="/visa/approver/approved"
      emptyMessage="No approved applications found."
      showExport={true}
    />
  );
}
