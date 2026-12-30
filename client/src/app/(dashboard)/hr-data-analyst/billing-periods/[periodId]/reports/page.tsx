import BillingPeriodReportsPage from "@/components/modules/visa/shared/BillingPeriodReportsPage";

export default function HrDataAnalystBillingPeriodReportsPage() {
  return <BillingPeriodReportsPage basePath="/hr-data-analyst" allowedCategories={["LEP", "RVP", "ONB", "HRM"]} />;
}
