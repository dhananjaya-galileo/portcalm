import BillingPeriodReportsPage from "@/components/modules/visa/shared/BillingPeriodReportsPage";

export default function DivisionErBillingPeriodReportsPage() {
  return <BillingPeriodReportsPage basePath="/division-er" allowedCategories={["LEP", "RVP", "ONB", "HRM"]} readonlyFields hideGenerate />;
}
