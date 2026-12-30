"use client";

import VisaTeamHeadListLayout from "@/components/modules/visa/shared/ui/VisaTeamHeadListLayout";
import PendingPage from "@/components/modules/visa/shared/pages/PendingPage";
import ApprovedPage from "@/components/modules/visa/shared/pages/ApprovePage";
import RevertedPage from "@/components/modules/visa/shared/pages/RevertedPage";
import TotalPage from "@/components/modules/visa/shared/pages/TotalPage";
import { getVisaHeadCandidatesByStatus, getSuperAdminVisaCandidates, exportVisaHeadCandidatesExcel, exportVisaTeamCandidatesExcel } from "@/api/visa-head";
import { getVisaTeamCandidates, getVisaTeamCandidatesPaginated } from "@/api/visa-team";
import LEWorkorderPage from "@/components/modules/visa/shared/pages/LEWorkorderPage";
import PcecPage from "@/components/modules/visa/shared/pages/PcecPage";
import DiePage from "@/components/modules/visa/shared/pages/DiePage";
import HcuPage from "@/components/modules/visa/shared/pages/HcuPage";
import PassportAcknowledgementPage from "@/components/modules/visa/shared/pages/PassportAcknowledgementPage";
import RvPage from "@/components/modules/visa/shared/pages/RvPage";
import RvRequestBatchPage from "@/components/modules/visa/shared/pages/RvRequestBatchPage";
import RvPenaltyPage from "@/components/modules/visa/shared/pages/RvPenaltyPage";
import BalancePeriodPage from "@/components/modules/visa/shared/pages/BalancePeriodPage";
import PoliceClearancePage from "@/components/modules/visa/shared/pages/PoliceClearancePage";

const TABLE_PAGE_FILTERS = [
  "total",
  "pending",
  "approved",
  "reverted",
  "hcu",
  "hcu-booking",
  "hcu-status",
  "passport-acknowledgement",
  "rv",
  "rv-request-batch",
  "rv-penalty",
  "balance-period",
];

type FilterType =
  | "total"
  | "pending"
  | "approved"
  | "reverted"
  | "le-workorder"
  | "pcec"
  | "die"
  | "hcu";

export default function VisaFilterPageContent({
  filter,
  basePath,
}: {
  filter: string;
  basePath: string;
}) {
  const normalized = filter.toLowerCase().trim().replace(/^le_/, "le-");
  const isTablePage = TABLE_PAGE_FILTERS.includes(normalized);

  const isVisaHead = basePath === "/visa/team-head" || basePath === "/super-admin/visa";
  const isVisaTeam = basePath === "/visa/team";

  const content =
    normalized === "total" ? (
      <TotalPage
        baseRoute={`${basePath}/total`}
        exportFn={
          isVisaHead ? (filters) => exportVisaHeadCandidatesExcel("all", filters) :
          isVisaTeam ? (filters) => exportVisaTeamCandidatesExcel("all", filters) :
          undefined
        }
      />
    ) : normalized === "pending" ? (
      <PendingPage
        baseRoute={`${basePath}/pending`}
        fetchCandidatesFn={
          basePath === "/super-admin/visa"
            ? (filters) => getSuperAdminVisaCandidates("PENDING", filters?.stageFilter)
            : undefined
        }
        serverFetchFn={
          isVisaTeam
            ? (status, page, pageSize, pendingPoliceClearance, filters) =>
                getVisaTeamCandidatesPaginated(status, page, pageSize, pendingPoliceClearance, filters)
            : undefined
        }
        exportFn={
          isVisaHead ? (filters) => exportVisaHeadCandidatesExcel("PENDING", filters) :
          isVisaTeam ? (filters) => exportVisaTeamCandidatesExcel("PENDING", filters) :
          undefined
        }
      />
    ) : normalized === "approved" ? (
      <ApprovedPage
        baseRoute={`${basePath}/approved`}
        fetchCandidatesFn={
          basePath === "/super-admin/visa"
            ? (filters) => getSuperAdminVisaCandidates("APPROVED", filters?.stageFilter)
            : undefined
        }
        exportFn={
          isVisaHead ? (filters) => exportVisaHeadCandidatesExcel("APPROVED", filters) :
          isVisaTeam ? (filters) => exportVisaTeamCandidatesExcel("APPROVED", filters) :
          undefined
        }
      />
    ) : normalized === "le-workorder" ? (
      <LEWorkorderPage readOnly={basePath.startsWith("/super-admin")} />
    ) : normalized === "pcec" ? (
      <PcecPage readOnly={basePath.startsWith("/super-admin")} />
    ) : normalized === "die" ? (
      <DiePage readOnly={basePath.startsWith("/super-admin")} />
    ) : normalized === "passport-acknowledgement" ? (
      <div className="space-y-6">
        <PassportAcknowledgementPage readOnly={basePath.startsWith("/super-admin")} />
      </div>
    ) : normalized === "police-clearance" ? (
      <div className="space-y-6">
        <PoliceClearancePage readOnly={basePath.startsWith("/super-admin")} />
      </div>
    ) : normalized === "rv" ? (
      <div className="space-y-6">
        <RvPage readOnly={basePath.startsWith("/super-admin")} />
      </div>
    ) : normalized === "rv-request-batch" ? (
      <div className="space-y-6">
        <RvRequestBatchPage basePath={basePath} readOnly={basePath.startsWith("/super-admin")} />
      </div>
    ) : normalized === "rv-penalty" ? (
      <div className="space-y-6">
        {/* Visa Team Head and Super Admin manage penalties; only Super Admin adds them by hand */}
        <RvPenaltyPage
          basePath={basePath}
          readOnly={basePath !== "/visa/team-head" && basePath !== "/super-admin/visa"}
          canAdd={basePath === "/super-admin/visa"}
        />
      </div>
    ) : normalized === "balance-period" ? (
      <div className="space-y-6">
        <BalancePeriodPage basePath={basePath} />
      </div>
    ) : normalized === "hcu" ||
      normalized === "hcu-booking" ||
      normalized === "hcu-status" ? (
      <HcuPage readOnly={basePath.startsWith("/super-admin")} />
    ) : (
      <RevertedPage
        baseRoute={`${basePath}/reverted`}
        exportFn={
          isVisaHead ? (filters) => exportVisaHeadCandidatesExcel("RETURNED", filters) :
          isVisaTeam ? (filters) => exportVisaTeamCandidatesExcel("RETURNED", filters) :
          undefined
        }
      />
    );

  if (isTablePage) {
    return content;
  }

  return (
    <VisaTeamHeadListLayout
      filter={normalized as FilterType}
      backHref={basePath}
    >
      {content}
    </VisaTeamHeadListLayout>
  );
}
