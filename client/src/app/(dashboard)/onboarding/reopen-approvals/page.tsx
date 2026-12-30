"use client";

import CancelWithdrawApprovalsQueue from "@/components/modules/shared/CancelWithdrawApprovalsQueue";

export default function OnboardingHeadReopenApprovalsPage() {
  return (
    <CancelWithdrawApprovalsQueue
      title="Onboarding Head — Reopen Application Approvals"
      description="Review and decide pending local application reopen requests submitted by Division Head or forwarded after Division Head approval."
      endpoint="/onboarding/cancel-withdraw-approvals"
      category="REOPEN"
    />
  );
}
