"use client";

import { useState } from "react";
import DieUploadPage from "@/components/modules/visa/shared/pages/DieUploadPage";
import DieViewPage from "@/components/modules/visa/shared/pages/DieViewPage";

export default function DieUploadWithView({
  batchId,
  pcecRefNo,
  batchType,
}: {
  batchId: string;
  pcecRefNo?: string;
  batchType?: string;
}) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [uploadRefreshKey, setUploadRefreshKey] = useState(0);

  return (
    <div className="space-y-6">
      <DieUploadPage
        batchId={batchId}
        pcecRefNo={pcecRefNo}
        batchType={
          (batchType as "CANDIDATE" | "EMPLOYEE" | "DEPENDANT") || "CANDIDATE"
        }
        refreshKey={uploadRefreshKey}
        onUploadSuccess={() => setRefreshKey((k) => k + 1)}
      />
      <DieViewPage
        batchId={batchId}
        pcecRefNo={pcecRefNo}
        batchType={batchType}
        readOnly
        refreshKey={refreshKey}
        onEntryChanged={() => setUploadRefreshKey((k) => k + 1)}
      />
    </div>
  );
}
