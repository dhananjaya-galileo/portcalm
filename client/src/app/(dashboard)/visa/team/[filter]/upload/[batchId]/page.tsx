"use client";

import { useState } from "react";
import DieUploadPage from "@/components/modules/visa/shared/pages/DieUploadPage";
import DieViewPage from "@/components/modules/visa/shared/pages/DieViewPage";
import VisaTeamHeadListLayout from "@/components/modules/visa/shared/ui/VisaTeamHeadListLayout";
import { use } from "react";

export default function Page({
  params,
  searchParams,
}: {
  params: Promise<{ filter: string; batchId: string }>;
  searchParams: Promise<{ pcecRefNo?: string; batchType?: string }>;
}) {
  const { filter, batchId } = use(params);
  const { pcecRefNo, batchType } = use(searchParams);
  const [refreshKey, setRefreshKey] = useState(0);
  const [uploadRefreshKey, setUploadRefreshKey] = useState(0);

  return (
    <VisaTeamHeadListLayout
      filter={filter as "die"}
      backHref="/visa/team/die"
      backLabel="Back to DIE"
      pageTitle="DIE - Upload Cover Letter"
    >
      <div className="space-y-6">
        <DieUploadPage
          batchId={batchId}
          pcecRefNo={pcecRefNo || undefined}
          batchType={(batchType as "CANDIDATE" | "EMPLOYEE" | "DEPENDANT") || "CANDIDATE"}
          refreshKey={uploadRefreshKey}
          onUploadSuccess={() => setRefreshKey((k) => k + 1)}
        />
        <DieViewPage
          batchId={batchId}
          pcecRefNo={pcecRefNo || undefined}
          batchType={batchType}
          refreshKey={refreshKey}
          readOnly
          onEntryChanged={() => setUploadRefreshKey((k) => k + 1)}
        />
      </div>
    </VisaTeamHeadListLayout>
  );
}
