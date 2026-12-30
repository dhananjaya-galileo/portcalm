"use client";

import VisaReviewerTablePage from "../VisaReviewerTablePage";

export default function VisaReviewerReverted() {
  return (
    <VisaReviewerTablePage
      title="Visa Reviewer – Reverted"
      description="Applications sent back for correction"
      status="RETURNED"
      baseRoute="/visa/reviewer/reverted"
      emptyMessage="No reverted applications found."
    />
  );
}
