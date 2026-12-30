import HRRevenueSummaryPage from "@/components/modules/executive/HRRevenueSummaryPage";

export default function HRManagerRevenueReportsPage() {
  return <HRRevenueSummaryPage title="Revenue Reports" availableTabs={["inProgress", "approved"]} />;
}
