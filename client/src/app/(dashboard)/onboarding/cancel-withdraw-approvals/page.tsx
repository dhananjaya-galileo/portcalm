"use client";

import CancelWithdrawApprovalsQueue from "@/components/modules/shared/CancelWithdrawApprovalsQueue";

export default function OnboardingHeadCancelWithdrawApprovalsPage() {
  return (
    <CancelWithdrawApprovalsQueue
      title="Onboarding Head — Withdrawal & Cancellation Approvals"
      description="Review and decide pending candidate withdrawal and cancellation requests initiated by Division Head for local applications."
      endpoint="/onboarding/cancel-withdraw-approvals"
      category="CANCEL_WITHDRAW"
    />
  );
}
