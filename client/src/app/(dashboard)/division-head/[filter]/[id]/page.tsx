import Details from "@/components/modules/division-head/details/DetailPage.tsx";
import { extractId } from "@/utils/slug-id";


export default async function Page({
  params,
}: {
  params: Promise<{ filter: string; id: string }>;
}) {
  const { filter, id } = await params;
  const normalized = filter.toLowerCase().trim();

  // Determine the correct back path based on the filter
  const backPath = `/division-head/${normalized}`;
const cleanId = extractId(id);
  return <Details id={cleanId} backPath={backPath} />;
}