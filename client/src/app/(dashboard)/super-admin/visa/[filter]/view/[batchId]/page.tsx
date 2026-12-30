import DieViewPage from "@/components/modules/visa/shared/pages/DieViewPage";
import RvRequestBatchViewPage from "@/components/modules/visa/shared/pages/RvRequestBatchViewPage";
import RvPenaltyDetailPage from "@/components/modules/visa/shared/pages/RvPenaltyDetailPage";
import VisaTeamHeadListLayout from "@/components/modules/visa/shared/ui/VisaTeamHeadListLayout";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ filter: string; batchId: string }>;
  searchParams: Promise<{ pcecRefNo?: string; requestNo?: string; batchType?: string }>;
}) {
  const { filter, batchId } = await params;
  const { pcecRefNo, requestNo, batchType } = await searchParams;
  const normalized = filter?.toLowerCase().trim();

  if (normalized === "rv-penalty") {
    return (
      <div className="p-4 md:p-6">
        <RvPenaltyDetailPage penaltyId={batchId} basePath="/super-admin/visa" />
      </div>
    );
  }

  if (normalized === "rv-request-batch") {
    return (
      <div className="p-4 md:p-6">
        <RvRequestBatchViewPage
          batchId={batchId}
          requestNo={requestNo || undefined}
          batchType={batchType || undefined}
          readOnly
        />
      </div>
    );
  }

  return (
    <VisaTeamHeadListLayout
      filter={filter as "die"}
      backHref="/super-admin/visa/die"
      backLabel="Back to DIE"
      pageTitle={`DIE Batch${pcecRefNo ? ` - ${pcecRefNo}` : ""}`}
    >
      <DieViewPage batchId={batchId} pcecRefNo={pcecRefNo || undefined} batchType={batchType} readOnly />
    </VisaTeamHeadListLayout>
  );
}
