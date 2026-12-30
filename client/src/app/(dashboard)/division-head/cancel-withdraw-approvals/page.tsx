"use client";

import CancelWithdrawApprovalsQueue from "@/components/modules/shared/CancelWithdrawApprovalsQueue";

export default function CancelWithdrawApprovalsPage() {
  return (
    <CancelWithdrawApprovalsQueue
      title="Division Head — Withdrawal & Cancellation Approvals"
      description="Review and decide pending candidate cancellation and withdrawal requests raised by Division ER / HRBP."
      endpoint="/onboarding/division/cancel-withdraw-approvals"
      category="CANCEL_WITHDRAW"
    />
  );
}
