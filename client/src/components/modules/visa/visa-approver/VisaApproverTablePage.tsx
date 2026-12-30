"use client";

import { useEffect, useState, useRef, useMemo, useCallback, Suspense } from "react";
import { useRouter } from "next/navigation";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import {
  STATS_CARD_URL_PARAMS,
  StatsCardBanner,
  useStatsCardFilter,
} from "@/components/common/useStatsCardFilter";

/** Dashboard stat cards that link to these lists with their date. */
const STATS_CARD_LABELS: Record<string, string> = {
  received: "Total",
  pending: "Pending Review",
  approved: "Approved",
  reverted: "Reverted",
};
import {
  Eye,
  RefreshCw,
  Search,
  Filter,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  User,
  Calendar,
  X,
  Download,
} from "lucide-react";
import toast from "react-hot-toast";
import { exportVisaApproverToExcel } from "@/utils/visaApproverExport";
import { getVisaApproverCandidatesByStatus } from "@/api/visa-approver";
import type {
  VisaApproverCandidate,
  VisaApproverStatus,
} from "@/api/visa-approver";
import {
  getDivisionSubdivisionFilterOptions,
  DivisionFilterOption,
  SubdivisionFilterOption,
} from "@/api/onboarding-team";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { slugify } from "@/utils/slug-id";

const PAGE_SIZE_OPTIONS = [5, 10, 20, 25];

const ENTRY_TYPES = ["LE", "ENTRY_VISA", "POEA"];

type DateFilterMode = "all" | "day" | "month";

/** Converts a day ("YYYY-MM-DD") or month ("YYYY-MM") picker value into an
 * inclusive createdFrom/createdTo ISO range. The backend filters these by the
 * candidate's Division Head approval date, not by record creation date. */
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

const statusColor: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  APPROVED: "bg-emerald-100 text-emerald-800",
  RETURNED: "bg-red-100 text-red-800",
  IN_PROGRESS: "bg-blue-100 text-blue-800",
};

type SortKey =
  | "fullName"
  | "nationality"
  | "entryType"
  | "positionAppliedFor"
  | "updatedAt"
  | "receivedAt";

interface VisaApproverTablePageProps {
  title: string;
  description: string;
  status?: VisaApproverStatus;
  baseRoute: string;
  emptyMessage?: string;
  showStatusColumn?: boolean;
  showExport?: boolean;
}

function VisaApproverTablePageContent({
  title,
  description,
  status,
  baseRoute,
  emptyMessage = "No applications found.",
  showStatusColumn = false,
  showExport = false,
}: VisaApproverTablePageProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [candidates, setCandidates] = useState<VisaApproverCandidate[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");

  // Filters live in the URL query string (not component state) so they
  // survive navigating to a candidate's detail page and back.
  const { get, getNumber, setParams, clearParams } = useUrlFilters();
  const search = get("search", "");
  const entryTypeFilter = get("entryType");
  const divisionFilter = get("division");
  const subdivisionFilter = get("subdivision");
  const { statsCardOn, statsCardParams, statsCardLabel, clearStatsCard } =
    useStatsCardFilter(STATS_CARD_LABELS);
  // The card already sets the records and date, so the list's own status and
  // date filters are off (a past date can include candidates who moved on).
  const dateFilterMode = (
    statsCardOn ? "all" : get("dateMode")
  ) as DateFilterMode;
  const dateFilterValue = get("dateValue", "");
  const sortKey = get("sortKey", "updatedAt") as SortKey;
  const sortOrder = get("sortOrder", "desc") as "asc" | "desc";
  const stageFilter = get("stage");
  const currentPage = getNumber("page", 1);
  const itemsPerPage = getNumber("limit", 10);

  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  const setEntryTypeFilter = (v: string) => setParams({ entryType: v });
  const setDivisionFilter = (v: string) =>
    setParams({ division: v, subdivision: "all" });
  const setSubdivisionFilter = (v: string) => setParams({ subdivision: v });
  const setDateFilterMode = (v: string) =>
    setParams({ dateMode: v, dateValue: "" });
  const setDateFilterValue = (v: string) => setParams({ dateValue: v });
  const setStageFilter = (v: string) => setParams({ stage: v });
  const setCurrentPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setItemsPerPage = (v: number) => setParams({ limit: v, page: 1 });

  // Filter options
  const [availableDivisions, setAvailableDivisions] = useState<
    DivisionFilterOption[]
  >([]);
  const [availableSubdivisions, setAvailableSubdivisions] = useState<
    SubdivisionFilterOption[]
  >([]);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const apiStatus =
    status === "all" || !status ? undefined : (status as VisaApproverStatus);

  // Fetch filter options on mount
  useEffect(() => {
    getDivisionSubdivisionFilterOptions()
      .then((res) => {
        if (res.success) {
          setAvailableDivisions(res.data.divisions);
          setAvailableSubdivisions(res.data.subdivisions);
        }
      })
      .catch(console.error);
  }, []);

  // Get filtered subdivisions based on selected division
  const filteredSubdivisions = useMemo(() => {
    if (divisionFilter === "all") {
      return availableSubdivisions;
    }
    
    // Find the division by code to get its ID
    const selectedDivision = availableDivisions.find(
      (d) => d.code === divisionFilter
    );
    
    if (!selectedDivision) {
      return [];
    }
    
    return availableSubdivisions.filter(
      (sub) => sub.divisionId === selectedDivision.id
    );
  }, [divisionFilter, availableDivisions, availableSubdivisions]);

  const fetchCandidates = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const { createdFrom, createdTo } = getCreatedDateRange(dateFilterMode, dateFilterValue);
      const res = await getVisaApproverCandidatesByStatus({
        ...statsCardParams,
        status: statsCardParams ? undefined : apiStatus,
        page: currentPage,
        limit: itemsPerPage,
        search: search || undefined,
        entryType: entryTypeFilter !== "all" ? entryTypeFilter : undefined,
        divisionCode: divisionFilter !== "all" ? divisionFilter : undefined,
        subdivisionCode: subdivisionFilter !== "all" ? subdivisionFilter : undefined,
        sortBy: sortKey,
        sortOrder,
        createdFrom,
        createdTo,
        stageFilter: stageFilter !== "all" ? stageFilter : undefined,
      });
      if (res?.success && Array.isArray(res.data)) {
        setCandidates(res.data);
        setTotal(res.total ?? 0);
      } else {
        setCandidates([]);
        setTotal(0);
        if (!res?.success) setError(res?.message || "Failed to load applications.");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setCandidates([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [
    currentPage,
    itemsPerPage,
    search,
    entryTypeFilter,
    divisionFilter,
    subdivisionFilter,
    stageFilter,
    sortKey,
    sortOrder,
    apiStatus,
    dateFilterMode,
    dateFilterValue,
    statsCardParams,
  ]);

  // Fetch on page / page-size / search / filter / sort change
  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  // Debounce search input before committing it to the URL (and fetching)
  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setParams({ search: value });
    }, 400);
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setParams({ sortOrder: sortOrder === "asc" ? "desc" : "asc" });
    } else {
      setParams({
        sortKey: key,
        sortOrder: key === "updatedAt" || key === "receivedAt" ? "desc" : "asc",
      });
    }
  };

  const handleEntryTypeChange = (value: string) => setEntryTypeFilter(value);

  const handleItemsPerPageChange = (value: number) => setItemsPerPage(value);

  const clearFilters = () => {
    setSearchInput("");
    // Preserve rows-per-page and sort across a clear; drop every other filter.
    clearParams(["limit", "sortKey", "sortOrder", ...STATS_CARD_URL_PARAMS]);
  };

  const [exporting, setExporting] = useState(false);

  const handleExportExcel = async () => {
    if (exporting) return;
    try {
      setExporting(true);
      const { createdFrom, createdTo } = getCreatedDateRange(
        dateFilterMode,
        dateFilterValue,
      );
      const queryParams = {
        ...statsCardParams,
        status: statsCardParams ? undefined : apiStatus,
        search: search || undefined,
        entryType: entryTypeFilter !== "all" ? entryTypeFilter : undefined,
        divisionCode: divisionFilter !== "all" ? divisionFilter : undefined,
        subdivisionCode: subdivisionFilter !== "all" ? subdivisionFilter : undefined,
        sortBy: sortKey,
        sortOrder,
        createdFrom,
        createdTo,
        stageFilter: stageFilter !== "all" ? stageFilter : undefined,
      };

      const pageSize = 100;
      const totalToFetch = total > 0 ? total : 100;
      const pagesCount = Math.max(1, Math.ceil(totalToFetch / pageSize));

      let allCandidates: VisaApproverCandidate[] = [];
      if (pagesCount === 1) {
        const res = await getVisaApproverCandidatesByStatus({
          ...queryParams,
          page: 1,
          limit: pageSize,
        });
        allCandidates = res?.data ?? [];
      } else {
        const pagePromises = [];
        for (let p = 1; p <= pagesCount; p++) {
          pagePromises.push(
            getVisaApproverCandidatesByStatus({
              ...queryParams,
              page: p,
              limit: pageSize,
            }),
          );
        }
        const responses = await Promise.all(pagePromises);
        allCandidates = responses.flatMap((r) => r?.data ?? []);
      }

      if (allCandidates.length === 0 && candidates.length > 0) {
        allCandidates = candidates;
      }

      const cleanTitle = (title || "Visa Approver Total")
        .replace(/[–—]/g, "-")
        .trim();
      const filenamePrefix = cleanTitle
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .replace(/_+/g, "_")
        .replace(/^_|_$/g, "");

      await exportVisaApproverToExcel(
        allCandidates,
        cleanTitle,
        filenamePrefix || "Visa_Approver_Export",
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
    entryTypeFilter !== "all" ||
    divisionFilter !== "all" ||
    subdivisionFilter !== "all" ||
    stageFilter !== "all" ||
    dateFilterMode !== "all";

  const getDisplayName = (row: VisaApproverCandidate) =>
    row.candidateName || row.fullName || "—";
  const getCandidateType = (row: VisaApproverCandidate) =>
    row.candidateType || (row.isExpat ? "Expat" : "Local");
  const getPosition = (row: VisaApproverCandidate) =>
    row.positionAppliedFor || row.designation || "—";

  /** Human-readable label for a backend role key */
  const ROLE_LABELS: Record<string, string> = {
    DIVISION_HEAD: "Division Head",
    DIVISION_ER: "Division ER",
    VISA_REVIEWER: "Visa Reviewer",
    VISA_APPROVER: "Visa Approver",
    VISA_TEAM_HEAD: "Visa Team Head",
    VISA_TEAM: "Visa Team",
    HRBP: "HRBP",
    HRBP_HEAD: "HRBP Head",
    SENIOR_MANAGER_HR: "Senior Manager HR",
    GM: "GM",
    CEO: "CEO",
    COO: "COO",
    CANDIDATE: "Candidate",
    POEA_VISA_PROCESSOR: "POEA Visa Processor",
  };

  /** Color classes per role for the stage badge */
  const STAGE_COLORS: Record<string, string> = {
    DIVISION_HEAD: "bg-purple-100 text-purple-800",
    DIVISION_ER: "bg-indigo-100 text-indigo-800",
    VISA_REVIEWER: "bg-cyan-100 text-cyan-800",
    VISA_APPROVER: "bg-blue-100 text-blue-800",
    VISA_TEAM_HEAD: "bg-teal-100 text-teal-800",
    VISA_TEAM: "bg-sky-100 text-sky-800",
    HRBP: "bg-pink-100 text-pink-800",
    HRBP_HEAD: "bg-rose-100 text-rose-800",
    SENIOR_MANAGER_HR: "bg-orange-100 text-orange-800",
    GM: "bg-yellow-100 text-yellow-800",
    CEO: "bg-red-100 text-red-800",
  };

  const getRoleLabel = (role: string | null | undefined) =>
    role ? (ROLE_LABELS[role] ?? role) : "—";

  const getRoleBadgeClass = (role: string | null | undefined) =>
    role ? (STAGE_COLORS[role] ?? "bg-gray-100 text-gray-700") : "bg-gray-100 text-gray-400";

  /** Visa workflow stage options for the stage filter dropdown */
  const WORKFLOW_STAGES = [
    { value: "DIVISION_HEAD", label: "Division Head" },
    { value: "DIVISION_ER", label: "Division ER" },
    { value: "VISA_REVIEWER", label: "Visa Reviewer" },
    { value: "VISA_APPROVER", label: "Visa Approver" },
    { value: "VISA_TEAM_HEAD", label: "Visa Team Head" },
    { value: "VISA_TEAM", label: "Visa Team" },
    { value: "SENIOR_MANAGER_HR", label: "SM HR / GM HR" },
    { value: "CEO", label: "CEO" },
  ];

  const totalPages = Math.max(1, Math.ceil(total / itemsPerPage));

  const SortIcon = ({ columnKey }: { columnKey: SortKey }) => {
    if (sortKey !== columnKey) return <ArrowUpDown className="h-4 w-4 opacity-60" />;
    return sortOrder === "asc" ? (
      <ArrowUp className="h-4 w-4" />
    ) : (
      <ArrowDown className="h-4 w-4" />
    );
  };

  const handleRowClick = (candidate: VisaApproverCandidate) => {
    const name = getDisplayName(candidate);
    const nameParam =
      name && name !== "—" ? `?name=${encodeURIComponent(slugify(name))}` : "";
    router.push(`${baseRoute}/${candidate.id}${nameParam}`);
  };

  const renderSkeleton = () => (
    <div className="w-full">
      <div className="flex border-b border-gray-200 bg-gray-50/80">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((index) => (
          <div
            key={index}
            className="flex-1 py-4 px-6 border-r border-gray-100 last:border-r-0"
          >
            <div className="h-4 w-24 bg-gray-200 rounded animate-pulse max-w-full" />
          </div>
        ))}
      </div>
      {[1, 2, 3, 4, 5].map((rowIndex) => (
        <div
          key={rowIndex}
          className="flex items-center border-b border-gray-100 last:border-b-0 py-4 px-6"
        >
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((colIndex) => (
            <div key={colIndex} className="flex-1">
              <div className="h-4 w-20 bg-gray-100 rounded animate-pulse max-w-full" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );

  const renderEmptyState = () => (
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
      <h3 className="text-lg font-semibold text-gray-900 mb-1">{emptyMessage}</h3>
      <p className="text-sm text-gray-500">Refresh the page to load applications.</p>
    </div>
  );

  return (
    <div className="w-full min-w-0 overflow-x-hidden">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-4 space-y-6">
        {statsCardOn && (
          <StatsCardBanner label={statsCardLabel} onClear={clearStatsCard} />
        )}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">
              {title}
              <span className="text-black">({total})</span>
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
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-green-300 bg-green-50 text-sm font-medium text-green-700 shadow-sm hover:bg-green-100 transition-colors duration-200 shrink-0 disabled:opacity-50 cursor-pointer"
              >
                <Download
                  className={`h-4 w-4 ${exporting ? "animate-spin" : ""}`}
                />
                {exporting ? "Exporting..." : "Export Excel"}
              </button>
            )}
          </div>
        </div>

        <section className="rounded-xl border border-gray-200/80 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search..."
                  value={searchInput}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="h-8 w-72 min-w-60 pl-8 pr-2.5 text-sm border-gray-200 bg-white"
                />
              </div>
              <Select
                value={entryTypeFilter}
                onValueChange={handleEntryTypeChange}
              >
                <SelectTrigger className="h-8 w-36 text-sm border-gray-200 bg-white">
                  <Filter className="h-3.5 w-3.5 text-gray-500 mr-1.5 shrink-0" />
                  <SelectValue placeholder="Entry type" />
                </SelectTrigger>
                <SelectContent align="end" className="bg-white">
                  <SelectItem value="all">All entry types</SelectItem>
                  {ENTRY_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Workflow stage filter */}
              <Select
                value={stageFilter}
                onValueChange={(value) => setStageFilter(value)}
              >
                <SelectTrigger className="h-8 w-44 text-sm border-gray-200 bg-white">
                  <Filter className="h-3.5 w-3.5 text-gray-500 mr-1.5 shrink-0" />
                  <SelectValue placeholder="All Stages" />
                </SelectTrigger>
                <SelectContent align="end" className="bg-white">
                  <SelectItem value="all">All Stages</SelectItem>
                  {WORKFLOW_STAGES.map((stage) => (
                    <SelectItem key={stage.value} value={stage.value}>
                      {stage.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Select
                value={divisionFilter}
                onValueChange={(value) => setDivisionFilter(value)}
              >
                <SelectTrigger className="h-8 w-48 text-sm border-gray-200 bg-white">
                  <Filter className="h-3.5 w-3.5 text-gray-500 mr-1.5 shrink-0" />
                  <SelectValue placeholder="All Divisions" />
                </SelectTrigger>
                <SelectContent align="end" className="bg-white max-h-60">
                  <SelectItem value="all">All Divisions</SelectItem>
                  {availableDivisions.map((division) => (
                    <SelectItem key={division.code} value={division.code}>
                      {division.code} — {division.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={subdivisionFilter}
                onValueChange={(value) => setSubdivisionFilter(value)}
                disabled={
                  divisionFilter === "all" && filteredSubdivisions.length === 0
                }
              >
                <SelectTrigger className="h-8 w-48 text-sm border-gray-200 bg-white">
                  <Filter className="h-3.5 w-3.5 text-gray-500 mr-1.5 shrink-0" />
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
                  {divisionFilter !== "all" &&
                    filteredSubdivisions.length === 0 && (
                      <SelectItem value="no-subdivisions" disabled>
                        No subdivisions available
                      </SelectItem>
                    )}
                </SelectContent>
              </Select>

              {!statsCardOn && (
                <Select
                  value={dateFilterMode}
                  onValueChange={(value: DateFilterMode) => setDateFilterMode(value)}
                >
                  <SelectTrigger className="h-8 w-44 text-sm border-gray-200 bg-white">
                    <Calendar className="h-3.5 w-3.5 text-gray-500 mr-1.5 shrink-0" />
                    <SelectValue placeholder="Division Head Approved" />
                  </SelectTrigger>
                  <SelectContent align="end" className="bg-white">
                    <SelectItem value="all">All Time</SelectItem>
                    <SelectItem value="day">Day</SelectItem>
                    <SelectItem value="month">Month</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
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
          </div>
        </section>

        <div className="bg-white border border-gray-200/80 rounded-xl shadow-sm overflow-hidden">
          {error && (
            <div className="mx-6 mt-6 p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          {loading ? (
            <div className="p-6">{renderSkeleton()}</div>
          ) : candidates.length === 0 ? (
            search ||
            entryTypeFilter !== "all" ||
            divisionFilter !== "all" ||
            subdivisionFilter !== "all" ? (
              <div className="flex flex-col items-center justify-center py-20 px-6">
                <p className="text-gray-600 font-medium">
                  No applications match your search.
                </p>
                <p className="text-sm text-gray-500 mt-1">
                  Try adjusting the search or filters.
                </p>
              </div>
            ) : (
              renderEmptyState()
            )
          ) : (
            <>
              <div className="w-full overflow-x-auto">
                <Table className="w-full min-w-[1400px] table-auto">
                  <TableHeader className="bg-white">
                    <TableRow className="border-b border-gray-200 hover:bg-transparent">
                      <TableHead
                        className="w-[12%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 whitespace-nowrap"
                        onClick={() => handleSort("fullName")}
                      >
                        <div className="flex items-center gap-1.5">
                          Candidate
                          <SortIcon columnKey="fullName" />
                        </div>
                      </TableHead>
                      <TableHead className="w-[7%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                        Type
                      </TableHead>
                      <TableHead
                        className="w-[8%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 whitespace-nowrap"
                        onClick={() => handleSort("nationality")}
                      >
                        <div className="flex items-center gap-1.5">
                          Nationality
                          <SortIcon columnKey="nationality" />
                        </div>
                      </TableHead>
                      <TableHead
                        className="w-[8%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 whitespace-nowrap"
                        onClick={() => handleSort("entryType")}
                      >
                        <div className="flex items-center gap-1.5">
                          Entry type
                          <SortIcon columnKey="entryType" />
                        </div>
                      </TableHead>
                      <TableHead
                        className="w-[12%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 whitespace-nowrap"
                        onClick={() => handleSort("positionAppliedFor")}
                      >
                        <div className="flex items-center gap-1.5">
                          Position
                          <SortIcon columnKey="positionAppliedFor" />
                        </div>
                      </TableHead>
                      <TableHead className="w-[10%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                        Division
                      </TableHead>
                      <TableHead className="w-[10%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                        Sub Division
                      </TableHead>
                      <TableHead className="w-[13%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                        Current Stage
                      </TableHead>
                      
                      {showStatusColumn && (
                        <TableHead className="w-[8%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                          Status
                        </TableHead>
                      )}
                      <TableHead
                        className="w-[8%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 whitespace-nowrap"
                        onClick={() => handleSort("updatedAt")}
                      >
                        <div className="flex items-center gap-1.5">
                          Updated
                          <SortIcon columnKey="updatedAt" />
                        </div>
                      </TableHead>
                      <TableHead className="w-[8%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap text-right">
                        Action
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {candidates.map((row, index) => (
                      <TableRow
                        key={row.id}
                        className={`border-b border-gray-100 last:border-0 ${
                          index % 2 === 0 ? "bg-gray-50/40" : "bg-white"
                        } hover:bg-blue-50/40 transition-colors duration-150 cursor-pointer`}
                        onClick={() => handleRowClick(row)}
                      >
                        <TableCell className="py-4 px-6 text-gray-700 text-sm">
                          <div className="flex items-center gap-2">
                            <Avatar className="h-10 w-10 shrink-0 rounded-full border-2 border-gray-100">
                              {row.profilePhotoUrl ? (
                                <AvatarImage
                                  src={row.profilePhotoUrl}
                                  alt={getDisplayName(row)}
                                  className="object-cover"
                                />
                              ) : null}
                              <AvatarFallback className="rounded-full bg-gradient-to-br from-blue-100 to-blue-200 text-blue-600">
                                <User className="h-5 w-5" />
                              </AvatarFallback>
                            </Avatar>
                            <span
                              className="block truncate max-w-[120px]"
                              title={getDisplayName(row)}
                            >
                              {getDisplayName(row)}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm whitespace-nowrap">
                          <span
                            className={`px-2 py-1 text-xs rounded-full whitespace-nowrap ${
                              row.isExpat
                                ? "bg-blue-100 text-blue-800"
                                : "bg-green-100 text-green-800"
                            }`}
                          >
                            {getCandidateType(row)}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm whitespace-nowrap">
                          <span
                            className="block truncate max-w-[100px]"
                            title={row.nationality ?? ""}
                          >
                            {row.nationality ?? "—"}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm whitespace-nowrap">
                          <span
                            className="block truncate max-w-[100px]"
                            title={row.entryType ?? ""}
                          >
                            {row.entryType ?? "—"}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm">
                          <span
                            className="block truncate max-w-[150px]"
                            title={getPosition(row)}
                          >
                            {getPosition(row)}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm whitespace-nowrap">
                          <span
                            className="block truncate max-w-[220px]"
                            title={row.divisionName ?? ""}
                          >
                            {row.divisionName ?? "—"}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm whitespace-nowrap">
                          <span
                            className="block truncate max-w-[220px]"
                            title={row.subDivisionName ?? ""}
                          >
                            {row.subDivisionName ?? "—"}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-sm whitespace-nowrap">
                          <div className="flex flex-col gap-1">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 text-xs rounded-full font-medium w-fit ${getRoleBadgeClass(row.currentWorkflowStage)}`}
                            >
                              {getRoleLabel(row.currentWorkflowStage)}
                            </span>
                            {row.receivedFrom && (
                              <span
                                className="text-xs text-gray-500 truncate max-w-[120px]"
                                title={`From: ${getRoleLabel(row.receivedFrom)}`}
                              >
                                from {getRoleLabel(row.receivedFrom)}
                              </span>
                            )}
                            {row.receivedAt && (
                              <span
                                className="text-xs text-gray-500 truncate"
                                title={new Date(
                                  row.receivedAt,
                                ).toLocaleString()}
                              >
                                at{" "}
                                {new Date(row.receivedAt).toLocaleString(
                                  "en-IN",
                                  {
                                    day: "2-digit",
                                    month: "short",
                                    year: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                    hour12: true,
                                  },
                                )}
                              </span>
                            )}
                          </div>
                        </TableCell>
                       
                        {showStatusColumn && (
                          <TableCell className="py-4 px-6 text-sm whitespace-nowrap">
                            <Badge
                              variant="secondary"
                              className={
                                statusColor[row.status ?? ""] ??
                                "bg-gray-100 text-gray-800"
                              }
                            >
                              {row.status ?? "—"}
                            </Badge>
                          </TableCell>
                        )}
                        <TableCell className="py-4 px-6 text-gray-600 text-sm whitespace-nowrap">
                          {row.updatedAt
                            ? new Date(row.updatedAt).toLocaleDateString(
                                "en-US",
                                {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                },
                              )
                            : row.createdAt
                              ? new Date(row.createdAt).toLocaleDateString(
                                  "en-US",
                                  {
                                    month: "short",
                                    day: "numeric",
                                    year: "numeric",
                                  },
                                )
                              : "—"}
                        </TableCell>
                        <TableCell className="py-4 px-6 whitespace-nowrap align-middle">
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRowClick(row);
                              }}
                              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-sm font-medium shadow-sm transition-colors duration-200 shrink-0 cursor-pointer"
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
                onItemsPerPageChange={handleItemsPerPageChange}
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

export default function VisaApproverTablePage(props: VisaApproverTablePageProps) {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <VisaApproverTablePageContent {...props} />
    </Suspense>
  );
}