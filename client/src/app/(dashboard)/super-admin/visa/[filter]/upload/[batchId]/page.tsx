import DieUploadPage from "@/components/modules/visa/shared/pages/DieUploadPage";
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
      filter={filter}
      backHref="/super-admin/visa/die"
      backLabel="Back to DIE"
      pageTitle="DIE - Upload Cover Letter"
    >
      <DieUploadPage
        batchId={batchId}
        pcecRefNo={pcecRefNo || undefined}
        batchType={(batchType as "CANDIDATE" | "EMPLOYEE") || "CANDIDATE"}
        readOnly
      />
    </VisaTeamHeadListLayout>
  );
}
