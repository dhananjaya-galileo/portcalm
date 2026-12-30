import { redirect } from "next/navigation";
import VisaReviewerDashboardPage from "@/components/modules/visa/visa-reviewer/VisaReviewerDashboardPage";
import VisaReviewerTotal from "@/components/modules/visa/visa-reviewer/pages/VisaReviewerTotal";
import VisaReviewerPending from "@/components/modules/visa/visa-reviewer/pages/VisaReviewerPending";
import VisaReviewerApproved from "@/components/modules/visa/visa-reviewer/pages/VisaReviewerApproved";
import VisaReviewerReverted from "@/components/modules/visa/visa-reviewer/pages/VisaReviewerReverted";

type FilterType = "total" | "pending" | "approved" | "reverted";

export default async function ReviewerFilterPage({
  params,
}: {
  params: Promise<{ filter: string }>;
}) {
  const { filter } = await params;
  const normalized = filter.toLowerCase().trim() as FilterType;

  const allowed: FilterType[] = ["total", "pending", "approved", "reverted"];
  if (!allowed.includes(normalized)) {
    redirect("/404");
  }

  const Content =
    normalized === "total"
      ? VisaReviewerTotal
      : normalized === "pending"
      ? VisaReviewerPending
      : normalized === "approved"
      ? VisaReviewerApproved
      : VisaReviewerReverted;

  return (
    <VisaReviewerDashboardPage filter={normalized}>
      <Content />
    </VisaReviewerDashboardPage>
  );
}
