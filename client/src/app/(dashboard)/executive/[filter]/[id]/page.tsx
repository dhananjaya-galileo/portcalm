import { redirect } from "next/navigation";
import ExecutiveCandidateDetailPage from "@/components/modules/executive/ExecutiveCandidateDetailPage";
import { extractId } from "@/utils/slug-id";

const VALID_FILTERS = ["total", "pending", "approved", "reverted"];

export default async function Page({
  params,
}: {
  params: Promise<{ filter: string; id: string }>;
}) {
  const { filter, id } = await params;
  const normalized = filter.toLowerCase().trim();
  const backPath = `/executive/${normalized}`;
  const cleanId = extractId(id);

  if (!VALID_FILTERS.includes(normalized)) {
    redirect("/404");
  }

  return (
    <ExecutiveCandidateDetailPage
      id={cleanId}
      backPath={backPath}
      filter={normalized}
    />
  );
}
