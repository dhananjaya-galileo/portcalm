"use client";

import VisaApproverTablePage from "../VisaApproverTablePage";

export default function VisaApproverTotal() {
  return (
    <VisaApproverTablePage
      title="Visa Approver – Total"
      description="All applications in the approval queue"
      status="all"
      baseRoute="/visa/approver/total"
      emptyMessage="No applications found."
      showStatusColumn={true}
      showExport={true}
    />
  );
}
