"use client";

import { useEffect, useMemo, useState, useCallback, Suspense } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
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
  FileText,
  Download,
  Eye,
  Home,
} from "lucide-react";
import PaginationComponent from "../../../../../components/modules/hrbp/ui/PaginationComponent";
import Skeleton from "../../../../../components/modules/hrbp/ui/Skeleton";
import ReusableTable from "../../../../../components/modules/hrbp/ui/ReusableTable";
import { Skeleton as LoadingSkeleton } from "@/components/ui/skeleton";
import {
  useHrbpStore,
  type OnboardingCandidate,
} from "../../../../../store/hrbp/hrbpStore";
import { slugify } from "@/utils/slug-id";
import { getDivisions } from "@/api/hrbp";
import { runHrMasterCandidateExport } from "@/components/modules/hrbp/utils/runHrMasterExport";
import {
  OFFER_LETTER_STATUS_OPTIONS,
  LOCAL_ONBOARDING_STATUS_OPTIONS,
  StatusColumnBadge,
} from "@/components/modules/hrbp/utils/onboardingStatusColumns";
import toast from "react-hot-toast";
import ApplyFiltersButton from "@/components/modules/hrbp/reports/ApplyFiltersButton";
import { LOCAL_TIMELINE_STAGES } from "@/utils/onboarding-timeline";

type DateFilterMode = "all" | "day" | "month";


type DivisionRow = {
  divisionCode: string;
  divisionName: string;
  subDivisions?: Array<{ lobCode: string; lobName: string }>;
};

type FilterDraft = {
  search: string;
  divisionFilter: string;
  subDivisionFilter: string;
  offerStatusFilter: string;
  onboardingStatusFilter: string;
  stageKeyFilter: string;
  fromDate: string;
  toDate: string;
  divisionHeadDateMode: DateFilterMode;
  divisionHeadDateValue: string;
};

// ── helpers ──────────────────────────────────────────────────────────────────

function useLocalFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const search = searchParams.get("search") ?? "";
  const divisionFilter = searchParams.get("division") ?? "all";
  const subDivisionFilter = searchParams.get("subDivision") ?? "all";
  const offerStatusFilter = searchParams.get("offerStatus") ?? "all";
  const onboardingStatusFilter = searchParams.get("onboardingStatus") ?? "all";
  const stageKeyFilter = searchParams.get("stageKey") ?? "all";
  const fromDate = searchParams.get("fromDate") ?? "";
  const toDate = searchParams.get("toDate") ?? "";
  const divisionHeadDateMode =
    (searchParams.get("divisionHeadDateMode") as DateFilterMode) ?? "all";
  const divisionHeadDateValue = searchParams.get("divisionHeadDateValue") ?? "";
  const page = Number(searchParams.get("page") ?? "1");
  const perPage = Number(searchParams.get("perPage") ?? "10");

  const setParam = useCallback(
    (updates: Record<string, string>) => {
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(updates).forEach(([k, v]) => {
        if (v === "" || v === "all" || (k === "page" && v === "1")) {
          if (k === "page") params.set(k, v);
          else params.delete(k);
        } else {
          params.set(k, v);
        }
      });
      // Always reset to page 1 when a filter changes (unless page is the only update)
      if (
        !Object.keys(updates).includes("page") &&
        !Object.keys(updates).includes("perPage")
      ) {
        params.set("page", "1");
      }
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [searchParams, router, pathname],
  );

  const applyFilters = useCallback(
    (draft: FilterDraft) => {
      setParam({
        search: draft.search,
        division: draft.divisionFilter,
        subDivision: draft.subDivisionFilter,
        offerStatus: draft.offerStatusFilter,
        onboardingStatus: draft.onboardingStatusFilter,
        stageKey: draft.stageKeyFilter,
        fromDate: draft.fromDate,
        toDate: draft.toDate,
        divisionHeadDateMode: draft.divisionHeadDateMode,
        divisionHeadDateValue: draft.divisionHeadDateValue,
      });
    },
    [setParam],
  );

  const clearFilters = useCallback(() => {
    router.replace(pathname, { scroll: false });
  }, [router, pathname]);

  return {
    search,
    divisionFilter,
    subDivisionFilter,
    offerStatusFilter,
    onboardingStatusFilter,
    stageKeyFilter,
    fromDate,
    toDate,
    divisionHeadDateMode,
    divisionHeadDateValue,
    page,
    perPage,
    applyFilters,
    setPage: (v: number) => setParam({ page: String(v) }),
    setPerPage: (v: number) => setParam({ perPage: String(v), page: "1" }),
    clearFilters,
  };
}

// ── component ─────────────────────────────────────────────────────────────────

function LocalOnboardingContent() {
  const router = useRouter();

  const {
    onboardingCandidates,
    onboardingCandidatesTotal,
    onboardingCandidatesSummary,
    loading,
    error,
    fetchOnboardingCandidates,
    clearError,
  } = useHrbpStore();

  const {
    search,
    divisionFilter,
    subDivisionFilter,
    offerStatusFilter,
    onboardingStatusFilter,
    stageKeyFilter,
    fromDate,
    toDate,
    divisionHeadDateMode,
    divisionHeadDateValue,
    page: currentPage,
    perPage: itemsPerPage,
    applyFilters,
    setPage,
    setPerPage,
    clearFilters,
  } = useLocalFilters();

  const [divisionRows, setDivisionRows] = useState<DivisionRow[]>([]);
  const [divisionNameByCode, setDivisionNameByCode] = useState<
    Record<string, string>
  >({});
  const [subDivisionNameByCode, setSubDivisionNameByCode] = useState<
    Record<string, string>
  >({});
  const [divisionNamesLoaded, setDivisionNamesLoaded] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Filters are staged locally and only take effect (URL + fetch) when the
  // user clicks Apply Filters — mirrors the search box's existing
  // stage-then-commit behavior, now applied to every filter field so
  // changing a dropdown doesn't fire a request per click.
  const [draft, setDraft] = useState<FilterDraft>({
    search,
    divisionFilter,
    subDivisionFilter,
    offerStatusFilter,
    onboardingStatusFilter,
    stageKeyFilter,
    fromDate,
    toDate,
    divisionHeadDateMode,
    divisionHeadDateValue,
  });

  // Keep draft in sync when applied filters change externally (Clear
  // Filters, browser back/forward, initial load).
  useEffect(() => {
    setDraft({
      search,
      divisionFilter,
      subDivisionFilter,
      offerStatusFilter,
      onboardingStatusFilter,
      stageKeyFilter,
      fromDate,
      toDate,
      divisionHeadDateMode,
      divisionHeadDateValue,
    });
  }, [search, divisionFilter, subDivisionFilter, offerStatusFilter, onboardingStatusFilter, stageKeyFilter, fromDate, toDate, divisionHeadDateMode, divisionHeadDateValue]);

  const handleApplyFilters = useCallback(() => {
    applyFilters(draft);
  }, [applyFilters, draft]);

  const divisionHeadDateRange = useMemo(
    () => getDivisionHeadDateRange(divisionHeadDateMode, divisionHeadDateValue),
    [divisionHeadDateMode, divisionHeadDateValue],
  );

  // Applied filters, shared by the list fetch and the Excel export so both
  // always work on exactly the same candidate set.
  const appliedFilterParams = useMemo(
    () => ({
      search: search || undefined,
      divisionCode: divisionFilter !== "all" ? divisionFilter : undefined,
      subDivisionCode: subDivisionFilter !== "all" ? subDivisionFilter : undefined,
      candidateType: "LOCAL" as const,
      offerLetterStatus: offerStatusFilter !== "all" ? offerStatusFilter : undefined,
      onboardingStatus: onboardingStatusFilter !== "all" ? onboardingStatusFilter : undefined,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      createdFrom: divisionHeadDateRange.from,
      createdTo: divisionHeadDateRange.to,
    }),
    [
      search,
      divisionFilter,
      subDivisionFilter,
      offerStatusFilter,
      onboardingStatusFilter,
      fromDate,
      toDate,
      divisionHeadDateRange.from,
      divisionHeadDateRange.to,
    ],
  );

  const loadCandidates = useCallback(() => {
    fetchOnboardingCandidates({
      ...appliedFilterParams,
      // Kept out of appliedFilterParams (shared with the Excel export call,
      // whose endpoint doesn't support this filter) rather than in it.
      stageKey: stageKeyFilter !== "all" ? stageKeyFilter : undefined,
      page: currentPage,
      limit: itemsPerPage,
      summaryScope: "filtered",
    });
  }, [fetchOnboardingCandidates, appliedFilterParams, stageKeyFilter, currentPage, itemsPerPage]);

  // Fetch candidates from the backend whenever the applied filters or page
  // change — search/filter fields only change here after Apply Filters.
  useEffect(() => {
    loadCandidates();
  }, [loadCandidates]);

  useEffect(() => {
    let cancelled = false;
    const loadDivisionNames = async () => {
      try {
        const res = await getDivisions();
        const rows =
          (res as { data?: Array<Record<string, unknown>> })?.data ?? [];
        const divisionMap: Record<string, string> = {};
        const subdivisionMap: Record<string, string> = {};
        const normalizedRows: DivisionRow[] = [];

        rows.forEach((row: any) => {
          if (row.divisionCode && row.divisionName) {
            divisionMap[row.divisionCode] = row.divisionName;
          }

          const subDivisions: Array<{ lobCode: string; lobName: string }> = [];
          row.subDivisions?.forEach((sub: any) => {
            if (sub.lobCode && sub.lobName) {
              subdivisionMap[sub.lobCode] = sub.lobName;
              subDivisions.push({ lobCode: sub.lobCode, lobName: sub.lobName });
            }
          });

          if (row.divisionCode) {
            normalizedRows.push({
              divisionCode: row.divisionCode,
              divisionName: row.divisionName,
              subDivisions,
            });
          }
        });

        if (!cancelled) {
          setDivisionNameByCode(divisionMap);
          setSubDivisionNameByCode(subdivisionMap);
          setDivisionRows(normalizedRows);
        }
      } catch {
        // Keep code fallback
      } finally {
        if (!cancelled) setDivisionNamesLoaded(true);
      }
    };
    void loadDivisionNames();
    return () => {
      cancelled = true;
    };
  }, []);

  const divisionOptions = useMemo(
    () => divisionRows.map((row) => row.divisionCode).sort(),
    [divisionRows],
  );

  const subdivisionOptions = useMemo(() => {
    if (draft.divisionFilter === "all") {
      const unique = new Set<string>();
      divisionRows.forEach((row) =>
        row.subDivisions?.forEach((sub) => unique.add(sub.lobCode)),
      );
      return Array.from(unique);
    }
    const match = divisionRows.find((row) => row.divisionCode === draft.divisionFilter);
    return (match?.subDivisions ?? []).map((sub) => sub.lobCode);
  }, [divisionRows, draft.divisionFilter]);

  // Count active (applied) filters
  const activeFiltersCount = [
    divisionFilter !== "all",
    subDivisionFilter !== "all",
    offerStatusFilter !== "all",
    onboardingStatusFilter !== "all",
    stageKeyFilter !== "all",
    search !== "",
    fromDate !== "",
    toDate !== "",
    divisionHeadDateMode !== "all",
  ].filter(Boolean).length;

  const totalPages = Math.ceil(onboardingCandidatesTotal / itemsPerPage);

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      await runHrMasterCandidateExport("hrbp", {
        ...appliedFilterParams,
        sheetName: "Local Onboarding",
        splitStatusColumns: true,
        filenamePrefix: "local_onboarding",
      });
      toast.success("Export completed successfully");
    } catch (error: any) {
      toast.error(error.message || "Export failed");
    } finally {
      setIsExporting(false);
    }
  };

  // Handle view details
  const handleViewDetails = (candidate: OnboardingCandidate) => {
    const base = `/hrbp/onboarding/local/${candidate.id}?name=${encodeURIComponent(
      slugify((candidate.fullName || candidate.candidateName || "").toString()),
    )}`;
    router.push(base);
  };

  // Define table columns for LOCAL candidates
  const tableColumns = [
    {
      key: "fullName",
      header: "Candidate Name / Email",
      render: (item: OnboardingCandidate) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center">
            <UserPlus className="h-4 w-4 text-blue-600" />
          </div>
          <div>
            <div className="font-medium text-gray-900 text-sm">
              {item.candidateName || item.fullName}
            </div>
            <div className="text-xs text-gray-400 mt-0.5">{item.email}</div>
          </div>
        </div>
      ),
    },
    {
      key: "contactNumber",
      header: "Mobile Number",
      render: (item: OnboardingCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{item.contactNumber}</span>
        </div>
      ),
    },
    {
      key: "candidateType",
      header: "Candidate Type",
      render: (item: OnboardingCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{item.candidateType}</span>
        </div>
      ),
    },
    {
      key: "divisionCode",
      header: "Division",
      render: (item: OnboardingCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{item.divisionName}</span>
        </div>
      ),
    },
    {
      key: "subDivisionCode",
      header: "Sub Division",
      render: (item: OnboardingCandidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{item.subDivisionName}</span>
        </div>
      ),
    },
    {
      key: "offerLetterStatus",
      header: "Offer Letter Status",
      render: (item: OnboardingCandidate) => (
        <StatusColumnBadge value={item.offerLetterStatus} />
      ),
    },
    {
      key: "onboardingStatus",
      header: "Onboarding Status",
      render: (item: OnboardingCandidate) => (
        <StatusColumnBadge value={item.onboardingStatus} />
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (item: OnboardingCandidate) => (
        <Button
          size="sm"
          variant="outline"
          onClick={() => handleViewDetails(item)}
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
  if (loading && !onboardingCandidates.length) {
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
                  Manage and track local employee onboarding workflows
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
                  placeholder="Search local candidates by name, ID, email, NIC, or mobile number..."
                  value={draft.search}
                  onChange={(e) => setDraft((d) => ({ ...d, search: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleApplyFilters();
                    }
                  }}
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none transition"
                />
                <UserPlus className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              </div>
            </div>

            {/* Filter Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Division
                </label>
                <select
                  value={draft.divisionFilter}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, divisionFilter: e.target.value, subDivisionFilter: "all" }))
                  }
                  disabled={!divisionNamesLoaded}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                >
                  {!divisionNamesLoaded ? (
                    <option value="all">Loading divisions...</option>
                  ) : (
                    <>
                      <option value="all">All Divisions</option>
                      {divisionOptions.map((division) => (
                        <option key={division} value={division}>
                          {division} - {divisionNameByCode[division] ?? ""}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Subdivision
                </label>
                <select
                  value={draft.subDivisionFilter}
                  onChange={(e) => setDraft((d) => ({ ...d, subDivisionFilter: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                >
                  <option value="all">All Subdivisions</option>
                  {subdivisionOptions.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub} - {subDivisionNameByCode[sub] ?? ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Offer Letter Status
                </label>
                <select
                  value={draft.offerStatusFilter}
                  onChange={(e) => setDraft((d) => ({ ...d, offerStatusFilter: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                >
                  {OFFER_LETTER_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Onboarding Status
                </label>
                <select
                  value={draft.onboardingStatusFilter}
                  onChange={(e) => setDraft((d) => ({ ...d, onboardingStatusFilter: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                >
                  {LOCAL_ONBOARDING_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Onboarding Stage
                </label>
                <select
                  value={draft.stageKeyFilter}
                  onChange={(e) => setDraft((d) => ({ ...d, stageKeyFilter: e.target.value }))}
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
            </div>

            {/* Date Range Filter */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  value={draft.fromDate}
                  onChange={(e) => setDraft((d) => ({ ...d, fromDate: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  value={draft.toDate}
                  onChange={(e) => setDraft((d) => ({ ...d, toDate: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Division Head Approved
                </label>
                <select
                  value={draft.divisionHeadDateMode}
                  onChange={(e) => {
                    const mode = e.target.value as DateFilterMode;
                    setDraft((d) => ({ ...d, divisionHeadDateMode: mode, divisionHeadDateValue: "" }));
                  }}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                >
                  <option value="all">All Time</option>
                  <option value="day">Day</option>
                  <option value="month">Month</option>
                </select>
              </div>
            </div>

            {draft.divisionHeadDateMode !== "all" && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {draft.divisionHeadDateMode === "day"
                      ? "Select Day"
                      : "Select Month"}
                  </label>
                  <input
                    type={draft.divisionHeadDateMode === "day" ? "date" : "month"}
                    value={draft.divisionHeadDateValue}
                    onChange={(e) => setDraft((d) => ({ ...d, divisionHeadDateValue: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                  />
                </div>
              </div>
            )}

            {/* Active Filters Indicator */}

            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-2">
                <Badge className="bg-green-50 text-green-700 border-green-200">
                  {onboardingCandidatesTotal} candidates found
                </Badge>
                <span className="text-sm text-gray-600">
                  ({activeFiltersCount} filter
                  {activeFiltersCount !== 1 ? "s" : ""} active)
                </span>
              </div>

              <div className="flex  gap-3 items-center">
                <ApplyFiltersButton
                  onClick={handleApplyFilters}
                  loading={loading}
                />

                <Button
                  variant="outline"
                  onClick={clearFilters}
                  disabled={activeFiltersCount === 0}
                  className="border-gray-300 shrink-0"
                >
                  Clear Filters
                </Button>
              </div>
            </div>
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
                  loadCandidates();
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
                        {onboardingCandidatesSummary?.total ?? 0}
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
                      Urgent SLA
                    </p>
                    {loading ? (
                      <LoadingSkeleton className="h-6 w-16 mt-1" />
                    ) : (
                      <p className="text-lg font-bold text-amber-900">
                        {onboardingCandidatesSummary?.urgentSlaCount ?? 0}
                      </p>
                    )}
                  </div>
                  <Clock className="h-5 w-5 text-amber-500" />
                </div>
              </div>

              <div className="border border-blue-100 bg-blue-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-blue-600">
                      Active Onboarding
                    </p>
                    {loading ? (
                      <LoadingSkeleton className="h-6 w-16 mt-1" />
                    ) : (
                      <p className="text-lg font-bold text-blue-900">
                        {onboardingCandidatesSummary?.activeCount ?? 0}
                      </p>
                    )}
                  </div>
                  <CheckCircle2 className="h-5 w-5 text-blue-500" />
                </div>
              </div>

              <div className="border border-purple-100 bg-purple-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-purple-600">
                      Offer Accepted
                    </p>
                    {loading ? (
                      <LoadingSkeleton className="h-6 w-16 mt-1" />
                    ) : (
                      // Offer accepted = candidate's most recent own action is APPROVED
                      <p className="text-lg font-bold text-purple-900">
                        {onboardingCandidatesSummary?.offerAcceptedCount ?? 0}
                      </p>
                    )}
                  </div>
                  <FileText className="h-5 w-5 text-purple-500" />
                </div>
              </div>
            </div>

            {/* Candidates Table */}
            <Card className="border border-gray-200 bg-white shadow-sm">
              <CardContent className="p-0">
                <ReusableTable
                  data={onboardingCandidates}
                  columns={tableColumns}
                  emptyMessage={
                    activeFiltersCount > 0
                      ? "No local candidates match your current filters. Try adjusting your search criteria."
                      : "No local onboarding candidates found."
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
          </>
        )}

        <PaginationComponent
          currentPage={currentPage}
          totalPages={totalPages}
          itemsPerPage={itemsPerPage}
          totalItems={onboardingCandidatesTotal}
          onPageChange={setPage}
          onItemsPerPageChange={setPerPage}
          itemsPerPageOptions={[5, 8, 12, 16]}
          showItemsPerPage={true}
          showInfo={true}
          className="border-t border-gray-100"
        />
      </div>
    </div>
  );
}

// Helper function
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

export default function LocalOnboardingPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <LocalOnboardingContent />
    </Suspense>
  );
}
