import BillingPeriodReportsPage from "@/components/modules/visa/shared/BillingPeriodReportsPage";

export default function OnboardingBillingPeriodReportsPage() {
  return <BillingPeriodReportsPage basePath="/onboarding" allowedCategories={["LEP", "RVP", "ONB", "HRM"]} viewOnly />;
}
