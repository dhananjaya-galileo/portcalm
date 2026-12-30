"use client";

import VisaReviewerTablePage from "../VisaReviewerTablePage";

export default function VisaReviewerPending() {
  return (
    <VisaReviewerTablePage
      title="Visa Reviewer – Pending"
      description="Applications awaiting your review"
      status="PENDING"
      baseRoute="/visa/reviewer/pending"
      emptyMessage="No pending applications found."
    />
  );
}
