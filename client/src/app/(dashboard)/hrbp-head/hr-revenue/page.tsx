import HRRevenueSummaryPage from "@/components/modules/executive/HRRevenueSummaryPage";

export default function HRBPHeadRevenueReportsPage() {
  return <HRRevenueSummaryPage title="Revenue Reports" availableTabs={["inProgress", "approved"]} />;
}
