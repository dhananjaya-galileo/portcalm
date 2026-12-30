import { redirect } from "next/navigation";
import PoeaTablePage from "@/components/modules/visa/poea-processor/pages/PoeaTablePage";
import type { PoeaStatus } from "@/api/visa-poea";

const VALID_FILTERS = ["total", "pending", "approved", "reverted"];

const FILTER_CONFIG: Record<
  string,
  {
    title: string;
    description: string;
    status?: PoeaStatus;
    emptyMessage: string;
  }
> = {
  total: {
    title: "POEA - Total",
    description: "View all POEA visa applications",
    emptyMessage: "No POEA applications found.",
  },
  pending: {
    title: "POEA - Pending",
    description: "POEA applications waiting for your action",
    status: "PENDING",
    emptyMessage: "No pending POEA applications.",
  },
  approved: {
    title: "POEA - Approved",
    description: "POEA applications you have approved",
    status: "APPROVED",
    emptyMessage: "No approved POEA applications.",
  },
  reverted: {
    title: "POEA - Reverted",
    description: "POEA applications returned for correction",
    status: "RETURNED",
    emptyMessage: "No reverted POEA applications.",
  },
};

export default async function PoeaFilterPage({
  params,
}: {
  params: Promise<{ filter: string }>;
}) {
  const { filter } = await params;
  const normalized = filter?.toLowerCase()?.trim() ?? "total";

  // Backward compat: /visa/poea/[id] -> redirect to /visa/poea/total/[id]
  if (!VALID_FILTERS.includes(normalized)) {
    redirect(`/visa/poea/total/${filter}`);
  }

  const config = FILTER_CONFIG[normalized];

  return (
    <PoeaTablePage
      title={config.title}
      description={config.description}
      status={config.status}
      filter={normalized}
      emptyMessage={config.emptyMessage}
    />
  );
}
