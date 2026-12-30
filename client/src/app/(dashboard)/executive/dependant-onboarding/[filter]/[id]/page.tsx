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
      backPath={`/executive/dependant-onboarding/${filter}`}
      allowReject={true}
    />
  );
}
