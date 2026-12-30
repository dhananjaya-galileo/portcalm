import VisaApproverDashboardOnlyPage from "@/components/modules/visa/visa-approver/VisaApproverDashboardOnlyPage";

/**
 * Visa Approver dashboard at /visa/approver: summary cards (Total, Pending, Approved, Reverted).
 * List pages are under /visa/approver/[filter] (e.g. /visa/approver/total).
 */
export default function VisaApproverPage() {
  return <VisaApproverDashboardOnlyPage />;
}
