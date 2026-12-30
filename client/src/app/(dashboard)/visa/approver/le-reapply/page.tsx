"use client";

import { LeReapplyApprovalPage } from "@/components/modules/le-reapply/LeReapplyApprovalPage";
import { getLeReapplyEventsForApproval, actOnLeReapplyApproval, getLeReapplyApprovalHistory } from "@/api/visa-approver";

export default function VisaApproverLeReapplyPage() {
  return (
    <LeReapplyApprovalPage
      fetchEvents={getLeReapplyEventsForApproval}
      actOnEvent={actOnLeReapplyApproval}
      fetchHistory={getLeReapplyApprovalHistory}
    />
  );
}
