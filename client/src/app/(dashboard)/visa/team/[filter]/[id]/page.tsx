import VisaTeamHeadTotalDetailsPage from "@/components/modules/visa/shared/details/VisaTeamHeadTotalDetailsPage";
import VisaTeamHeadPendingDetailsPage from "@/components/modules/visa/shared/details/VisaTeamHeadPendingDetailsPage";
import VisaTeamHeadApprovedDetailsPage from "@/components/modules/visa/shared/details/VisaTeamHeadApprovedDetailsPage";
import VisaTeamHeadReturnedDetailsPage from "@/components/modules/visa/shared/details/VisaTeamHeadReturnedDetailsPage";
import PcecBatchDetailsPage from "@/components/modules/visa/shared/details/PcecBatchDetailsPage";

export default async function Page({
  params,
}: {
  params: Promise<{ filter: string; id: string }>;
}) {
  const { filter, id } = await params;
  const normalized = filter.toLowerCase().trim().replace(/^le_/, "le-");

  switch (normalized) {
    case "pending":
      return <VisaTeamHeadPendingDetailsPage id={id} filter={normalized} />;

    case "approved":
      return <VisaTeamHeadApprovedDetailsPage id={id} filter={normalized} />;

    case "returned":
    case "reverted":
      return (
        <VisaTeamHeadReturnedDetailsPage
          id={id}
          filter={normalized === "reverted" ? "reverted" : normalized}
        />
      );

    case "total":
      return <VisaTeamHeadTotalDetailsPage id={id} filter={normalized} />;

    case "pcec":
      return <PcecBatchDetailsPage id={id} filter={normalized} />;

    default:
      return (
        <div className="p-6 text-red-600">Invalid Details Route: {filter}</div>
      );
  }
}
