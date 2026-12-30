"use client";

import { useEffect, useState, useRef, useMemo, useCallback, Suspense } from "react";
import { useRouter } from "next/navigation";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import {
  STATS_CARD_URL_PARAMS,
  StatsCardBanner,
  useStatsCardFilter,
} from "@/components/common/useStatsCardFilter";

/** Dashboard stat cards that link to this list with their date. */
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
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  User,
  Calendar,
  X,
  Download,
} from "lucide-react";
import toast from "react-hot-toast";
import { exportPoeaCandidatesToExcel } from "@/utils/poeaCandidateExport";
import { getPoeaCandidates, type PoeaCandidate } from "@/api/visa-poea";
import type { PoeaStatus } from "@/api/visa-poea";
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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

type SortKey =
  | "employeeId"
  | "fullName"
  | "email"
  | "positionAppliedFor"
  | "nationality"
  | "divisionCode"
  | "createdAt"
  | "updatedAt"
  | "receivedAt";

type DateFilterMode = "all" | "day" | "month";

interface PoeaTablePageProps {
  title: string;
  description: string;
  status?: PoeaStatus;
  filter: "total" | "pending" | "approved" | "reverted";
  emptyMessage?: string;
  showExport?: boolean;
}

function PoeaTablePageContent({
  title,
  description,
  status,
  filter,
  emptyMessage = "No POEA applications found.",
  showExport: showExportProp,
}: PoeaTablePageProps) {
  const showExport = showExportProp ?? true;
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [candidates, setCandidates] = useState<PoeaCandidate[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState("");

  // Filters live in the URL query string (not component state) so they
  // survive navigating to a candidate's detail page and back.
  const { get, getNumber, setParams, clearParams } = useUrlFilters();
  const { statsCardOn, statsCardParams, statsCardLabel, clearStatsCard } =
    useStatsCardFilter(STATS_CARD_LABELS);
  const search = get("search", "");
  const divisionFilter = get("division");
  const subdivisionFilter = get("subdivision");
  const stageFilter = get("stage");
  const [dateFilterMode] = useState<DateFilterMode>("all");
  const sortKey = get("sortKey", "updatedAt") as SortKey;
  const sortOrder = get("sortOrder", "desc") as "asc" | "desc";
  const currentPage = getNumber("page", 1);
  const itemsPerPage = getNumber("limit", 10);

  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    setSearchInput(search);
  }, [search]);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setParams({ search: value });
    }, 400);
  };

  const setDivisionFilter = (v: string) =>
    setParams({ division: v, subdivision: "all" });
  const setSubdivisionFilter = (v: string) => setParams({ subdivision: v });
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

  // Create lookup maps for division and subdivision names
  const divisionNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    availableDivisions.forEach((div) => {
      map[div.code] = div.name;
    });
    return map;
  }, [availableDivisions]);

  const subdivisionNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    availableSubdivisions.forEach((sub) => {
      map[sub.code] = sub.name;
    });
    return map;
  }, [availableSubdivisions]);

  const baseRoute = `/visa/poea/${filter}`;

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
    { value: "POEA_VISA_PROCESSOR", label: "POEA Visa Processor" },
  ];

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
    POEA_VISA_PROCESSOR: "bg-violet-100 text-violet-800",
  };

  const getRoleLabel = (role: string | null | undefined) =>
    role ? (ROLE_LABELS[role] ?? role) : "—";

  const getRoleBadgeClass = (role: string | null | undefined) =>
    role ? (STAGE_COLORS[role] ?? "bg-gray-100 text-gray-700") : "bg-gray-100 text-gray-400";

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
      
      // A card on a past date can include candidates who have since moved on,
      // so the page's own status filter is off while a card is open.
      const res = await getPoeaCandidates(statsCardParams ? undefined : status, {
        ...statsCardParams,
        page: currentPage,
        limit: itemsPerPage,
        search: search || undefined,
        divisionCode: divisionFilter !== "all" ? divisionFilter : undefined,
        subdivisionCode: subdivisionFilter !== "all" ? subdivisionFilter : undefined,
        stageFilter: stageFilter !== "all" ? stageFilter : undefined,
        sortBy: sortKey,
        sortOrder,
      });
      
      if (res?.success) {
        setCandidates(res.data);
        setTotal(res.total ?? 0);
        setTotalPages(res.totalPages ?? 1);
      } else {
        setCandidates([]);
        setTotal(0);
        setTotalPages(1);
        setError(res?.message || "Failed to load applications.");
      }
    } catch (err) {
      setCandidates([]);
      setTotal(0);
      setTotalPages(1);
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [status, statsCardParams, currentPage, itemsPerPage, search, divisionFilter, subdivisionFilter, stageFilter, sortKey, sortOrder]);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setParams({ sortOrder: sortOrder === "asc" ? "desc" : "asc" });
    } else {
      setParams({
        sortKey: key,
        sortOrder:
          key === "updatedAt" || key === "createdAt" || key === "receivedAt"
            ? "desc"
            : "asc",
      });
    }
  };

  const handleItemsPerPageChange = (value: number) => setItemsPerPage(value);

  const clearFilters = () => {
    setSearchInput("");
    // Preserve rows-per-page and sort across a clear; drop every other filter.
    clearParams(["limit", "sortKey", "sortOrder", ...STATS_CARD_URL_PARAMS]);
  };

  const hasActiveFilters =
    search.trim() ||
    divisionFilter !== "all" ||
    subdivisionFilter !== "all" ||
    stageFilter !== "all" ||
    dateFilterMode !== "all";

  const handleExportExcel = async () => {
    try {
      setExporting(true);
      const queryParams = {
        ...statsCardParams,
        search: search || undefined,
        divisionCode: divisionFilter !== "all" ? divisionFilter : undefined,
        subdivisionCode: subdivisionFilter !== "all" ? subdivisionFilter : undefined,
        stageFilter: stageFilter !== "all" ? stageFilter : undefined,
        sortBy: sortKey,
        sortOrder,
      };

      const pageSize = 100;
      const totalToFetch = total > 0 ? total : 100;
      const pagesCount = Math.max(1, Math.ceil(totalToFetch / pageSize));

      let allCandidates: PoeaCandidate[] = [];
      if (pagesCount === 1) {
        const res = await getPoeaCandidates(
          statsCardParams ? undefined : status,
          {
            ...queryParams,
            page: 1,
            limit: pageSize,
          }
        );
        allCandidates = res?.data ?? [];
      } else {
        const pagePromises = [];
        for (let p = 1; p <= pagesCount; p++) {
          pagePromises.push(
            getPoeaCandidates(
              statsCardParams ? undefined : status,
              {
                ...queryParams,
                page: p,
                limit: pageSize,
              }
            )
          );
        }
        const responses = await Promise.all(pagePromises);
        allCandidates = responses.flatMap((r) => r?.data ?? []);
      }

      if (allCandidates.length === 0 && candidates.length > 0) {
        allCandidates = candidates;
      }

      const cleanTitle = (title || "POEA")
        .replace(/[–—]/g, "-")
        .trim();
      const filenamePrefix = cleanTitle
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .replace(/_+/g, "_")
        .replace(/^_|_$/g, "");

      await exportPoeaCandidatesToExcel(
        allCandidates,
        cleanTitle,
        filenamePrefix || "POEA",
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

  const SortIcon = ({ columnKey }: { columnKey: SortKey }) => {
    if (sortKey !== columnKey) {
      return <ArrowUpDown className="h-4 w-4 opacity-60" />;
    }
    return sortOrder === "asc" ? (
      <ArrowUp className="h-4 w-4" />
    ) : (
      <ArrowDown className="h-4 w-4" />
    );
  };

  const handleRowClick = (candidate: PoeaCandidate) => {
    router.push(`${baseRoute}/${candidate.id}`);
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
      {[1, 2, 3, 4, 5].map((ri) => (
        <div
          key={ri}
          className="flex items-center border-b border-gray-100 last:border-b-0 py-4 px-6"
        >
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((ci) => (
            <div key={ci} className="flex-1">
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
      <h3 className="text-lg font-semibold text-gray-900 mb-1">
        {emptyMessage}
      </h3>
      <p className="text-sm text-gray-500">Refresh the page to load applications.</p>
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

        {/* Search & filters */}
        <section className="rounded-xl border border-gray-200/80 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="search" className="sr-only">
                Search applications
              </label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  id="search"
                  placeholder="Search..."
                  value={searchInput}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="h-8 w-72 min-w-[240px] pl-8 pr-2.5 text-sm border-gray-200 bg-white"
                />
              </div>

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
                disabled={divisionFilter === "all" && filteredSubdivisions.length === 0}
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
                  {divisionFilter !== "all" && filteredSubdivisions.length === 0 && (
                    <SelectItem value="no-subdivisions" disabled>
                      No subdivisions available
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>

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

        {/* Table card */}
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
            divisionFilter !== "all" || 
            subdivisionFilter !== "all" ||
            stageFilter !== "all" ? (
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
                <Table className="w-full min-w-[1300px] table-auto">
                  <TableHeader className="bg-white">
                    <TableRow className="border-b border-gray-200 hover:bg-transparent">
                      <TableHead
                        className="w-[8%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap cursor-pointer select-none hover:bg-gray-100/80 transition-colors"
                        onClick={() => handleSort("employeeId")}
                      >
                        <div className="flex items-center gap-1.5">
                          Employee ID
                          <SortIcon columnKey="employeeId" />
                        </div>
                      </TableHead>
                      <TableHead
                        className="w-[13%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 transition-colors whitespace-nowrap"
                        onClick={() => handleSort("fullName")}
                      >
                        <div className="flex items-center gap-1.5">
                          Full Name
                          <SortIcon columnKey="fullName" />
                        </div>
                      </TableHead>
                      <TableHead
                        className="w-[9%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 transition-colors whitespace-nowrap"
                        onClick={() => handleSort("nationality")}
                      >
                        <div className="flex items-center gap-1.5">
                          Nationality
                          <SortIcon columnKey="nationality" />
                        </div>
                      </TableHead>
                      <TableHead
                        className="w-[14%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 transition-colors whitespace-nowrap"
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
                      <TableHead className="w-[14%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                        Current Stage
                      </TableHead>
                      
                      <TableHead
                        className="w-[9%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 transition-colors whitespace-nowrap"
                        onClick={() => handleSort("updatedAt")}
                      >
                        <div className="flex items-center gap-1.5">
                          Updated
                          <SortIcon columnKey="updatedAt" />
                        </div>
                      </TableHead>
                      <TableHead className="w-[9%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap text-right">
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
                        <TableCell className="py-4 px-6 font-medium text-gray-900 text-sm whitespace-nowrap">
                          <span className="block truncate max-w-[100px]" title={candidate.employeeId ?? candidate.employeeNo ?? ""}>
                            {candidate.employeeId ?? candidate.employeeNo ?? "—"}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm">
                          <div className="flex items-center gap-2">
                            <Avatar className="h-10 w-10 shrink-0 rounded-full border-2 border-gray-100">
                              {candidate.profilePhotoUrl ? (
                                <AvatarImage
                                  src={candidate.profilePhotoUrl}
                                  alt={candidate.fullName ?? candidate.nameWithInitials ?? ""}
                                  className="object-cover"
                                />
                              ) : null}
                              <AvatarFallback className="rounded-full bg-gradient-to-br from-blue-100 to-blue-200 text-blue-600">
                                <User className="h-5 w-5" />
                              </AvatarFallback>
                            </Avatar>
                            <span className="block truncate max-w-[120px]" title={candidate.fullName ?? candidate.nameWithInitials ?? ""}>
                              {candidate.fullName ?? candidate.nameWithInitials ?? "—"}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm whitespace-nowrap">
                          <span className="block truncate max-w-[100px]" title={candidate.nationality ?? ""}>
                            {candidate.nationality ?? "—"}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm">
                          <span className="block truncate max-w-[130px]" title={candidate.positionAppliedFor ?? candidate.designation ?? ""}>
                            {candidate.positionAppliedFor ?? candidate.designation ?? "—"}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm whitespace-nowrap">
                          <span className="block truncate max-w-[100px]" title={candidate.divisionName || "—"}>
                            {candidate.divisionName || "—"}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm whitespace-nowrap">
                          <span className="block truncate max-w-[100px]" title={ candidate.subDivisionName || "—"}>
                            {candidate.subDivisionName || "—"}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-sm whitespace-nowrap">
                          <div className="flex flex-col gap-1">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 text-xs rounded-full font-medium w-fit ${getRoleBadgeClass(candidate.currentWorkflowStage)}`}
                            >
                              {getRoleLabel(candidate.currentWorkflowStage)}
                            </span>
                            {candidate.receivedFrom && (
                              <span className="text-xs text-gray-500 truncate max-w-[100px]" title={`From: ${getRoleLabel(candidate.receivedFrom)}`}>
                                from {getRoleLabel(candidate.receivedFrom)}
                              </span>
                            )}

                            {candidate.receivedAt
                            ? new Date(candidate.receivedAt).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })
                            : "—"}
                          </div>
                        </TableCell>
                       
                        <TableCell className="py-4 px-6 text-gray-600 text-sm whitespace-nowrap">
                          {candidate.updatedAt
                            ? new Date(candidate.updatedAt).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })
                            : candidate.createdAt
                              ? new Date(candidate.createdAt).toLocaleDateString("en-US", {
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

export default function PoeaTablePage(props: PoeaTablePageProps) {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <PoeaTablePageContent {...props} />
    </Suspense>
  );
}