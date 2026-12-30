import { redirect } from "next/navigation";
import ExecutiveCandidatesListPage from "@/components/modules/executive/pages/ExecutiveCandidatesListPage";
import type { ExecutiveFilter } from "@/components/modules/executive/pages/ExecutiveCandidatesListPage";

const VALID_FILTERS: ExecutiveFilter[] = [
  "total",
  "pending",
  "approved",
  "reverted",
];

export default async function FilterPage({
  params,
}: {
  params: Promise<{ filter: string }>;
}) {
  const { filter } = await params;
  const normalized = filter.toLowerCase().trim() as ExecutiveFilter;

  if (!VALID_FILTERS.includes(normalized)) {
    redirect("/404");
  }

  return <ExecutiveCandidatesListPage filter={normalized} />;
}
