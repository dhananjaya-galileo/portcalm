"use client";

import CancelWithdrawApprovalsQueue from "@/components/modules/shared/CancelWithdrawApprovalsQueue";

export default function DivisionHeadReopenApprovalsPage() {
  return (
    <CancelWithdrawApprovalsQueue
      title="Division Head — Reopen Application Approvals"
      description="Review and approve pending application reopen requests raised by Division ER before forwarding to Visa Team Head (Expat) or Onboarding Team Head (Local)."
      endpoint="/onboarding/division/cancel-withdraw-approvals"
      category="REOPEN"
    />
  );
}
