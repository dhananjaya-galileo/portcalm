import BillingPeriodReportsPage from "@/components/modules/visa/shared/BillingPeriodReportsPage";

export default function DivisionHeadBillingPeriodReportsPage() {
  return <BillingPeriodReportsPage basePath="/division-head" allowedCategories={["LEP", "RVP", "ONB", "HRM"]} readonlyFields hideGenerate />;
}
