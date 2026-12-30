import BillingPeriodReportsPage from "@/components/modules/visa/shared/BillingPeriodReportsPage";

export default function HrbpHeadBillingPeriodReportsPage() {
  return <BillingPeriodReportsPage basePath="/hrbp-head" allowedCategories={["LEP", "RVP", "ONB", "HRM"]} viewOnly />;
}
