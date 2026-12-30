import HRRevenueSummaryPage from "@/components/modules/executive/HRRevenueSummaryPage";

export default function ClientServiceRevenueReportsPage() {
  return <HRRevenueSummaryPage title="Revenue Reports" availableTabs={["inProgress", "approved"]} />;
}
