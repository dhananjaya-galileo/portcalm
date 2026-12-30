import OnboardingApproverPendingDetailsPage from "@/components/modules/role-onboarding/approver/details/OnboardingApproverPendingDetailsPage";
import OnboardingApproverTotalDetailsPage from "@/components/modules/role-onboarding/approver/details/OnboardingApproverTotalDetailsPage";

export default async function Page({
  params,
}: {
  params: Promise<{ filter: string; id: string }>;
}) {
  const { filter, id } = await params;
  const normalized = filter.toLowerCase().trim();

  switch (normalized) {
    case "pending":
      return <OnboardingApproverPendingDetailsPage id={id} />;

    case "approved":
    case "reverted":
    case "total":
      return <OnboardingApproverTotalDetailsPage id={id} />;

    default:
      return <div className="p-6 text-red-600">Invalid Details Route</div>;
  }
}
