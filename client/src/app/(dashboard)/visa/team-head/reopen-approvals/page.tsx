"use client";

import CancelWithdrawApprovalsQueue from "@/components/modules/shared/CancelWithdrawApprovalsQueue";

export default function VisaHeadReopenApprovalsPage() {
  return (
    <CancelWithdrawApprovalsQueue
      title="Visa Head — Reopen Application Approvals"
      description="Review and decide pending expat application reopen requests submitted by Division Head or forwarded after Division Head approval."
      endpoint="/visa/visa-team-head/cancel-withdraw-approvals"
      category="REOPEN"
    />
  );
}
