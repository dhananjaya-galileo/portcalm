import SuperAdminCandidateDetailPage from "@/components/modules/super-admin/SuperAdminCandidateDetailPage";
import { extractId } from "@/utils/slug-id";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const cleanId = extractId(id);
  const backPath = "/super-admin/candidates";

  return (
    <SuperAdminCandidateDetailPage id={cleanId} backPath={backPath} />
  );
}
