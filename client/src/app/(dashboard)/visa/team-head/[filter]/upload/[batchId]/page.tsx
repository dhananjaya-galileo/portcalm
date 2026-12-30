import DieUploadWithView from "@/components/modules/visa/shared/pages/DieUploadWithView";
import VisaTeamHeadListLayout from "@/components/modules/visa/shared/ui/VisaTeamHeadListLayout";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ filter: string; batchId: string }>;
  searchParams: Promise<{ pcecRefNo?: string; batchType?: string }>;
}) {
  const { filter, batchId } = await params;
  const { pcecRefNo, batchType } = await searchParams;

  return (
    <VisaTeamHeadListLayout
      filter={filter as "die"}
      backHref="/visa/team-head/die"
      backLabel="Back to DIE"
      pageTitle="DIE - Upload Cover Letter"
    >
      <DieUploadWithView
        batchId={batchId}
        pcecRefNo={pcecRefNo || undefined}
        batchType={batchType}
      />
    </VisaTeamHeadListLayout>
  );
}
