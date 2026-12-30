"use client";

import CandidateDetailView from "@/components/modules/hrbp-head/CandidateDetailView";
import { useClientServiceStore } from "@/store/client-service/clientServiceStore";

export default function Page() {
  return <CandidateDetailView basePath="/hrbp-head/division-reports" useStore={useClientServiceStore} />;
}
