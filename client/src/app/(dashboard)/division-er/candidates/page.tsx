import CandidateListPage from "@/components/modules/candidate/candidates";
import React, { Suspense } from "react";

export default function Page() {
  return (
    <Suspense fallback={<div className="p-6">Loading candidates...</div>}>
      <CandidateListPage />
    </Suspense>
  );
}
