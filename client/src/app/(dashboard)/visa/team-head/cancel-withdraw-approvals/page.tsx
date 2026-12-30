"use client";

import CancelWithdrawApprovalsQueue from "@/components/modules/shared/CancelWithdrawApprovalsQueue";

export default function VisaHeadCancelWithdrawApprovalsPage() {
  return (
    <CancelWithdrawApprovalsQueue
      title="Visa Head — Withdrawal & Cancellation Approvals"
      description="Review and decide pending candidate withdrawal and cancellation requests initiated by Division Head for expat applications."
      endpoint="/visa/visa-team-head/cancel-withdraw-approvals"
      category="CANCEL_WITHDRAW"
    />
  );
}
