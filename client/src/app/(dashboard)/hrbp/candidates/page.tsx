"use client";

import { useEffect, useMemo, useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import {
  Users,
  Target,
  Eye,
  ChevronRight,
  UserPlus,
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Building,
  FileText,
  Download,
} from "lucide-react";
import { HrPageShell } from "@/components/modules/hrbp/HrPageShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import PaginationComponent from "../../../../components/modules/hrbp/ui/PaginationComponent";
import Skeleton from "../../../../components/modules/hrbp/ui/Skeleton";
import ReusableTable from "../../../../components/modules/hrbp/ui/ReusableTable";
import {
  useHrbpStore,
  type OnboardingCandidate,
} from "../../../../store/hrbp/hrbpStore";
import { getDivisions, getHrbpOnboardingCandidates, type Division } from "@/api/hrbp";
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
import { useUrlFilters } from "@/hooks/useUrlFilters";

type DateFilterMode = "all" | "day" | "month";

const CANDIDATE_LIST_FILTERS = {
  search: "",
  divisionFilter: "all",
  subDivisionFilter: "all",
  statusFilter: "all",
  candidateTypeFilter: "all",
  fromDate: "",
  toDate: "",
  divisionHeadDateMode: "all" as DateFilterMode,
  divisionHeadDateValue: "",
};

function countCandidateActiveFilters(filters: typeof CANDIDATE_LIST_FILTERS) {
  return countActiveFlags([
    filters.divisionFilter !== "all",
    filters.subDivisionFilter !== "all",
    filters.statusFilter !== "all",
    filters.candidateTypeFilter !== "all",
    filters.search !== "",
    filters.fromDate !== "",
    filters.toDate !== "",
    filters.divisionHeadDateMode !== "all",
  ]);
}

/** Converts a day ("YYYY-MM-DD") or month ("YYYY-MM") picker value into an
 * inclusive createdFrom/createdTo range for the backend. Despite the param
 * names, the backend filters by the candidate's Division Head approval date. */
function getDivisionHeadDateRange(
  mode: DateFilterMode,
  value: string,
): { createdFrom?: string; createdTo?: string } {
  if (mode === "day" && value) {
    return { createdFrom: `${value}T00:00:00`, createdTo: `${value}T23:59:59.999` };
  }
  if (mode === "month" && value) {
    const [year, month] = value.split("-").map(Number);
    if (!year || !month) return {};
    const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
    const end = new Date(year, month, 0, 23, 59, 59, 999);
    return { createdFrom: start.toISOString(), createdTo: end.toISOString() };
  }
  return {};
}

function HrCandidatesPageContent() {
  const router = useRouter();

  const {
    onboardingCandidates,
    onboardingCandidatesTotal,
    loading,
    error,
    fetchOnboardingCandidates,
    clearError,
  } = useHrbpStore();

  const {
    draft: filters,
    patchDraft,
    applied,
    applyFilters,
    clearFilters,
    applyVersion,
    hasPendingChanges,
  } = useHrAppliedFilters(CANDIDATE_LIST_FILTERS);

  // Pagination state — page lives in the URL (like the other filters) so
  // it survives a refresh, is shareable, and Back lands on the same page.
  const { getNumber, setParams } = useUrlFilters();
  const currentPage = getNumber("page", 1);
  const setCurrentPage = (page: number) => setParams({ page });
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [divisionsMaster, setDivisionsMaster] = useState<Division[]>([]);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    const loadDivisions = async () => {
      try {
        const res = await getDivisions();
        setDivisionsMaster(Array.isArray(res?.data) ? res.data : []);
      } catch {
        setDivisionsMaster([]);
      }
    };
    void loadDivisions();
  }, []);

  useEffect(() => {
    fetchOnboardingCandidates({
      page: currentPage,
      limit: itemsPerPage,
      search: applied.search.trim() || undefined,
      divisionCode: applied.divisionFilter,
      subDivisionCode: applied.subDivisionFilter,
      status: applied.statusFilter,
      candidateType: applied.candidateTypeFilter as any,
      ...buildExportDateRangeParams(applied.fromDate, applied.toDate),
      ...getDivisionHeadDateRange(applied.divisionHeadDateMode, applied.divisionHeadDateValue),
    });
  }, [
    fetchOnboardingCandidates,
    currentPage,
    itemsPerPage,
    applyVersion,
    applied,
  ]);

  const [pipelineStats, setPipelineStats] = useState({
    totalCandidates: 0,
    inPipeline: 0,
    approved: 0,
    offerSent: 0,
    joined: 0,
  });

  useEffect(() => {
    setPipelineStats(prev => ({ ...prev, totalCandidates: onboardingCandidatesTotal }));
    
    const fetchActualStats = async () => {
      try {
        const baseParams = {
          limit: 1,
          search: applied.search.trim() || undefined,
          divisionCode: applied.divisionFilter,
          subDivisionCode: applied.subDivisionFilter,
          candidateType: applied.candidateTypeFilter as any,
        };

        const [inProgressRes, approvedRes, offerSentRes] = await Promise.all([
          getHrbpOnboardingCandidates({ ...baseParams, status: "IN_PROGRESS" }),
          getHrbpOnboardingCandidates({ ...baseParams, status: "APPROVED" }),
          getHrbpOnboardingCandidates({ ...baseParams, stepOrders: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] }),
        ]);

        const getCount = (res: any) => {
          if (res && res.data && typeof res.data === 'object' && !Array.isArray(res.data) && 'total' in res.data) {
            return res.data.total;
          }
          if (res && res.data && Array.isArray(res.data)) {
            return res.data.length;
          }
          return 0;
        };

        const approvedCount = getCount(approvedRes);

        setPipelineStats(prev => ({
          ...prev,
          inPipeline: getCount(inProgressRes),
          approved: approvedCount,
          offerSent: getCount(offerSentRes),
          joined: approvedCount,
        }));
      } catch (error) {
        console.error("Failed to fetch actual stats:", error);
      }
    };
    
    void fetchActualStats();
  }, [
    onboardingCandidatesTotal,
    applyVersion,
    applied,
  ]);

  const divisionOptions = useMemo(() => {
    return divisionsMaster
      .map((division) => ({
        code: (division.productCode as string) || division.divisionCode,
        name:
          (typeof division.companyName === "string" && division.companyName) ||
          ((division.productCode as string) || division.divisionCode),
      }))
      .filter((item) => Boolean(item.code))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [divisionsMaster]);

  const statuses = ["all", "IN_PROGRESS", "APPROVED", "PENDING", "REJECTED"];
  const totalPages = Math.max(1, Math.ceil(onboardingCandidatesTotal / itemsPerPage));
  const visibleSubDivisions = useMemo(() => {
    const allFromMaster = divisionsMaster.flatMap((division) =>
      (division.subDivisions || [])
        .map((sub) => sub.lobCode)
        .filter((code): code is string => Boolean(code)),
    );

    const fromMaster =
      filters.divisionFilter === "all"
        ? Array.from(new Set(allFromMaster))
        : Array.from(
            new Set(
              (divisionsMaster.find(
                (division) =>
                  ((division.productCode as string) || division.divisionCode) ===
                  filters.divisionFilter,
              )?.subDivisions || [])
                .map((sub) => sub.lobCode)
                .filter((code): code is string => Boolean(code)),
            ),
          );

    // Fallback for role-scoped division APIs that do not include subDivisions.
    const fallbackFromCandidates = Array.from(
      new Set(
        onboardingCandidates
          .filter(
            (candidate: OnboardingCandidate) =>
              filters.divisionFilter === "all" ||
              candidate.divisionCode === filters.divisionFilter,
          )
          .map((candidate: OnboardingCandidate) => candidate.subDivisionCode)
          .filter((code): code is string => Boolean(code)),
      ),
    );

    const unique = fromMaster.length > 0 ? fromMaster : fallbackFromCandidates;
    return unique.sort();
  }, [divisionsMaster, filters.divisionFilter, onboardingCandidates]);

  useEffect(() => {
    if (filters.subDivisionFilter === "all") return;
    if (!visibleSubDivisions.includes(filters.subDivisionFilter)) {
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

      const response = await getHrbpOnboardingCandidates({
        page: 1,
        limit: 10000,
        search: applied.search.trim() || undefined,
        divisionCode: applied.divisionFilter,
        subDivisionCode: applied.subDivisionFilter,
        status: applied.statusFilter,
        candidateType: applied.candidateTypeFilter as "LOCAL" | "EXPAT" | "all",
        ...buildExportDateRangeParams(applied.fromDate, applied.toDate),
        ...getDivisionHeadDateRange(applied.divisionHeadDateMode, applied.divisionHeadDateValue),
      });

      const payload = response?.data;
      const items = Array.isArray(payload) ? payload : payload?.items || [];
      const exportIds = items
        .map((candidate: { id?: string }) => candidate.id)
        .filter((id): id is string => Boolean(id));

      await runHrMasterCandidateExport("hrbp", {
        candidateIds: exportIds.length ? exportIds : undefined,
        sheetName: "Candidate Management",
        filenamePrefix: "candidate_management",
      });
    } catch {
      // Export failed silently
    } finally {
      setIsExporting(false);
    }
  };

  // Get stage badge color
  const getStageColor = (stage: string) => {
    switch (stage?.toUpperCase()) {
      case "OFFER ACCEPTED":
        return "bg-green-100 text-green-800 border-green-200";
      case "DOCUMENT SUBMISSION":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "BACKGROUND CHECK":
        return "bg-purple-100 text-purple-800 border-purple-200";
      case "INTERVIEW SCHEDULED":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "ONBOARDING COMPLETED":
        return "bg-emerald-100 text-emerald-800 border-emerald-200";
      case "ON HOLD":
        return "bg-gray-100 text-gray-800 border-gray-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  // Get status badge color
  const getStatusColor = (status: string) => {
    switch (status?.toUpperCase()) {
      case "ACTIVE":
        return "bg-green-100 text-green-800 border-green-200";
      case "INACTIVE":
        return "bg-red-100 text-red-800 border-red-200";
      case "PENDING":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "IN_PROGRESS":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "APPROVED":
        return "bg-emerald-100 text-emerald-800 border-emerald-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  // Get status icon
  const getStatusIcon = (status: string) => {
    switch (status?.toUpperCase()) {
      case "ACTIVE":
        return <CheckCircle2 className="h-3.5 w-3.5 mr-1" />;
      case "INACTIVE":
        return <AlertTriangle className="h-3.5 w-3.5 mr-1" />;
      case "PENDING":
      case "IN_PROGRESS":
        return <Clock className="h-3.5 w-3.5 mr-1" />;
      case "APPROVED":
        return <CheckCircle2 className="h-3.5 w-3.5 mr-1" />;
      default:
        return null;
    }
  };

  // Handle view details - redirect to candidate details page (not onboarding)
  const handleViewDetails = (candidate: OnboardingCandidate) => {
    const name = candidate.candidateName || candidate.fullName || "";
    const nameParam = name
      ? `?name=${encodeURIComponent(slugify(name.toString()))}`
      : "";
    router.push(`/hrbp/candidates/${candidate.id}${nameParam}`);
  };

  // Define table columns
  const tableColumns = [
    {
      key: "fullName",
      header: "Candidate Name",
      render: (item: OnboardingCandidate) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center">
            <UserPlus className="h-4 w-4 text-blue-600" />
          </div>
          <div>
            <div className="font-medium text-gray-900 text-sm">
              {item.candidateName || item.fullName}
            </div>
          </div>
        </div>
      ),
    },
    // {
    //   key: "employeeNo",
    //   header: "Employee No",
    //   render: (item: OnboardingCandidate) => (
    //     <span className="text-gray-700 text-sm font-mono">{item.employeeNo || "-"}</span>
    //   ),
    // },
    {
      key: "email",
      header: "Email ID",
      render: (item: OnboardingCandidate) => (
        <span className="text-gray-700 text-sm">{item.email || "-"}</span>
      ),
    },
    {
      key: "Mobile Number",
      header: "Mobile Number",
      render: (item: OnboardingCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">
            {item.contactNumber || item.contactNumber}
          </span>
        </div>
      ),
    },
    {
      key: "Candidate Type",
      header: "Candidate Type",
      render: (item: OnboardingCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">
            {item.candidateType || item.division}
          </span>
        </div>
      ),
    },
    {
      key: "division",
      header: "division",
      render: (item: OnboardingCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">
            {item.divisionCode || item.divisionCode}
          </span>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (item: OnboardingCandidate) => (
        <div className="flex items-center gap-1.5">
          {getStatusIcon(item.status)}
          <Badge
            variant="outline"
            className={`rounded-md text-xs font-medium py-1 px-2.5 ${getStatusColor(item.status)}`}
          >
            {item.status}
          </Badge>
        </div>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (item: OnboardingCandidate) => (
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
      iconColor: "text-blue-500",
    },
    {
      title: "In progress",
      count: pipelineStats.inPipeline,
      icon: Target,
      color: "bg-amber-50 text-amber-700",
      bgColor: "bg-amber-50",
      borderColor: "border-amber-100",
      textColor: "text-amber-900",
      iconColor: "text-amber-500",
    },
    {
      title: "Approved",
      count: pipelineStats.approved,
      icon: CheckCircle2,
      color: "bg-green-50 text-green-700",
      bgColor: "bg-green-50",
      borderColor: "border-green-100",
      textColor: "text-green-900",
      iconColor: "text-green-500",
    },
    {
      title: "Offer Sent",
      count: pipelineStats.offerSent,
      icon: FileText,
      color: "bg-purple-50 text-purple-700",
      bgColor: "bg-purple-50",
      borderColor: "border-purple-100",
      textColor: "text-purple-900",
      iconColor: "text-purple-500",
    },
    {
      title: "Joined",
      count: pipelineStats.joined,
      icon: UserPlus,
      color: "bg-emerald-50 text-emerald-700",
      bgColor: "bg-emerald-50",
      borderColor: "border-emerald-100",
      textColor: "text-emerald-900",
      iconColor: "text-emerald-500",
    },
  ];

  // Show skeleton while loading
  if (loading && !onboardingCandidates.length) {
    return <Skeleton />;
  }

  return (
    <HrPageShell
      title="Candidate Management"
      description="Streamline candidate tracking across the hiring journey"
      roleBadge
    >
      <div className="space-y-6">
        {/* Pipeline Stats Cards */}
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
                      View and manage all candidates in the system
                    </p>
                  </div>
                </div>
                <Button
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                  onClick={handleExportExcel}
                  disabled={isExporting || loading}
                >
                  <Download className={`h-4 w-4 mr-2 ${isExporting ? "animate-bounce" : ""}`} />
                  {isExporting ? "Exporting..." : "Export"}
                </Button>
              </div>

              {/* Search and Filter Row */}
              <div className="space-y-4">
                {/* Search Bar */}
                <div className="flex items-center gap-3">
                  <div className="flex-1 relative">
                    <input
                      type="text"
                      placeholder="Search candidates by name, ID, email, or designation..."
                      value={filters.search}
                      onChange={(e) => patchDraft({ search: e.target.value })}
                      className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition"
                    />
                    <Users className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                  </div>
                </div>

                {/* Filter Dropdowns */}
                <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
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
                          {division.name}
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
                        <option key={sub} value={sub}>
                          {sub}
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
                      Status
                    </label>
                    <select
                      value={filters.statusFilter}
                      onChange={(e) => patchDraft({ statusFilter: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                    >
                      {statuses.map((status) => (
                        <option key={status as string} value={status as string}>
                          {status === "all"
                            ? "All Statuses"
                            : (status as string)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <HrExportDateRangeFilter
                    fromDate={filters.fromDate}
                    toDate={filters.toDate}
                    onFromDateChange={(value) => patchDraft({ fromDate: value })}
                    onToDateChange={(value) => patchDraft({ toDate: value })}
                  />
                </div>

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

                <HrFilterActions
                  resultCount={onboardingCandidatesTotal}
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
                    <h3 className="font-medium text-red-800">
                      Error loading data
                    </h3>
                    <p className="text-sm text-red-600 mt-1">{error}</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      clearError();
                      fetchOnboardingCandidates();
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
                    data={onboardingCandidates}
                    columns={tableColumns}
                    emptyMessage={
                      applied.search ||
                        applied.divisionFilter !== "all" ||
                        applied.subDivisionFilter !== "all" ||
                        applied.statusFilter !== "all" ||
                        applied.candidateTypeFilter !== "all"
                        ? "No candidates match your current filters. Try adjusting your search criteria."
                        : "No candidates found in the system."
                    }
                    loading={loading}
                    hoverEffect={true}
                    striped={true}
                    onRowClick={(item: any) => {
                      handleViewDetails(item as OnboardingCandidate);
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
              totalItems={onboardingCandidatesTotal}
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

export default function HrCandidatesPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <HrCandidatesPageContent />
    </Suspense>
  );
}
