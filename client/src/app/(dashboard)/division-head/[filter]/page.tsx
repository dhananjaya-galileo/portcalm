import { redirect } from "next/navigation";
import PendingPage from "@/components/modules/division-head/pages/PendingPage";
import ApprovedPage from "@/components/modules/division-head/pages/ApprovedPage";
import RevertedPage from "@/components/modules/division-head/pages/RevertedPage";
import CorrectionsPage from "@/components/modules/division-head/pages/CorrectionsPage";
import OnboardingPage from "@/components/modules/division-head/pages/OnboardingPage";
import TotalPage from "@/components/modules/division-head/pages/TotalPage";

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
      return <ApprovedPage />;
    case "reverted":
      return <RevertedPage />;
    case "corrections":
      return <CorrectionsPage />;
    case "onboarding":
      return <OnboardingPage />;
    default:
      redirect("/404");
  }
}
