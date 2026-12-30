"use client";

import BillingPeriodsListPage from "@/components/modules/billing/BillingPeriodsListPage";

export default function OnboardingBillingPeriodsPage() {
  return <BillingPeriodsListPage basePath="/onboarding" showBulkDownload readOnly />;
}
