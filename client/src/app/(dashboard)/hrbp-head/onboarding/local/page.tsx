"use client";

import { useEffect, useMemo, useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  UserPlus,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Building,
  Users,
  Download,
  Eye,
  Home,
  Briefcase,
  XCircle,
} from "lucide-react";
import PaginationComponent from "../../../../../components/modules/hrbp/ui/PaginationComponent";
import Skeleton from "../../../../../components/modules/hrbp/ui/Skeleton";
import ReusableTable from "../../../../../components/modules/hrbp/ui/ReusableTable";
import { Skeleton as LoadingSkeleton } from "@/components/ui/skeleton";
import {
  useHrbpHeadStore,
  hrbpHeadFilters,
  type HrbpHeadCandidate,
} from "../../../../../store/hrbp-head/hrbpHeadStore";
import { slugify } from "@/utils/slug-id";
import { getDivisions, type Division } from "@/api/hrbp";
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
import { LOCAL_TIMELINE_STAGES } from "@/utils/onboarding-timeline";

type DateFilterMode = "all" | "day" | "month";

const HRBP_HEAD_ONBOARDING_FILTERS = {
  search: "",
  divisionFilter: "all",
  subdivisionFilter: "all",
  statusFilter: "all",
  roleFilter: "all",
  stepOrderFilter: "all",
  stageKeyFilter: "all",
  fromDate: "",
  toDate: "",
  divisionHeadDateMode: "all" as DateFilterMode,
  divisionHeadDateValue: "",
};

const ROLE_OPTIONS = ["all", "DIVISION_ER", "DIVISION_HEAD", "HRBP", "HRBP_HEAD"];
const STEP_ORDER_OPTIONS = ["all", "0", "1", "2", "3", "4", "5", "6"];
// This page only ever shows candidates pending the HRBP Head's action, which
// is always the IN_PROGRESS state — mirrors the fixed restriction the page
// applied client-side before this moved to the backend.
const STATUS_OPTIONS = ["all", "IN_PROGRESS"];

function countHrbpHeadOnboardingActiveFilters(filters: typeof HRBP_HEAD_ONBOARDING_FILTERS) {
  return countActiveFlags([
    filters.divisionFilter !== "all",
    filters.subdivisionFilter !== "all",
    filters.roleFilter !== "all",
    filters.statusFilter !== "all",
    filters.stepOrderFilter !== "all",
    filters.stageKeyFilter !== "all",
    filters.search !== "",
    filters.fromDate !== "",
    filters.toDate !== "",
    filters.divisionHeadDateMode !== "all",
  ]);
}

/** Converts a day ("YYYY-MM-DD") or month ("YYYY-MM") picker value into an
 * inclusive from/to ISO range, used for the Division Head Approved filter
 * (sent as createdFrom/createdTo). */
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

function LocalOnboardingPageContent() {
  const router = useRouter();

  const {
    candidates: hrbpHeadCandidates,
    candidatesTotal,
    candidatesSummary,
    loading,
    error,
    fetchCandidates,
    clearError,
  } = useHrbpHeadStore();

  const {
    draft: filters,
    patchDraft,
    applied,
    applyFilters,
    clearFilters,
    applyVersion,
    hasPendingChanges,
  } = useHrAppliedFilters(HRBP_HEAD_ONBOARDING_FILTERS);

  const [divisionRows, setDivisionRows] = useState<Division[]>([]);
  const [divisionNameByCode, setDivisionNameByCode] = useState<Record<string, string>>({});
  const [divisionOptions, setDivisionOptions] = useState<string[]>([]);
  const [subDivisionNameByCode, setSubDivisionNameByCode] = useState<Record<string, string>>({});

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [isExporting, setIsExporting] = useState(false);

  const divisionHeadDateRange = useMemo(
    () => getDivisionHeadDateRange(applied.divisionHeadDateMode, applied.divisionHeadDateValue),
    [applied.divisionHeadDateMode, applied.divisionHeadDateValue],
  );

  // Fetch HRBP Head candidates whenever applied filters or page change.
  useEffect(() => {
    fetchCandidates({
      page: currentPage,
      limit: itemsPerPage,
      search: applied.search.trim() || undefined,
      divisionCode: applied.divisionFilter !== "all" ? applied.divisionFilter : undefined,
      subDivisionCode: applied.subdivisionFilter !== "all" ? applied.subdivisionFilter : undefined,
      candidateType: "LOCAL",
      status: "IN_PROGRESS",
      currentRole: applied.roleFilter !== "all" ? applied.roleFilter : undefined,
      stepOrders:
        applied.stepOrderFilter !== "all" ? [Number(applied.stepOrderFilter)] : undefined,
      stageKey: applied.stageKeyFilter !== "all" ? applied.stageKeyFilter : undefined,
      fromDate: applied.fromDate || undefined,
      toDate: applied.toDate || undefined,
      createdFrom: divisionHeadDateRange.from,
      createdTo: divisionHeadDateRange.to,
      summaryScope: "unfiltered",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, itemsPerPage, applyVersion]);

  useEffect(() => {
    let cancelled = false;
    const loadDivisionNames = async () => {
      try {
        const res = await getDivisions();
        const rows: Division[] = res?.data ?? [];
        const divisionMap: Record<string, string> = {};
        const subDivisionMap: Record<string, string> = {};

        rows.forEach((row) => {
          const divisionCode = row.divisionCode;
          const divisionName = row.divisionName ?? (row.companyName as string | undefined);

          if (divisionCode && divisionName) {
            divisionMap[divisionCode] = divisionName;
          }

          row.subDivisions?.forEach((sub) => {
            if (sub.lobCode && sub.lobName) {
              subDivisionMap[sub.lobCode] = sub.lobName;
            }
          });
        });

        if (!cancelled) {
          setDivisionRows(rows);
          setDivisionNameByCode(divisionMap);
          setSubDivisionNameByCode(subDivisionMap);
          setDivisionOptions(
            rows
              .map((row) => row.divisionCode)
              .filter((code): code is string => Boolean(code))
              .sort(),
          );
        }
      } catch {
        // Keep code fallback
      }
    };
    void loadDivisionNames();
    return () => {
      cancelled = true;
    };
  }, []);

  const subdivisionOptions = useMemo(() => {
    const unique = new Set<string>();
    divisionRows.forEach((row) => {
      if (filters.divisionFilter !== "all" && row.divisionCode !== filters.divisionFilter) return;
      row.subDivisions?.forEach((sub) => {
        if (sub.lobCode) unique.add(sub.lobCode);
      });
    });
    return Array.from(unique).sort();
  }, [divisionRows, filters.divisionFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [itemsPerPage]);

  const activeFiltersCount = countHrbpHeadOnboardingActiveFilters(applied);
  const totalPages = Math.ceil(candidatesTotal / itemsPerPage);

  const handleApplyFilters = () => {
    applyFilters();
    setCurrentPage(1);
  };

  const handleClearFilters = () => {
    clearFilters();
    setCurrentPage(1);
  };

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      await runHrMasterCandidateExport("hrbp-head", {
        search: applied.search.trim() || undefined,
        divisionCode: applied.divisionFilter !== "all" ? applied.divisionFilter : undefined,
        candidateType: "LOCAL",
        status: "IN_PROGRESS",
        currentRole: applied.roleFilter !== "all" ? applied.roleFilter : undefined,
        stepOrders:
          applied.stepOrderFilter !== "all" ? [Number(applied.stepOrderFilter)] : undefined,
        ...buildExportDateRangeParams(applied.fromDate, applied.toDate),
        createdFrom: divisionHeadDateRange.from,
        createdTo: divisionHeadDateRange.to,
        sheetName: "Local Onboarding",
        filenamePrefix: "hrbp_head_local_onboarding",
      });
    } catch {
      // Export failed silently
    } finally {
      setIsExporting(false);
    }
  };

  // Handle view details
  const handleViewDetails = (candidate: HrbpHeadCandidate) => {
  const base = `/hrbp-head/onboarding/local/${candidate.id}?name=${encodeURIComponent(
    slugify(( candidate.candidateName || "").toString())
  )}`;
  router.push(base);
};

  // Get status icon
  const getStatusIcon = (status: string) => {
    switch (status?.toUpperCase()) {
      case "IN_PROGRESS":
        return <Clock className="h-3.5 w-3.5 mr-1" />;
      case "COMPLETED":
        return <CheckCircle2 className="h-3.5 w-3.5 mr-1" />;
      case "PENDING":
        return <Clock className="h-3.5 w-3.5 mr-1" />;
      case "REJECTED":
        return <XCircle className="h-3.5 w-3.5 mr-1" />;
      default:
        return null;
    }
  };

  // Define table columns for LOCAL candidates
  const tableColumns = [
    {
      key: "candidateName",
      header: "Candidate Name",
      render: (item: HrbpHeadCandidate) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-green-100 flex items-center justify-center">
            <UserPlus className="h-4 w-4 text-green-600" />
          </div>
          <div>
            <div className="font-medium text-gray-900 text-sm">
              {item.candidateName}
            </div>
            <div className="text-xs text-gray-400 mt-0.5">
              ID: {item.id?.slice(0, 8)}...
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "division",
      header: "Division",
      render: (item: HrbpHeadCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{item.divisionName}</span>
        </div>
      ),
    },
     {
      key: "subdivision",
      header: "Sub Division",
      render: (item: HrbpHeadCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{item.subDivisionName}</span>
        </div>
      ),
    },
    {
      key: "candidateType",
      header: "Type",
      render: (item: HrbpHeadCandidate) => (
        <Badge
          variant="outline"
          className={`rounded-md text-xs font-medium py-1 px-2.5 ${
            hrbpHeadFilters.getCandidateTypeColor(item.candidateType)
          }`}
        >
          {item.candidateType}
        </Badge>
      ),
    },
    {
      key: "currentRole",
      header: "Current Role",
      render: (item: HrbpHeadCandidate) => (
        <Badge
          variant="outline"
          className={`rounded-md text-xs font-medium py-1 px-2.5 ${
            hrbpHeadFilters.getRoleColor(item.currentRole)
          }`}
        >
          {item.currentRole.replace('_', ' ')}
        </Badge>
      ),
    },
    {
      key: "stepOrder",
      header: "Current Step",
      render: (item: HrbpHeadCandidate) => (
        <div className="flex items-center gap-2">
          <span className="text-gray-700 text-sm">
            {hrbpHeadFilters.getStepOrderLabel(item.currentStepOrder)}
          </span>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (item: HrbpHeadCandidate) => (
        <div className="flex items-center gap-1.5">
          {getStatusIcon(item.status)}
          <Badge
            variant="outline"
            className={`rounded-md text-xs font-medium py-1 px-2.5 ${
              hrbpHeadFilters.getStatusColor(item.status)
            }`}
          >
            {item.status.replace('_', ' ')}
          </Badge>
        </div>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (item: HrbpHeadCandidate) => (
        <Button
          size="sm"
          variant="outline"
          onClick={(e) => {
            e.stopPropagation();
            handleViewDetails(item);
          }}
          className="group/btn rounded-md border-green-200 text-green-700 hover:bg-green-50 hover:text-green-800 hover:border-green-300 text-xs h-8 px-3"
        >
          <div className="flex items-center gap-1.5">
            <Eye className="h-3.5 w-3.5" />
            View
            <ChevronRight className="h-3.5 w-3.5 group-hover/btn:translate-x-0.5 transition-transform" />
          </div>
        </Button>
      ),
    },
  ];

  // Show skeleton while loading
  if (loading && !hrbpHeadCandidates.length) {
    return <Skeleton />;
  }

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
        {/* Header Section */}
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center">
                <Home className="h-6 w-6 text-green-600" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold text-gray-900">
                    Local Onboarding
                  </h1>
                  <Badge className="bg-green-100 text-green-800 border-green-200">
                    LOCAL
                  </Badge>
                </div>
                <p className="text-gray-600 text-sm mt-1">
                  Manage and track local employee onboarding workflow
                </p>
              </div>
            </div>
            <Button
              className="bg-green-600 hover:bg-green-700 text-white"
              onClick={handleExportExcel}
              disabled={isExporting || loading}
            >
              <Download
                className={`h-4 w-4 mr-2 ${isExporting ? "animate-bounce" : ""}`}
              />
              {isExporting ? "Exporting..." : "Export"}
            </Button>
          </div>

          {/* Search and Filters */}
          <div className="space-y-4">
            {/* Search Bar */}
            <div className="flex items-center gap-3">
              <div className="flex-1 relative">
                <input
                  type="text"
                  placeholder="Search local candidates by name, ID, division..."
                  value={filters.search}
                  onChange={(e) => patchDraft({ search: e.target.value })}
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none transition"
                />
                <UserPlus className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              </div>
            </div>

            {/* Filter Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Division
                </label>
                <select
                  value={filters.divisionFilter}
                  onChange={(e) =>
                    patchDraft({ divisionFilter: e.target.value, subdivisionFilter: "all" })
                  }
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                >
                  <option value="all">All Divisions</option>
                  {divisionOptions.map((division) => (
                    <option key={division} value={division}>
                      {divisionNameByCode[division] ?? ""} — {division}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Sub Division
                </label>
                <select
                  value={filters.subdivisionFilter}
                  onChange={(e) =>
                    patchDraft({ subdivisionFilter: e.target.value })
                  }
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                >
                  <option value="all">All Sub Divisions</option>
                  {subdivisionOptions.map((subdivision) => (
                    <option key={subdivision} value={subdivision}>
                      {subDivisionNameByCode[subdivision] ?? ""} — {subdivision}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Current Role
                </label>
                <select
                  value={filters.roleFilter}
                  onChange={(e) => patchDraft({ roleFilter: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                >
                  {ROLE_OPTIONS.map((role) => (
                    <option key={role} value={role}>
                      {role === "all" ? "All Roles" : role.replace("_", " ")}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Second Filter Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Status
                </label>
                <select
                  value={filters.statusFilter}
                  onChange={(e) => patchDraft({ statusFilter: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                >
                  {STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {status === "all" ? "All Statuses" : status.replace("_", " ")}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Step
                </label>
                <select
                  value={filters.stepOrderFilter}
                  onChange={(e) =>
                    patchDraft({ stepOrderFilter: e.target.value })
                  }
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                >
                  {STEP_ORDER_OPTIONS.map((step) => (
                    <option key={step} value={step}>
                      {step === "all" ? "All Steps" : hrbpHeadFilters.getStepOrderLabel(Number(step))}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Onboarding Stage
                </label>
                <select
                  value={filters.stageKeyFilter}
                  onChange={(e) =>
                    patchDraft({ stageKeyFilter: e.target.value })
                  }
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                >
                  <option value="all">All Stages</option>
                  {LOCAL_TIMELINE_STAGES.map((stage) => (
                    <option key={stage.key} value={stage.key}>
                      {stage.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end">
                <div className="text-sm text-gray-600 pb-2">
                  <span className="font-medium">{candidatesTotal}</span>{" "}
                  candidates
                </div>
              </div>
            </div>

            <HrExportDateRangeFilter
              fromDate={filters.fromDate}
              toDate={filters.toDate}
              onFromDateChange={(value) => patchDraft({ fromDate: value })}
              onToDateChange={(value) => patchDraft({ toDate: value })}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Division Head Approved
                </label>
                <select
                  value={filters.divisionHeadDateMode}
                  onChange={(e) => {
                    const mode = e.target.value as DateFilterMode;
                    patchDraft({
                      divisionHeadDateMode: mode,
                      divisionHeadDateValue: "",
                    });
                  }}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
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
                    onChange={(e) =>
                      patchDraft({ divisionHeadDateValue: e.target.value })
                    }
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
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
                    onChange={(e) =>
                      patchDraft({ divisionHeadDateValue: e.target.value })
                    }
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                  />
                </div>
              )}
            </div>

            <HrFilterActions
              resultCount={candidatesTotal}
              resultLabel="local candidates found"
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
                  fetchCandidates({
                    page: currentPage,
                    limit: itemsPerPage,
                    candidateType: "LOCAL",
                    status: "IN_PROGRESS",
                    summaryScope: "unfiltered",
                  });
                }}
                className="text-red-700 border-red-200 hover:bg-red-50"
              >
                Retry
              </Button>
            </div>
          </div>
        )}

        {/* Content */}
        {!error && (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="border border-green-100 bg-green-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-green-600">
                      Total Local
                    </p>
                    {loading ? (
                      <LoadingSkeleton className="h-6 w-16 mt-1" />
                    ) : (
                      <p className="text-lg font-bold text-green-900">
                        {candidatesSummary?.total ?? 0}
                      </p>
                    )}
                  </div>
                  <Users className="h-5 w-5 text-green-500" />
                </div>
              </div>

              <div className="border border-amber-100 bg-amber-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-amber-600">
                      In Progress
                    </p>
                    {loading ? (
                      <LoadingSkeleton className="h-6 w-16 mt-1" />
                    ) : (
                      <p className="text-lg font-bold text-amber-900">
                        {(candidatesSummary?.byCurrentStepOrder?.["1"] ?? 0) +
                          (candidatesSummary?.byCurrentStepOrder?.["2"] ?? 0)}
                      </p>
                    )}
                  </div>
                  <Clock className="h-5 w-5 text-amber-500" />
                </div>
              </div>

              <div className="border border-purple-100 bg-purple-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-purple-600">
                      Division ER
                    </p>
                    {loading ? (
                      <LoadingSkeleton className="h-6 w-16 mt-1" />
                    ) : (
                      <p className="text-lg font-bold text-purple-900">
                        {candidatesSummary?.byCurrentRole?.["DIVISION_ER"] ?? 0}
                      </p>
                    )}
                  </div>
                  <Briefcase className="h-5 w-5 text-purple-500" />
                </div>
              </div>
            </div>

            {/* Candidates Table */}
            <Card className="border border-gray-200 bg-white shadow-sm">
              <CardContent className="p-0">
                <ReusableTable
                  data={hrbpHeadCandidates}
                  columns={tableColumns}
                  emptyMessage={
                    activeFiltersCount > 0
                      ? "No local candidates in progress match your current filters. Try adjusting your search criteria."
                      : "No local candidates currently in the onboarding process."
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
          </>
        )}

        <PaginationComponent
          currentPage={currentPage}
          totalPages={totalPages}
          itemsPerPage={itemsPerPage}
          totalItems={candidatesTotal}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={setItemsPerPage}
          itemsPerPageOptions={[5, 8, 12, 16]}
          showItemsPerPage={true}
          showInfo={true}
          className="border-t border-gray-100"
        />
      </div>
    </div>
  );
}

export default function LocalOnboardingPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <LocalOnboardingPageContent />
    </Suspense>
  );
}
