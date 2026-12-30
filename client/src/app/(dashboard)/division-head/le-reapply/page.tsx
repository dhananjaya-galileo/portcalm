"use client";

import { LeReapplyApprovalPage } from "@/components/modules/le-reapply/LeReapplyApprovalPage";
import {
  getLeReapplyEventsForApproval,
  actOnLeReapplyApproval,
  getLeReapplyApprovalHistory,
} from "@/api/division-head";

export default function DivisionHeadLeReapplyPage() {
  return (
    <LeReapplyApprovalPage
      fetchEvents={getLeReapplyEventsForApproval}
      actOnEvent={actOnLeReapplyApproval}
      fetchHistory={getLeReapplyApprovalHistory}
    />
  );
}
