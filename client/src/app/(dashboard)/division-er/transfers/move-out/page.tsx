"use client";

import { LogOut } from "lucide-react";
import { TransferPendingList } from "@/components/modules/shared/transfer/TransferPendingList";
import { getMoveOutPending, getMoveOutHistory } from "@/api/transfer";

export default function DivisionErMoveOutListPage() {
  return (
    <TransferPendingList
      title="Move-Out Checklists"
      description="Employees transferring out of your subdivision"
      icon={LogOut}
      emptyMessage="No Move-Out checklists pending"
      fetcher={getMoveOutPending}
      actionLabel="Complete Checklist"
      actionHref={(t) => `/division-er/transfers/move-out/${t.id}`}
      historyFetcher={getMoveOutHistory}
      historyEmptyMessage="No Move-Out checklists submitted yet"
      historyActionLabel="View"
    />
  );
}
