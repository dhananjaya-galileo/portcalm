"use client";

import VisaReviewerTablePage from "../VisaReviewerTablePage";

export default function VisaReviewerApproved() {
  return (
    <VisaReviewerTablePage
      title="Visa Reviewer – Approved"
      description="Applications you have approved"
      status="APPROVED"
      baseRoute="/visa/reviewer/approved"
      emptyMessage="No approved applications found."
    />
  );
}
