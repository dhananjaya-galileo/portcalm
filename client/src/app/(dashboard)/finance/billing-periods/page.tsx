"use client";

import BillingPeriodsListPage from "@/components/modules/billing/BillingPeriodsListPage";
import { useIsFirstStepRole } from "@/components/modules/billing/BillingReviewTabs";
import { Role } from "@/constants/roles";
import { useAuthStore } from "@/store/auth/auth.store";

export default function FinanceBillingPeriodsPage() {
  const userRole = useAuthStore((s) => s.auth?.user?.role) as Role | undefined;
  const isFinanceUser = userRole === Role.FINANCE_TEAM || userRole === Role.FINANCE_HEAD;
  const isFirstStep = useIsFirstStepRole(isFinanceUser ? userRole : undefined);
  return (
    <BillingPeriodsListPage
      basePath="/finance"
      showApprovedTab
      showCorrectionTab={isFirstStep}
      showHistoryTab={isFinanceUser}
      showBulkDownload={isFinanceUser}
    />
  );
}
