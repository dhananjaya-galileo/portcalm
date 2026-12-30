"use client";

import { useParams } from "next/navigation";
import RehireCandidateDetailView from "@/components/modules/rehire-compliance/RehireCandidateDetailView";

export default function HrManagerRehireCandidateDetailPage() {
  const params = useParams();
  const id = params.id as string;

  return <RehireCandidateDetailView candidateId={id} backHref="/hr-manager/rehire-reopen-approvals" />;
}
