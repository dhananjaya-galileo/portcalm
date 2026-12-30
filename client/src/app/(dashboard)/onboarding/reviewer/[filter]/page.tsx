import { redirect } from "next/navigation";
import TotalPage from "@/components/modules/role-onboarding/reviewer/pages/TotalPage";
import PendingPage from "@/components/modules/role-onboarding/reviewer/pages/PendingPage";
import RevertPage from "@/components/modules/role-onboarding/reviewer/pages/RevertPage";
import ApprovePage from "@/components/modules/role-onboarding/reviewer/pages/ApprovePage";

export default async function FilterPage({
  params,
}: {
  params: Promise<{ filter: string }>;
}) {
  const { filter } = await params;
  const normalized = filter.toLowerCase().trim();

  switch (normalized) {
    case "total":
      return <TotalPage />;
    case "pending":
      return <PendingPage />;
    case "approved":
      return <ApprovePage />;
    case "reverted":
      return <RevertPage />;
    default:
      redirect("/404");
  }
}
