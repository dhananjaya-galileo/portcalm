import SuperAdminCandidateDetailPage from "@/components/modules/super-admin/SuperAdminCandidateDetailPage";
import { extractId } from "@/utils/slug-id";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SuperAdminCandidateDetailPage id={extractId(id)} backPath="/hr-data-analyst/candidates" readOnly />;
}
