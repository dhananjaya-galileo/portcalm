"use client";

import BillingPeriodsListPage from "@/components/modules/billing/BillingPeriodsListPage";

export default function SuperAdminBillingPeriodsPage() {
  return <BillingPeriodsListPage basePath="/super-admin" showBulkDownload />;
}
