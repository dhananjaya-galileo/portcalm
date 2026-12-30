import BillingPeriodReportsPage from "@/components/modules/visa/shared/BillingPeriodReportsPage";

export default function ExecutiveBillingPeriodReportsPage() {
  return <BillingPeriodReportsPage basePath="/executive" allowedCategories={["LEP", "RVP", "ONB", "HRM"]} hideGenerate />;
}
