"use client";

import { LogIn } from "lucide-react";
import { TransferPendingList } from "@/components/modules/shared/transfer/TransferPendingList";
import { getMoveInPending, getMoveInHistory } from "@/api/transfer";

export default function DivisionErMoveInListPage() {
  return (
    <TransferPendingList
      title="Move-In Forms"
      description="Employees transferring into your subdivision"
      icon={LogIn}
      emptyMessage="No Move-In forms pending"
      fetcher={getMoveInPending}
      actionLabel="Complete Move-In"
      actionHref={(t) => `/division-er/transfers/move-in/${t.id}`}
      historyFetcher={getMoveInHistory}
      historyEmptyMessage="No Move-In forms submitted yet"
      historyActionLabel="View"
    />
  );
}
