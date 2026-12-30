"use client";

import { LeReapplyApprovalPage } from "@/components/modules/le-reapply/LeReapplyApprovalPage";
import { getLeReapplyEventsForApproval, actOnLeReapplyApproval, getLeReapplyApprovalHistory } from "@/api/visa-head";

export default function VisaTeamHeadLeReapplyPage() {
  return (
    <LeReapplyApprovalPage
      fetchEvents={getLeReapplyEventsForApproval}
      actOnEvent={actOnLeReapplyApproval}
      fetchHistory={getLeReapplyApprovalHistory}
    />
  );
}
