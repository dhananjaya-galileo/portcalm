import DependantOnboardingDetailPage from "@/components/common/dependant-onboarding/DependantOnboardingDetailPage";

export default async function Page({
  params,
}: {
  params: Promise<{ filter: string; id: string }>;
}) {
  const { filter, id } = await params;

  return (
    <DependantOnboardingDetailPage
      formId={id}
      backPath={`/visa/team-head/dependant-onboarding/${filter}`}
      allowReject={false}
    />
  );
}
