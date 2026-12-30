"use client";

import BillingPeriodsListPage from "@/components/modules/billing/BillingPeriodsListPage";

export default function HrbpHeadBillingPeriodsPage() {
  return <BillingPeriodsListPage basePath="/hrbp-head" showBulkDownload readOnly />;
}
