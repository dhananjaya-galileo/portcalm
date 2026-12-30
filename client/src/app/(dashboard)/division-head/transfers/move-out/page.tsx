"use client";

import { LogOut } from "lucide-react";
import { TransferPendingList } from "@/components/modules/shared/transfer/TransferPendingList";
import { getMoveOutPendingApproval, getMoveOutHistory } from "@/api/transfer";

export default function DivisionHeadMoveOutListPage() {
  return (
    <TransferPendingList
      title="Move-Out Approvals"
      description="Move-Out checklists awaiting your approval"
      icon={LogOut}
      emptyMessage="No Move-Out approvals pending"
      fetcher={getMoveOutPendingApproval}
      actionLabel="Review"
      actionHref={(t) => `/division-head/transfers/move-out/${t.id}`}
      historyFetcher={getMoveOutHistory}
      historyEmptyMessage="No Move-Out checklists reviewed yet"
      historyActionLabel="View"
    />
  );
}
