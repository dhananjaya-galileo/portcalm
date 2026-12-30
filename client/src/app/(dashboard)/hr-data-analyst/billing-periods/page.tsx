import BillingPeriodsPage from "@/components/modules/visa/shared/BillingPeriodsPage";

export default function HrDataAnalystBillingPeriodsPage() {
  return (
    <BillingPeriodsPage
      basePath="/hr-data-analyst"
      restricted
      showBulkDownload
      subtitle="Manage billing periods and view reports"
    />
  );
}
