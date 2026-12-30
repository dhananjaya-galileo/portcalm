import HRRevenueSummaryPage from "@/components/modules/executive/HRRevenueSummaryPage";

export default function Page() {
  return <HRRevenueSummaryPage reportType="VISA" availableTabs={["pending", "history"]} />;
}
