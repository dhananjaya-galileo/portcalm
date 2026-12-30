import DieViewPage from "@/components/modules/visa/shared/pages/DieViewPage";
import DieUploadPage from "@/components/modules/visa/shared/pages/DieUploadPage";
import RvRequestBatchViewPage from "@/components/modules/visa/shared/pages/RvRequestBatchViewPage";
import RvPenaltyDetailPage from "@/components/modules/visa/shared/pages/RvPenaltyDetailPage";
import LeBatchDetailPage from "@/components/modules/visa/poea-processor/pages/LeBatchDetailPage";
import VisaTeamHeadListLayout from "@/components/modules/visa/shared/ui/VisaTeamHeadListLayout";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ filter: string; batchId: string }>;
  searchParams: Promise<{ pcecRefNo?: string; requestNo?: string; batchType?: string; status?: string }>;
}) {
  const { filter, batchId } = await params;
  const { pcecRefNo, requestNo, batchType, status } = await searchParams;
  const normalized = filter?.toLowerCase().trim();

  if (normalized === "rv-penalty") {
    return (
      <div className="p-4 md:p-6">
        <RvPenaltyDetailPage penaltyId={batchId} basePath="/visa/team-head" />
      </div>
    );
  }

  if (normalized === "rv-request-batch") {
    return (
      <div className="p-4 md:p-6">
        <RvRequestBatchViewPage batchId={batchId} requestNo={requestNo || undefined} batchType={batchType || undefined} />
      </div>
    );
  }

  if (normalized === "le-workorder") {
    return <LeBatchDetailPage />;
  }

  const isOpen = status === "OPEN";

  return (
    <VisaTeamHeadListLayout
      filter={filter as "die"}
      backHref="/visa/team-head/die"
      backLabel="Back to DIE"
      pageTitle={`DIE Batch${pcecRefNo ? ` - ${pcecRefNo}` : ""}`}
    >
      <div className="space-y-6">
        {isOpen && (
          <DieUploadPage
            batchId={batchId}
            pcecRefNo={pcecRefNo || undefined}
            batchType={(batchType as "CANDIDATE" | "EMPLOYEE") || "CANDIDATE"}
          />
        )}
        <DieViewPage batchId={batchId} pcecRefNo={pcecRefNo || undefined} batchType={batchType} />
      </div>
    </VisaTeamHeadListLayout>
  );
}
