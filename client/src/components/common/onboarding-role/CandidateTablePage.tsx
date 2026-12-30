"use client";

import { useCallback, useEffect, useRef, useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import {
  STATS_CARD_URL_PARAMS,
  StatsCardBanner,
  useStatsCardFilter,
} from "@/components/common/useStatsCardFilter";

/** Dashboard stat cards that link to these lists with their date. */
const STATS_CARD_LABELS: Record<string, string> = {
  received: "Total Applications",
  approved: "Approved",
  pending: "Pending",
  reverted: "Reverted",
};
import {
  Eye,
  RefreshCw,
  Search,
  Filter,
  User,
  X,
  Calendar,
  Download,
} from "lucide-react";
import toast from "react-hot-toast";
import { exportOnboardingReviewerToExcel } from "@/utils/onboardingReviewerExport";
import {
  getOnboardingReviewerCandidatesPaginated,
  getOnboardingReviewerCandidatesMetadata,
  type ReviewerCandidatesPaginatedResult,
  getDivisionSubdivisionFilterOptions,
  SubdivisionFilterOption,
  DivisionFilterOption,
} from "@/api/onboarding-team";
import { CandidateOnboardingStatus } from "@/types/candidate-onboarding-status";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { slugify } from "@/utils/slug-id";
import { Input } from "@/components/ui/input";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

type Candidate = ReviewerCandidatesPaginatedResult["data"][number];

type DateFilterMode = "all" | "day" | "month";

/** Converts a day ("YYYY-MM-DD") or month ("YYYY-MM") picker value into an
 * inclusive createdFrom/createdTo ISO range for the backend. */
function getCreatedDateRange(
  mode: DateFilterMode,
  value: string,
): { createdFrom?: string; createdTo?: string } {
  if (mode === "day" && value) {
    const start = new Date(`${value}T00:00:00`);
    const end = new Date(`${value}T23:59:59.999`);
    if (Number.isNaN(start.getTime())) return {};
    return { createdFrom: start.toISOString(), createdTo: end.toISOString() };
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

interface Props {
  title: string;
  description: string;
  status?: CandidateOnboardingStatus;
  baseRoute: string;
  emptyMessage?: string;
  showExport?: boolean;
}

function CandidateTablePageContent({
  title,
  description,
  status,
  baseRoute,
  emptyMessage = "No candidates found.",
  showExport = false,
}: Props) {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState("");

  // Filters live in the URL query string (not component state) so they
  // survive navigating to a candidate's detail page and back.
  const { get, getNumber, setParams, clearParams } = useUrlFilters();
  const search = get("search", "");
  const divisionFilter = get("division");
  const subdivisionFilter = get("subdivision");
  const employmentTypeFilter = get("employmentType");
  const { statsCardOn, statsCardParams, statsCardLabel, clearStatsCard } =
    useStatsCardFilter(STATS_CARD_LABELS);
  // The card already sets the date, so the list's own date filter is off (and
  // hidden) until the card is cleared.
  const dateFilterMode = (
    statsCardOn ? "all" : get("dateMode")
  ) as DateFilterMode;
  const dateFilterValue = get("dateValue", "");
  const currentPage = getNumber("page", 1);
  const itemsPerPage = getNumber("limit", 10);

  // Search (debounced before it's committed to the URL/fetch)
  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    setSearchInput(search);
  }, [search]);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setDivisionFilter = (v: string) =>
    setParams({ division: v, subdivision: "all" });
  const setSubdivisionFilter = (v: string) => setParams({ subdivision: v });
  const setEmploymentTypeFilter = (v: string) =>
    setParams({ employmentType: v });
  const setDateFilterMode = (v: string) =>
    setParams({ dateMode: v, dateValue: "" });
  const setDateFilterValue = (v: string) => setParams({ dateValue: v });
  const setCurrentPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setItemsPerPage = (v: number) => setParams({ limit: v, page: 1 });

  // Filter options fetched once from the metadata endpoint
  const [availableDivisions, setAvailableDivisions] = useState<
    DivisionFilterOption[]
  >([]);

  const [availableSubdivisions, setAvailableSubdivisions] = useState<
    SubdivisionFilterOption[]
  >([]);

  const [availableEmploymentTypes, setAvailableEmploymentTypes] = useState<
    string[]
  >([]);

  // Create lookup maps for division and subdivision names
  const divisionNameMap = useCallback(() => {
    const map: Record<string, string> = {};
    availableDivisions.forEach((div) => {
      map[div.code] = div.name;
    });
    return map;
  }, [availableDivisions]);

  const subdivisionNameMap = useCallback(() => {
    const map: Record<string, string> = {};
    availableSubdivisions.forEach((sub) => {
      map[sub.code] = sub.name;
    });
    return map;
  }, [availableSubdivisions]);

  const divisionNames = divisionNameMap();
  const subdivisionNames = subdivisionNameMap();

  // Get filtered subdivisions based on selected division
  const getFilteredSubdivisions = useCallback(() => {
    if (divisionFilter === "all") {
      return availableSubdivisions;
    }
    return availableSubdivisions.filter(
      (sub) => sub.divisionId === divisionFilter
    );
  }, [divisionFilter, availableSubdivisions]);

  const filteredSubdivisions = getFilteredSubdivisions();

  // Fetch filter options once on mount (scoped to the role, not status)
  useEffect(() => {
    const fetchDivisions = async () => {
      try {
        const res = await getDivisionSubdivisionFilterOptions();

        if (res.success) {

          setAvailableDivisions(res.data.divisions);
          setAvailableSubdivisions(res.data.subdivisions);
        }
      } catch (error) {
        console.error("Error fetching divisions:", error);
      }
    };

    fetchDivisions();

    getOnboardingReviewerCandidatesMetadata()
      .then((res) => {
        if (res.success) {
          setAvailableEmploymentTypes(res.data.availableEmploymentTypes);
        }
      })
      .catch(console.error);
  }, []);

  const { createdFrom, createdTo } = getCreatedDateRange(
    dateFilterMode,
    dateFilterValue,
  );

  const fetchCandidates = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      
      // Get the selected division object to extract its code
      const selectedDivision = availableDivisions.find(
        (d) => d.id === divisionFilter
      );
      
      // Get the selected subdivision object to extract its code
      const selectedSubdivision = availableSubdivisions.find(
        (s) => s.code === subdivisionFilter
      );

      const res = await getOnboardingReviewerCandidatesPaginated({
        ...statsCardParams,
        page: currentPage,
        limit: itemsPerPage,
        search: search || undefined,
        // A card on a past date can include candidates who have since moved
        // on, so the page's own status filter is off while a card is open.
        status:
          !statsCardParams &&
          status &&
          status !== CandidateOnboardingStatus.TOTAL
            ? status
            : undefined,
        divisionCode: divisionFilter !== "all" && selectedDivision 
          ? selectedDivision.code 
          : undefined,
        subdivisionCode: subdivisionFilter !== "all" && selectedSubdivision
          ? selectedSubdivision.code
          : undefined,
        employmentType:
          employmentTypeFilter !== "all" ? employmentTypeFilter : undefined,
        createdFrom,
        createdTo,
      });
      setCandidates(res.data ?? []);
      setTotal(res.total ?? 0);
      setTotalPages(res.totalPages ?? 1);
    } catch (err: any) {
      setError(err?.message || "Something went wrong");
      setCandidates([]);
    } finally {
      setLoading(false);
    }
  }, [
    currentPage,
    itemsPerPage,
    search,
    status,
    divisionFilter,
    subdivisionFilter,
    employmentTypeFilter,
    createdFrom,
    createdTo,
    availableDivisions,
    availableSubdivisions,
    statsCardParams,
  ]);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setParams({ search: value });
    }, 400);
  };

  const clearFilters = () => {
    setSearchInput("");
    // Preserve rows-per-page across a clear; drop every other filter param.
    clearParams(["limit", ...STATS_CARD_URL_PARAMS]);
  };

  const [exporting, setExporting] = useState(false);

  const handleExportExcel = async () => {
    if (exporting) return;
    try {
      setExporting(true);

      const selectedDivision = availableDivisions.find(
        (d) => d.id === divisionFilter,
      );
      const selectedSubdivision = availableSubdivisions.find(
        (s) => s.code === subdivisionFilter,
      );

      const filterParams = {
        ...statsCardParams,
        search: search.trim() || undefined,
        status:
          !statsCardParams &&
          status &&
          status !== CandidateOnboardingStatus.TOTAL
            ? status
            : undefined,
        divisionCode:
          divisionFilter !== "all" && selectedDivision
            ? selectedDivision.code
            : undefined,
        subdivisionCode:
          subdivisionFilter !== "all" && selectedSubdivision
            ? selectedSubdivision.code
            : undefined,
        employmentType:
          employmentTypeFilter !== "all" ? employmentTypeFilter : undefined,
        createdFrom,
        createdTo,
      };

      const pageSize = 100;
      const totalToFetch = total > 0 ? total : 100;
      const pagesCount = Math.max(1, Math.ceil(totalToFetch / pageSize));

      let allCandidates: Candidate[] = [];
      if (pagesCount === 1) {
        const res = await getOnboardingReviewerCandidatesPaginated({
          ...filterParams,
          page: 1,
          limit: pageSize,
        });
        allCandidates = res.data ?? [];
      } else {
        const pagePromises = [];
        for (let p = 1; p <= pagesCount; p++) {
          pagePromises.push(
            getOnboardingReviewerCandidatesPaginated({
              ...filterParams,
              page: p,
              limit: pageSize,
            }),
          );
        }
        const responses = await Promise.all(pagePromises);
        allCandidates = responses.flatMap((r) => r.data ?? []);
      }

      if (allCandidates.length === 0 && candidates.length > 0) {
        allCandidates = candidates;
      }

      const cleanTitle = (title || "Onboarding Applications")
        .replace(/[–—]/g, "-")
        .trim();
      const filenamePrefix = cleanTitle
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .replace(/_+/g, "_")
        .replace(/^_|_$/g, "");

      await exportOnboardingReviewerToExcel(
        allCandidates,
        divisionNames,
        subdivisionNames,
        cleanTitle,
        filenamePrefix || "Onboarding_Applications_Export",
      );
      toast.success(
        `Exported ${allCandidates.length} candidate records to Excel`,
      );
    } catch (err: unknown) {
      console.error("Export error:", err);
      const message =
        err instanceof Error ? err.message : "Failed to export candidates";
      toast.error(message);
    } finally {
      setExporting(false);
    }
  };

  const hasActiveFilters =
    searchInput.trim() ||
    divisionFilter !== "all" ||
    subdivisionFilter !== "all" ||
    employmentTypeFilter !== "all" ||
    dateFilterMode !== "all";

  const handleRowClick = (candidate: Candidate) => {
    const nameParam = candidate.fullName
      ? `?name=${encodeURIComponent(slugify(candidate.fullName))}`
      : "";
    // From a stat card a past date can list candidates who are no longer
    // waiting at this step: those open the Total details (no Approve), the
    // ones still waiting open the Pending details as usual.
    const detailRoute = statsCardOn
      ? baseRoute.replace(
          /\/[^/]+$/,
          (candidate as { pendingAtYourStep?: boolean }).pendingAtYourStep
            ? "/pending"
            : "/total",
        )
      : baseRoute;
    router.push(`${detailRoute}/${candidate.id}${nameParam}`);
  };

  const renderSkeleton = () => (
    <div className="w-full">
      <div className="flex border-b border-gray-200 bg-gray-50/80">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
          <div
            key={i}
            className="flex-1 py-4 px-6 border-r border-gray-100 last:border-r-0"
          >
            <div className="h-4 w-24 bg-gray-200 rounded animate-pulse max-w-full" />
          </div>
        ))}
      </div>
      {[1, 2, 3, 4, 5].map((r) => (
        <div
          key={r}
          className="flex items-center border-b border-gray-100 last:border-b-0 py-4 px-6"
        >
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => (
            <div key={c} className="flex-1">
              <div className="h-4 w-20 bg-gray-100 rounded animate-pulse max-w-full" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 w-full min-w-0 overflow-x-hidden">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {statsCardOn && (
          <StatsCardBanner label={statsCardLabel} onClear={clearStatsCard} />
        )}
        {/* Page header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">
              {title}
              <span className="text-black ml-1">({total})</span>
            </h1>
            <p className="text-sm text-gray-500">{description}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => fetchCandidates()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-gray-300 bg-white text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 transition-colors duration-200 shrink-0 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {showExport && (
              <button
                type="button"
                onClick={handleExportExcel}
                disabled={loading || exporting}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-green-300 bg-green-50 text-sm font-medium text-green-700 shadow-sm hover:bg-green-100 transition-colors duration-200 shrink-0 disabled:opacity-50"
              >
                <Download
                  className={`h-4 w-4 ${exporting ? "animate-spin" : ""}`}
                />
                {exporting ? "Exporting..." : "Export Excel"}
              </button>
            )}
          </div>
        </div>

        {/* Search & filters */}
        <section className="rounded-xl border border-gray-200/80 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="reviewer-search" className="sr-only">
              Search candidates
            </label>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                id="reviewer-search"
                placeholder="Search by name, email, ID, contact, position..."
                value={searchInput}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="h-8 w-72 min-w-[240px] pl-8 pr-2.5 text-sm border-gray-200 bg-white"
              />
            </div>

            <Select
              value={divisionFilter}
              onValueChange={(value) => setDivisionFilter(value)}
            >
              <SelectTrigger
                size="sm"
                className="w-48 text-sm border-gray-200 bg-white"
              >
                <Filter className="size-4 text-gray-500 shrink-0" />
                <SelectValue placeholder="All Divisions" />
              </SelectTrigger>
              <SelectContent align="end" className="bg-white max-h-60">
                <SelectItem value="all">All Divisions</SelectItem>
                {availableDivisions.map((division) => (
                  <SelectItem key={division.id} value={division.id}>
                   {division.code} — {division.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={subdivisionFilter}
              onValueChange={(value) => setSubdivisionFilter(value)}
              disabled={divisionFilter === "all" && filteredSubdivisions.length === 0}
            >
              <SelectTrigger
                size="sm"
                className="w-48 text-sm border-gray-200 bg-white"
              >
                <Filter className="size-4 text-gray-500 shrink-0" />
                <SelectValue placeholder="All Subdivisions" />
              </SelectTrigger>
              <SelectContent align="end" className="bg-white max-h-60">
                <SelectItem value="all">
                  {divisionFilter === "all" 
                    ? "All Subdivisions" 
                    : "All Subdivisions"}
                </SelectItem>
                {filteredSubdivisions.map((subdivision) => (
                  <SelectItem key={subdivision.code} value={subdivision.code}>
                    {subdivision.code} — {subdivision.name}
                  </SelectItem>
                ))}
                {divisionFilter !== "all" && filteredSubdivisions.length === 0 && (
                  <SelectItem value="no-subdivisions" disabled>
                    No subdivisions available
                  </SelectItem>
                )}
              </SelectContent>
            </Select>

            <Select
              value={employmentTypeFilter}
              onValueChange={(value) => setEmploymentTypeFilter(value)}
            >
              <SelectTrigger
                size="sm"
                className="w-36 text-sm border-gray-200 bg-white"
              >
                <Filter className="size-4 text-gray-500 shrink-0" />
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent align="end" className="bg-white">
                <SelectItem value="all">All Types</SelectItem>
                {availableEmploymentTypes.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {!statsCardOn && (
              <Select
                value={dateFilterMode}
                onValueChange={(value: DateFilterMode) => setDateFilterMode(value)}
              >
                <SelectTrigger
                  size="sm"
                  className="w-36 text-sm border-gray-200 bg-white"
                >
                  <Calendar className="size-4 text-gray-500 shrink-0" />
                  <SelectValue placeholder="Created" />
                </SelectTrigger>
                <SelectContent align="end" className="bg-white">
                  <SelectItem value="all">All Time</SelectItem>
                  <SelectItem value="day">Day</SelectItem>
                  <SelectItem value="month">Month</SelectItem>
                </SelectContent>
              </Select>
            )}

            {dateFilterMode === "day" && (
              <label className="flex items-center">
                <span className="sr-only">Select day</span>
                <input
                  type="date"
                  value={dateFilterValue}
                  onChange={(e) => setDateFilterValue(e.target.value)}
                  className="h-8 rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </label>
            )}

            {dateFilterMode === "month" && (
              <label className="flex items-center">
                <span className="sr-only">Select month</span>
                <input
                  type="month"
                  value={dateFilterValue}
                  onChange={(e) => setDateFilterValue(e.target.value)}
                  className="h-8 rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </label>
            )}

            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors"
              >
                <X className="h-3.5 w-3.5" />
                Clear filters
              </button>
            )}
          </div>
        </section>

        {/* Error */}
        {error && (
          <div className="mx-0 p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        {/* Table card */}
        <div className="bg-white border border-gray-200/80 rounded-xl shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-6">{renderSkeleton()}</div>
          ) : candidates.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
              <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mb-5">
                <svg
                  className="h-8 w-8 text-gray-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"
                  />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-1">
                {hasActiveFilters
                  ? "No candidates match your search."
                  : emptyMessage}
              </h3>
              <p className="text-sm text-gray-500">
                {hasActiveFilters
                  ? "Try adjusting the search or filters."
                  : "Refresh the page to load candidates."}
              </p>
            </div>
          ) : (
            <>
              <div className="w-full overflow-x-auto">
                <Table className="w-full min-w-[1200px] table-auto">
                  <TableHeader className="bg-white">
                    <TableRow className="border-b border-gray-200 hover:bg-transparent">
                      <TableHead className="w-[9%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                        Employee ID
                      </TableHead>
                      <TableHead className="w-[14%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                        Full Name
                      </TableHead>
                      <TableHead className="w-[16%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                        Email
                      </TableHead>
                      <TableHead className="w-[10%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                        Contact
                      </TableHead>
                      <TableHead className="w-[16%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                        Position
                      </TableHead>
                      <TableHead className="w-[10%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                        Division
                      </TableHead>
                      <TableHead className="w-[10%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                        Sub Division
                      </TableHead>
                      <TableHead className="w-[9%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                        Updated
                      </TableHead>
                      <TableHead className="w-[10%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider text-right whitespace-nowrap">
                        Action
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {candidates.map((candidate, index) => (
                      <TableRow
                        key={candidate.id}
                        className={`border-b border-gray-100 last:border-0 ${
                          index % 2 === 0 ? "bg-gray-50/40" : "bg-white"
                        } hover:bg-blue-50/40 transition-colors duration-150 cursor-pointer`}
                        onClick={() => handleRowClick(candidate)}
                      >
                        <TableCell className="py-4 px-6 font-medium text-gray-900 text-sm">
                          <span
                            className="block truncate"
                            title={candidate.employeeId ?? ""}
                          >
                            {candidate.employeeId ?? "—"}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm">
                          <div className="flex items-center gap-2">
                            <Avatar className="h-10 w-10 shrink-0 rounded-full border-2 border-gray-100">
                              {candidate.profilePhotoUrl ? (
                                <AvatarImage
                                  src={candidate.profilePhotoUrl}
                                  alt={candidate.fullName}
                                  className="object-cover"
                                />
                              ) : null}
                              <AvatarFallback className="rounded-full bg-gradient-to-br from-blue-100 to-blue-200 text-blue-600">
                                <User className="h-5 w-5" />
                              </AvatarFallback>
                            </Avatar>
                            <span
                              className="block truncate"
                              title={candidate.fullName}
                            >
                              {candidate.fullName}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm">
                          <span
                            className="block truncate"
                            title={candidate.email}
                          >
                            {candidate.email}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm">
                          <span className="block truncate">
                            {candidate.contactNumber}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm">
                          <span
                            className="block truncate"
                            title={candidate.positionAppliedFor}
                          >
                            {candidate.positionAppliedFor}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm">
                          <span
                            className="block truncate"
                            title={divisionNames[candidate.divisionCode] || candidate.divisionCode}
                          >
                            {divisionNames[candidate.divisionCode] || candidate.divisionCode}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm">
                          <span
                            className="block truncate"
                            title={
                              (candidate.subdivisionCode &&
                                subdivisionNames[candidate.subdivisionCode]) ||
                              candidate.subdivisionCode ||
                              "—"
                            }
                          >
                            {(candidate.subdivisionCode &&
                              subdivisionNames[candidate.subdivisionCode]) ||
                              candidate.subdivisionCode ||
                              "—"}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-600 text-sm whitespace-nowrap">
                          {candidate.updatedAt
                            ? new Date(candidate.updatedAt).toLocaleDateString(
                                "en-US",
                                {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                },
                              )
                            : candidate.createdAt
                              ? new Date(
                                  candidate.createdAt,
                                ).toLocaleDateString("en-US", {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                })
                              : "—"}
                        </TableCell>
                        <TableCell className="py-4 px-6 whitespace-nowrap align-middle">
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRowClick(candidate);
                              }}
                              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-sm font-medium shadow-sm transition-colors duration-200 cursor-pointer"
                            >
                              <Eye className="h-4 w-4" />
                              View
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <PaginationComponent
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={total}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={(size) => setItemsPerPage(size)}
                itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                showItemsPerPage={true}
                showInfo={true}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CandidateTablePage(props: Props) {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <CandidateTablePageContent {...props} />
    </Suspense>
  );
}