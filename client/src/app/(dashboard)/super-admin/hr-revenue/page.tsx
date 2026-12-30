import HRRevenueSummaryPage from "@/components/modules/executive/HRRevenueSummaryPage";

export default function SuperAdminRevenueReportsPage() {
  return <HRRevenueSummaryPage title="Revenue Reports" availableTabs={["inProgress", "approved"]} />;
}
