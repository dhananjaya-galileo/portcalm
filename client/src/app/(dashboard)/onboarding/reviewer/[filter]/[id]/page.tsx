import OnboardingReviewerPendingDetailsPage from "@/components/modules/role-onboarding/reviewer/details/OnboardingReviewerPendingDetailsPage";
import OnboardingReviewerTotalDetailsPage from "@/components/modules/role-onboarding/reviewer/details/OnboardingReviewerTotalDetailsPage";

export default async function Page({
  params,
}: {
  params: Promise<{ filter: string; id: string }>;
}) {
  const { filter, id } = await params;
  const normalized = filter.toLowerCase().trim();

  switch (normalized) {
    case "pending":
      return <OnboardingReviewerPendingDetailsPage id={id} />;

    case "approved":
    case "reverted":
    case "total":
      return <OnboardingReviewerTotalDetailsPage id={id} />;

    default:
      return <div className="p-6 text-red-600">Invalid Details Route</div>;
  }
}
