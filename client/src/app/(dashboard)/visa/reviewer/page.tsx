import VisaReviewerDashboardOnlyPage from "@/components/modules/visa/visa-reviewer/VisaReviewerDashboardOnlyPage";

/**
 * Visa Reviewer dashboard at /visa/reviewer: summary cards (Total, Pending, Approved, Reverted).
 * List pages are under /visa/reviewer/[filter] (e.g. /visa/reviewer/total).
 */
export default function VisaReviewerPage() {
  return <VisaReviewerDashboardOnlyPage />;
}
