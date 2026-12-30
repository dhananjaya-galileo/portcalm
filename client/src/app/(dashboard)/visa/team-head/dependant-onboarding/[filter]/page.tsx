import { redirect } from "next/navigation";
import DependantOnboardingListPage from "@/components/common/dependant-onboarding/DependantOnboardingListPage";
import type { DependantStatusFilter } from "@/api/dependant-onboarding";

const VALID_FILTERS: DependantStatusFilter[] = [
  "pending",
  "approved",
  "reverted",
  "corrections",
  "total",
];

export default async function Page({
  params,
}: {
  params: Promise<{ filter: string }>;
}) {
  const { filter } = await params;
  const normalized = filter.toLowerCase().trim() as DependantStatusFilter;

  if (!VALID_FILTERS.includes(normalized)) {
    redirect("/404");
  }

  return (
    <DependantOnboardingListPage
      status={normalized}
      basePath={`/visa/team-head/dependant-onboarding/${normalized}`}
    />
  );
}
