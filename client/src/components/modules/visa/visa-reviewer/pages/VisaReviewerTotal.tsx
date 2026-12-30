"use client";

import VisaReviewerTablePage from "../VisaReviewerTablePage";

export default function VisaReviewerTotal() {
  return (
    <VisaReviewerTablePage
      title="Visa Reviewer – Total"
      description="All applications in the review queue"
      baseRoute="/visa/reviewer/total"
      emptyMessage="No applications found."
      showStatusColumn={true}
    />
  );
}
