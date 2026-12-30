"use client";

import { useEffect, useMemo, useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import {
  Users, Target, Eye, ChevronRight, UserPlus, Calendar, Clock,
  CheckCircle2, AlertTriangle, Building, FileText, Download,
  Briefcase, ShieldCheck, UserCheck, UserCog, BadgeCheck,
} from "lucide-react";
import { HrPageShell } from "@/components/modules/hrbp/HrPageShell";
import { useHrRole } from "@/hooks/useHrRole";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import {
  STATS_CARD_URL_PARAMS,
  StatsCardBanner,
} from "@/components/common/useStatsCardFilter";
import { useHrbpHeadStatsCard } from "@/components/modules/hrbp-head/useHrbpHeadStatsCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import PaginationComponent from "@/components/modules/hrbp/ui/PaginationComponent";
import Skeleton from "@/components/modules/hrbp/ui/Skeleton";
import ReusableTable from "@/components/modules/hrbp/ui/ReusableTable";
import {
  useHrbpHeadStore,
  type HrbpHeadCandidate,
  type HrbpHeadStore,
} from "@/store/hrbp-head/hrbpHeadStore";
import { getDivisions, type Division } from "@/api/hrbp";
import { getHrbpHeadCandidates } from "@/api/hrbp-head";
import { slugify } from "@/utils/slug-id";
import { runHrMasterCandidateExport } from "@/components/modules/hrbp/utils/runHrMasterExport";
import {
  buildExportDateRangeParams,
  HrExportDateRangeFilter,
} from "@/components/modules/hrbp/ui/HrExportDateRangeFilter";
import { HrFilterActions } from "@/components/modules/hrbp/ui/HrFilterActions";
import {
  countActiveFlags,
  useHrAppliedFilters,
} from "@/components/modules/hrbp/ui/useHrAppliedFilters";

type DateFilterMode = "all" | "day" | "month";

const CANDIDATE_LIST_FILTERS = {
  search: "",
  statusFilter: "all",
  candidateTypeFilter: "all",
  divisionFilter: "all",
  subDivisionFilter: "all",
  nationalityFilter: "all",
  fromDate: "",
  toDate: "",
  divisionHeadDateMode: "all" as DateFilterMode,
  divisionHeadDateValue: "",
};

function countCandidateActiveFilters(filters: typeof CANDIDATE_LIST_FILTERS) {
  return countActiveFlags([
    filters.statusFilter !== "all",
    filters.candidateTypeFilter !== "all",
    filters.divisionFilter !== "all",
    filters.subDivisionFilter !== "all",
    filters.nationalityFilter !== "all",
    filters.search !== "",
    filters.fromDate !== "",
    filters.toDate !== "",
    filters.divisionHeadDateMode !== "all",
  ]);
}

/** Converts a day ("YYYY-MM-DD") or month ("YYYY-MM") picker value into an
 * inclusive from/to ISO range, sent to the backend as createdFrom/createdTo
 * to filter by divisionHeadApprovedAt. */
function getDivisionHeadDateRange(
  mode: DateFilterMode,
  value: string,
): { from?: string; to?: string } {
  if (mode === "day" && value) {
    return { from: `${value}T00:00:00`, to: `${value}T23:59:59.999` };
  }
  if (mode === "month" && value) {
    const [year, month] = value.split("-").map(Number);
    if (!year || !month) return {};
    const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
    const end = new Date(year, month, 0, 23, 59, 59, 999);
    return { from: start.toISOString(), to: end.toISOString() };
  }
  return {};
}

export interface CandidatesListViewProps {
  /** Route prefix for this scope's candidate pages (e.g. "/hrbp-head" or "/client-service"). */
  basePath?: string;
  /** Store hook providing the candidate-list slice; swap to reuse this UI for another scope. */
  useStore?: () => Pick<
    HrbpHeadStore,
    "candidates" | "candidatesTotal" | "loading" | "error" | "fetchCandidates" | "clearError"
  >;
  /** Raw (unpaginated) candidate fetch, used to collect ids for export. */
  listCandidatesRaw?: typeof getHrbpHeadCandidates;
  /** Division master list for filter dropdowns. */
  getDivisionsFn?: typeof getDivisions;
  /** Show the "Export" action. Off for scopes without a sanctioned export (e.g. Client Service — the export format includes NIC/bank/salary columns). */
  enableExport?: boolean;
  /** Nationality options; the Nationality filter is shown only when provided. */
  getNationalitiesFn?: () => Promise<string[]>;
}

function HrbpHeadCandidatesPageContent({
  basePath = "/hrbp-head",
  useStore = useHrbpHeadStore,
  listCandidatesRaw = getHrbpHeadCandidates,
  getDivisionsFn = getDivisions,
  enableExport = true,
  getNationalitiesFn,
}: CandidatesListViewProps) {
  const router = useRouter();
  const { roleLabel } = useHrRole();

  const {
    candidates,
    candidatesTotal,
    loading,
    error,
    fetchCandidates,
    clearError
  } = useStore();

  const {
    draft: filters,
    patchDraft,
    applied,
    applyFilters,
    clearFilters,
    applyVersion,
    hasPendingChanges,
  } = useHrAppliedFilters(CANDIDATE_LIST_FILTERS, STATS_CARD_URL_PARAMS);
  const { statsCardOn, statsCardParams, statsCardLabel, clearStatsCard } =
    useHrbpHeadStatsCard();
  // A stat card sets its own records and date: the list's date filters are off.
  const dateScope = (filters: typeof CANDIDATE_LIST_FILTERS) => {
    if (statsCardParams) return statsCardParams;
    const divisionHeadDateRange = getDivisionHeadDateRange(
      filters.divisionHeadDateMode,
      filters.divisionHeadDateValue,
    );
    return {
      ...buildExportDateRangeParams(filters.fromDate, filters.toDate),
      createdFrom: divisionHeadDateRange.from,
      createdTo: divisionHeadDateRange.to,
    };
  };

  // Pagination state — page lives in the URL (like the other filters) so
  // it survives a refresh, is shareable, and Back lands on the same page.
  const { getNumber, setParams } = useUrlFilters();
  const currentPage = getNumber("page", 1);
  const setCurrentPage = (page: number) => setParams({ page });
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [divisionsMaster, setDivisionsMaster] = useState<Division[]>([]);
  const [nationalityOptions, setNationalityOptions] = useState<string[]>([]);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (!getNationalitiesFn) return;
    let cancelled = false;
    getNationalitiesFn()
      .then((data) => !cancelled && setNationalityOptions(data))
      .catch(() => {
        // Filter options are optional.
      });
    return () => {
      cancelled = true;
    };
  }, [getNationalitiesFn]);

  useEffect(() => {
    const loadDivisions = async () => {
      try {
        const res = await getDivisionsFn();
        setDivisionsMaster(Array.isArray(res?.data) ? res.data : []);
      } catch {
        setDivisionsMaster([]);
      }
    };
    void loadDivisions();
  }, [getDivisionsFn]);

  // Fetch candidates from backend with server-side filters/pagination
  useEffect(() => {
    fetchCandidates({
      page: currentPage,
      limit: itemsPerPage,
      search: applied.search.trim() || undefined,
      status: applied.statusFilter as any,
      candidateType: applied.candidateTypeFilter as any,
      divisionCode: applied.divisionFilter,
      subDivisionCode: applied.subDivisionFilter,
      nationality: applied.nationalityFilter,
      ...dateScope(applied),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchCandidates, currentPage, itemsPerPage, applyVersion, applied, statsCardParams]);

  // Calculate pipeline stats
  const pipelineStats = useMemo(() => {
    const totalCandidates = candidates.length;

    // By status
    const inProgress = candidates.filter(c => c.status === "IN_PROGRESS").length;
    const completed = candidates.filter(c => c.status === "APPROVED").length;
    const pending = candidates.filter(c => c.status === "PENDING").length;
    const rejected = candidates.filter(c => c.status === "REJECTED").length;

    // By type - Calculate directly from candidates array
    const local = candidates.filter(c => c.candidateType === 'LOCAL').length;
    const expat = candidates.filter(c => c.candidateType === 'EXPAT').length;

    // By current role - Calculate directly from candidates array
    const divisionEr = candidates.filter(c => c.currentRole === 'DIVISION_ER').length;
    const divisionHead = candidates.filter(c => c.currentRole === 'DIVISION_HEAD').length;
    const hrbp = candidates.filter(c => c.currentRole === 'HRBP').length;

    return {
      totalCandidates,
      inProgress,
      completed,
      pending,
      rejected,
      local,
      expat,
      divisionEr,
      divisionHead,
      hrbp
    };
  }, [candidates]);

  // Filter options
  const statuses = ["all", "IN_PROGRESS", "APPROVED", "PENDING", "REJECTED"];
  const divisionOptions = useMemo(() => {
    return divisionsMaster
      .map((division) => ({
        code: (division.productCode as string) || division.divisionCode,
        name:
          division.divisionName ||
          (typeof division.companyName === "string" && division.companyName) ||
          ((division.productCode as string) || division.divisionCode),
      }))
      .filter((item) => Boolean(item.code))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [divisionsMaster]);
  const totalPages = Math.max(1, Math.ceil(candidatesTotal / itemsPerPage));
  const visibleSubDivisions = useMemo(() => {
    const allFromMaster = divisionsMaster.flatMap((division) =>
      (division.subDivisions || [])
        .map((sub) => ({ code: sub.lobCode, name: sub.lobName }))
        .filter((sub): sub is { code: string; name: string } => Boolean(sub.code)),
    );

    const fromMaster =
      filters.divisionFilter === "all"
        ? Array.from(new Map(allFromMaster.map((s) => [s.code, s])).values())
        : Array.from(
          new Map(
            (divisionsMaster.find(
              (division) =>
                ((division.productCode as string) || division.divisionCode) ===
                filters.divisionFilter,
            )?.subDivisions || [])
              .map((sub) => ({ code: sub.lobCode, name: sub.lobName }))
              .filter((sub): sub is { code: string; name: string } => Boolean(sub.code))
              .map((s) => [s.code, s]),
          ).values(),
        );

    // Fallback for role-scoped division APIs that do not include subDivisions.
    const fallbackFromCandidates = Array.from(
      new Map(
        candidates
          .filter(
            (candidate) =>
              filters.divisionFilter === "all" ||
              candidate.divisionCode === filters.divisionFilter,
          )
          .filter((candidate) => Boolean(candidate.subDivisionCode))
          .map((candidate) => [
            candidate.subDivisionCode as string,
            { code: candidate.subDivisionCode as string, name: candidate.subDivisionName || (candidate.subDivisionCode as string) },
          ]),
      ).values(),
    );

    let unique = fromMaster.length > 0 ? fromMaster : fallbackFromCandidates;
    if (fromMaster.length > 0 && fallbackFromCandidates.length > 0) {
      const mergedMap = new Map(unique.map((s) => [s.code, s]));
      fallbackFromCandidates.forEach((s) => {
        if (!mergedMap.has(s.code)) {
          mergedMap.set(s.code, s);
        }
      });
      unique = Array.from(mergedMap.values());
    }

    return unique.sort((a, b) => a.code.localeCompare(b.code));
  }, [divisionsMaster, filters.divisionFilter, candidates]);

  useEffect(() => {
    if (filters.subDivisionFilter === "all") return;
    if (!visibleSubDivisions.some(sub => sub.code === filters.subDivisionFilter)) {
      patchDraft({ subDivisionFilter: "all" });
    }
  }, [visibleSubDivisions, filters.subDivisionFilter, patchDraft]);

  const handleItemsPerPageChange = (value: number) => {
    setItemsPerPage(value);
    setCurrentPage(1);
  };

  const activeFiltersCount = countCandidateActiveFilters(applied);

  const handleApplyFilters = () => {
    // applyFilters() already resets the URL's page param to 1.
    applyFilters();
  };

  const handleClearFilters = () => {
    // clearFilters() already clears the URL, including the page param.
    clearFilters();
  };

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);

      const response = await listCandidatesRaw({
        page: 1,
        limit: 10000,
        search: applied.search.trim() || undefined,
        divisionCode: applied.divisionFilter,
        subDivisionCode: applied.subDivisionFilter,
        nationality: applied.nationalityFilter,
        status: applied.statusFilter !== "all" ? (applied.statusFilter as any) : undefined,
        candidateType: applied.candidateTypeFilter as "LOCAL" | "EXPAT" | "all",
        ...dateScope(applied),
      });

      const payload = response?.data;
      const items = Array.isArray(payload) ? payload : payload?.items || [];
      const exportIds = items
        .map((candidate: { id?: string }) => candidate.id)
        .filter((id): id is string => Boolean(id));

      // Nothing behind the card: without ids the export below would be unfiltered.
      if (statsCardOn && exportIds.length === 0) return;

      await runHrMasterCandidateExport("hrbp-head", {
        candidateIds: exportIds.length ? exportIds : undefined,
        sheetName: "Candidate Management",
        filenamePrefix: "hrbp_head_candidate_management",
      });
    } catch {
      // Export failed silently
    } finally {
      setIsExporting(false);
    }
  };

  // Get role badge color
  const getRoleColor = (role: string) => {
    switch (role) {
      case 'DIVISION_ER':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'DIVISION_HEAD':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'HRBP':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'HRBP_HEAD':
        return 'bg-green-100 text-green-800 border-green-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  // Get status badge color
  const getStatusColor = (status: string) => {
    switch (status?.toUpperCase()) {
      case "IN_PROGRESS":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "COMPLETED":
        return "bg-green-100 text-green-800 border-green-200";
      case "PENDING":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "REJECTED":
        return "bg-red-100 text-red-800 border-red-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  // Get status icon
  const getStatusIcon = (status: string) => {
    switch (status?.toUpperCase()) {
      case "IN_PROGRESS":
        return <Clock className="h-3.5 w-3.5 mr-1" />;
      case "COMPLETED":
        return <CheckCircle2 className="h-3.5 w-3.5 mr-1" />;
      case "PENDING":
        return <AlertTriangle className="h-3.5 w-3.5 mr-1" />;
      case "REJECTED":
        return <AlertTriangle className="h-3.5 w-3.5 mr-1" />;
      default:
        return null;
    }
  };

  // Get candidate type badge color
  const getCandidateTypeColor = (type: 'LOCAL' | 'EXPAT') => {
    switch (type) {
      case 'LOCAL':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'EXPAT':
        return 'bg-indigo-100 text-indigo-800 border-indigo-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  // Get role icon
  const getRoleIcon = (role: string) => {
    switch (role) {
      case 'DIVISION_ER':
        return <UserCheck className="h-3.5 w-3.5 mr-1" />;
      case 'DIVISION_HEAD':
        return <UserCog className="h-3.5 w-3.5 mr-1" />;
      case 'HRBP':
        return <Briefcase className="h-3.5 w-3.5 mr-1" />;
      case 'HRBP_HEAD':
        return <BadgeCheck className="h-3.5 w-3.5 mr-1" />;
      default:
        return null;
    }
  };

  // Handle view details
  const handleViewDetails = (candidate: HrbpHeadCandidate) => {
    const base = `${basePath}/candidates/${candidate.id}?name=${encodeURIComponent(
      slugify((candidate.candidateName || "").toString())
    )}`;
    router.push(base);
  };

  // Define table columns
  const tableColumns = [
    {
      key: "candidateName",
      header: "Candidate Name",
      render: (item: HrbpHeadCandidate) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center">
            <UserPlus className="h-4 w-4 text-blue-600" />
          </div>
          <div>
            <div className="font-medium text-gray-900 text-sm">
              {item.candidateName}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "employeeNo",
      header: "Employee No",
      render: (item: HrbpHeadCandidate) => (
        <span className="text-gray-700 text-sm font-mono">{item.employeeNo || "-"}</span>
      ),
    },
    {
      key: "email",
      header: "Email ID",
      render: (item: HrbpHeadCandidate) => (
        <span className="text-gray-700 text-sm">{item.email || "-"}</span>
      ),
    },
    {
      key: "division",
      header: "Division",
      render: (item: HrbpHeadCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{item.divisionName || "N/A"}</span>
        </div>
      ),
    },
    {
      key: "subdivision",
      header: "Sub Division",
      render: (item: HrbpHeadCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{item.subDivisionName|| "N/A"}</span>
        </div>
      ),
    },
    {
      key: "candidateType",
      header: "Type",
      render: (item: HrbpHeadCandidate) => (
        <Badge
          variant="outline"
          className={`rounded-md text-xs font-medium py-1 px-2.5 ${getCandidateTypeColor(item.candidateType)}`}
        >
          {item.candidateType}
        </Badge>
      ),
    },
    // Shown with the Nationality filter — Client Service only, not HRBP Head.
    ...(getNationalitiesFn
      ? [
          {
            key: "nationality",
            header: "Nationality",
            render: (item: HrbpHeadCandidate) => (
              <span className="text-gray-700 text-sm">{item.nationality || "N/A"}</span>
            ),
          },
        ]
      : []),
    // {
    //   key: "currentRole",
    //   header: "Current Role",
    //   render: (item: HrbpHeadCandidate) => (
    //     <Badge
    //       variant="outline"
    //       className={`rounded-md text-xs font-medium py-1 px-2.5 flex items-center ${getRoleColor(item.currentRole)}`}
    //     >
    //       {getRoleIcon(item.currentRole)}
    //       {item.currentRole?.replace('_', ' ')}
    //     </Badge>
    //   ),
    // },
    // {
    //   key: "currentStepOrder",
    //   header: "Step",
    //   render: (item: HrbpHeadCandidate) => (
    //     <Badge className="bg-gray-100 text-gray-800 border-gray-200 rounded-md text-xs font-medium py-1 px-2.5">
    //       Step {item.currentStepOrder}
    //     </Badge>
    //   ),
    // },
    {
      key: "status",
      header: "Status",
      render: (item: HrbpHeadCandidate) => (
        <div className="flex items-center gap-1.5">
          {getStatusIcon(item.status)}
          <Badge
            variant="outline"
            className={`rounded-md text-xs font-medium py-1 px-2.5 ${getStatusColor(item.status)}`}
          >
            {item.status?.replace('_', ' ')}
          </Badge>
        </div>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (item: HrbpHeadCandidate) => (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              handleViewDetails(item);
            }}
            className="group/btn rounded-md border-blue-200 text-blue-700 hover:bg-blue-50 hover:text-blue-800 hover:border-blue-300 text-xs h-8 px-3"
          >
            <div className="flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5" />
              View
              <ChevronRight className="h-3.5 w-3.5 group-hover/btn:translate-x-0.5 transition-transform" />
            </div>
          </Button>
        </div>
      ),
    },
  ];

  // Stats cards configuration
  const statsCards = [
    {
      title: "Total Candidates",
      count: pipelineStats.totalCandidates,
      icon: Users,
      color: "bg-blue-50 text-blue-700",
      bgColor: "bg-blue-50",
      borderColor: "border-blue-100",
      textColor: "text-blue-900",
      iconColor: "text-blue-500"
    },
    {
      title: "In Progress",
      count: pipelineStats.inProgress,
      icon: Target,
      color: "bg-amber-50 text-amber-700",
      bgColor: "bg-amber-50",
      borderColor: "border-amber-100",
      textColor: "text-amber-900",
      iconColor: "text-amber-500"
    },
    {
      title: "Completed",
      count: pipelineStats.completed,
      icon: CheckCircle2,
      color: "bg-green-50 text-green-700",
      bgColor: "bg-green-50",
      borderColor: "border-green-100",
      textColor: "text-green-900",
      iconColor: "text-green-500"
    },
    {
      title: "Local",
      count: pipelineStats.local,
      icon: UserCheck,
      color: "bg-emerald-50 text-emerald-700",
      bgColor: "bg-emerald-50",
      borderColor: "border-emerald-100",
      textColor: "text-emerald-900",
      iconColor: "text-emerald-500"
    },
    {
      title: "Expat",
      count: pipelineStats.expat,
      icon: ShieldCheck,
      color: "bg-indigo-50 text-indigo-700",
      bgColor: "bg-indigo-50",
      borderColor: "border-indigo-100",
      textColor: "text-indigo-900",
      iconColor: "text-indigo-500"
    }
  ];

  // Role-based stats cards
  const roleStatsCards = [
    {
      title: "Division ER",
      count: pipelineStats.divisionEr,
      icon: UserCheck,
      color: "bg-blue-50 text-blue-700",
      bgColor: "bg-blue-50",
      borderColor: "border-blue-100",
      textColor: "text-blue-900",
      iconColor: "text-blue-500"
    },
    {
      title: "Division Head",
      count: pipelineStats.divisionHead,
      icon: UserCog,
      color: "bg-purple-50 text-purple-700",
      bgColor: "bg-purple-50",
      borderColor: "border-purple-100",
      textColor: "text-purple-900",
      iconColor: "text-purple-500"
    },
    {
      title: "HRBP",
      count: pipelineStats.hrbp,
      icon: Briefcase,
      color: "bg-amber-50 text-amber-700",
      bgColor: "bg-amber-50",
      borderColor: "border-amber-100",
      textColor: "text-amber-900",
      iconColor: "text-amber-500"
    }
  ];

  // Show skeleton while loading
  if (loading && !candidates.length) {
    return <Skeleton />;
  }

  return (
    <HrPageShell
      title={`${roleLabel} - Candidate Management`}
      description="Track and manage all candidates across the approval pipeline"
      roleBadge
    >
      <div className="space-y-6">
        {statsCardOn && (
          <StatsCardBanner label={statsCardLabel} onClear={clearStatsCard} />
        )}
        {/* Main Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {statsCards.map((card) => (
            <div
              key={card.title}
              className={`rounded-2xl border ${card.borderColor} ${card.bgColor} bg-white/50 backdrop-blur-sm shadow-sm p-4 space-y-2`}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-gray-600 uppercase tracking-wider">
                    {card.title}
                  </p>
                  <p className={`text-2xl font-bold ${card.textColor} mt-1`}>
                    {card.count}
                  </p>
                </div>
                <div className={`p-2 rounded-lg ${card.color}`}>
                  <card.icon className="h-4 w-4" />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Role-based Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {roleStatsCards.map((card) => (
            <div
              key={card.title}
              className={`rounded-2xl border ${card.borderColor} ${card.bgColor} bg-white/50 backdrop-blur-sm shadow-sm p-4 space-y-2`}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-gray-600 uppercase tracking-wider">
                    {card.title}
                  </p>
                  <p className={`text-2xl font-bold ${card.textColor} mt-1`}>
                    {card.count}
                  </p>
                </div>
                <div className={`p-2 rounded-lg ${card.color}`}>
                  <card.icon className="h-4 w-4" />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Main Content */}
        <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
          <div className="mx-auto max-w-7xl space-y-6">
            {/* Search and Filters */}
            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
              <div className="flex items-start justify-between gap-4 mb-6">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center">
                    <Users className="h-5 w-5 text-blue-600" />
                  </div>
                  <div>
                    <h1 className="text-2xl font-bold text-gray-900">
                      All Candidates
                    </h1>
                    <p className="text-gray-600 text-sm mt-1">
                      View and manage all candidates in the approval pipeline
                    </p>
                  </div>
                </div>
                {enableExport && (
                  <Button
                    className="bg-blue-600 hover:bg-blue-700 text-white"
                    onClick={handleExportExcel}
                    disabled={isExporting || loading}
                  >
                    <Download className={`h-4 w-4 mr-2 ${isExporting ? "animate-bounce" : ""}`} />
                    {isExporting ? "Exporting..." : "Export"}
                  </Button>
                )}
              </div>

              {/* Search and Filter Row */}
              <div className="space-y-4">
                {/* Search Bar */}
                <div className="flex items-center gap-3">
                  <div className="flex-1 relative">
                    <input
                      type="text"
                      placeholder="Search candidates by name or ID..."
                      value={filters.search}
                      onChange={(e) => patchDraft({ search: e.target.value })}
                      className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition"
                    />
                    <Users className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                  </div>
                </div>

                {/* Filter Dropdowns */}
                <div className={`grid grid-cols-1 gap-3 ${getNationalitiesFn ? "md:grid-cols-3 xl:grid-cols-6" : "md:grid-cols-5"}`}>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Status
                    </label>
                    <select
                      value={filters.statusFilter}
                      onChange={(e) => patchDraft({ statusFilter: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                    >
                      {statuses.map((status) => (
                        <option key={status as string} value={status as string}>
                          {status === "all" ? "All Statuses" : (status as string).replace('_', ' ')}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Candidate Type
                    </label>
                    <select
                      value={filters.candidateTypeFilter}
                      onChange={(e) => patchDraft({ candidateTypeFilter: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                    >
                      <option value="all">All Types</option>
                      <option value="LOCAL">Local</option>
                      <option value="EXPAT">Expat</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Division
                    </label>
                    <select
                      value={filters.divisionFilter}
                      onChange={(e) => {
                        patchDraft({
                          divisionFilter: e.target.value,
                          subDivisionFilter: "all",
                        });
                      }}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                    >
                      <option value="all">All Divisions</option>
                      {divisionOptions.map((division) => (
                        <option key={division.code} value={division.code}>
                          {division.code} — {division.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Subdivision
                    </label>
                    <select
                      value={filters.subDivisionFilter}
                      onChange={(e) => patchDraft({ subDivisionFilter: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                    >
                      <option value="all">All Subdivisions</option>
                      {visibleSubDivisions.map((sub) => (
                        <option key={sub.code} value={sub.code}>
                          {sub.code} — {sub.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {getNationalitiesFn && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Nationality
                      </label>
                      <select
                        value={filters.nationalityFilter}
                        onChange={(e) => patchDraft({ nationalityFilter: e.target.value })}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                      >
                        <option value="all">All Nationalities</option>
                        {filters.nationalityFilter !== "all" &&
                          !nationalityOptions.includes(filters.nationalityFilter) && (
                            <option value={filters.nationalityFilter}>
                              {filters.nationalityFilter}
                            </option>
                          )}
                        {nationalityOptions.map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {!statsCardOn && (
                    <HrExportDateRangeFilter
                      fromDate={filters.fromDate}
                      toDate={filters.toDate}
                      onFromDateChange={(value) => patchDraft({ fromDate: value })}
                      onToDateChange={(value) => patchDraft({ toDate: value })}
                    />
                  )}
                </div>

                {!statsCardOn && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Division Head Approved
                      </label>
                      <select
                        value={filters.divisionHeadDateMode}
                        onChange={(e) => {
                          const mode = e.target.value as DateFilterMode;
                          patchDraft({ divisionHeadDateMode: mode, divisionHeadDateValue: "" });
                        }}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                      >
                        <option value="all">All Time</option>
                        <option value="day">Day</option>
                        <option value="month">Month</option>
                      </select>
                    </div>
                    {filters.divisionHeadDateMode === "day" && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Select Day
                        </label>
                        <input
                          type="date"
                          value={filters.divisionHeadDateValue}
                          onChange={(e) => patchDraft({ divisionHeadDateValue: e.target.value })}
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                        />
                      </div>
                    )}
                    {filters.divisionHeadDateMode === "month" && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Select Month
                        </label>
                        <input
                          type="month"
                          value={filters.divisionHeadDateValue}
                          onChange={(e) => patchDraft({ divisionHeadDateValue: e.target.value })}
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                        />
                      </div>
                    )}
                  </div>
                )}

                <HrFilterActions
                  resultCount={candidatesTotal}
                  resultLabel="candidates found"
                  activeFiltersCount={activeFiltersCount}
                  hasPendingChanges={hasPendingChanges}
                  loading={loading}
                  onApply={handleApplyFilters}
                  onClear={handleClearFilters}
                />
              </div>
            </div>

            {/* Error State */}
            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-4">
                <div className="flex items-start gap-3">
                  <div className="shrink-0">
                    <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center">
                      <AlertTriangle className="h-5 w-5 text-red-600" />
                    </div>
                  </div>
                  <div className="flex-1">
                    <h3 className="font-medium text-red-800">Error loading data</h3>
                    <p className="text-sm text-red-600 mt-1">{error}</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      clearError();
                      fetchCandidates();
                    }}
                    className="text-red-700 border-red-200 hover:bg-red-50"
                  >
                    Retry
                  </Button>
                </div>
              </div>
            )}

            {/* Candidates Table */}
            {!error && (
              <Card className="border border-gray-200 bg-white shadow-sm">
                <CardContent className="p-0">
                  <ReusableTable
                    data={candidates}
                    columns={tableColumns}
                    emptyMessage={
                      applied.search ||
                        applied.statusFilter !== "all" ||
                        applied.candidateTypeFilter !== "all" ||
                        applied.divisionFilter !== "all" ||
                        applied.subDivisionFilter !== "all" ||
                        applied.nationalityFilter !== "all" ||
                        applied.fromDate !== "" ||
                        applied.toDate !== ""
                        ? "No candidates match your current filters. Try adjusting your search criteria."
                        : "No candidates found in the system."
                    }
                    loading={loading}
                    hoverEffect={true}
                    striped={true}
                    onRowClick={(item: any) => {
                      handleViewDetails(item as HrbpHeadCandidate);
                    }}
                  />
                </CardContent>
              </Card>
            )}

            {/* Pagination */}
            <PaginationComponent
              currentPage={currentPage}
              totalPages={totalPages}
              itemsPerPage={itemsPerPage}
              totalItems={candidatesTotal}
              onPageChange={setCurrentPage}
              onItemsPerPageChange={handleItemsPerPageChange}
              itemsPerPageOptions={[5, 8, 10, 12, 16, 20]}
              showItemsPerPage={true}
              showInfo={true}
              className="border-t border-gray-100 pt-4"
            />
          </div>
        </div>
      </div>
    </HrPageShell>
  );
}

/**
 * Candidates list — shared by HRBP Head and Client Service Head/Team (fully
 * view-only). Pass basePath/useStore/listCandidatesRaw/getDivisionsFn to
 * point it at a different scope's data, and enableExport={false} where no
 * sanctioned export exists for that scope.
 */
export default function CandidatesListView(props: CandidatesListViewProps) {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <HrbpHeadCandidatesPageContent {...props} />
    </Suspense>
  );
}
