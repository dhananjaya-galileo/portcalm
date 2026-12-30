"use client";

import Link from "next/link";
import { useEffect, useState, useMemo, useRef, Suspense } from "react";
import { useRouter } from "next/navigation";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import {
  STATS_CARD_URL_PARAMS,
  StatsCardBanner,
  useStatsCardFilter,
} from "@/components/common/useStatsCardFilter";

/** Dashboard stat cards that link to these lists with their date (Visa Team and Team Head). */
const STATS_CARD_LABELS: Record<string, string> = {
  received: "Total Applications",
  pending: "Pending",
  approved: "Approved",
  reverted: "Returned",
};
import {
  Eye,
  RefreshCw,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  User,
  Mail,
  FileText,
  Plane,
  ArrowLeft,
  Download,
  Calendar,
  Filter,
  X,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getVisaHeadCandidatesByStatus, getAllDivisionsForFilter } from "@/api/visa-head";
import { getNationality } from "@/utils/countries";
import type { VisaHeadStatus } from "@/api/visa-head";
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
import { Badge } from "@/components/ui/badge";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { EXPAT_TIMELINE_STAGES } from "@/utils/onboarding-timeline";

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

type VisaCandidate = {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  contactNumber?: string;
  positionAppliedFor?: string;
  divisionCode?: string;
  divisionName?: string;
  subdivisionCode?: string;
  subDivisionName?: string;
  nationality?: string;
  employmentType?: string;
  status?: string;
  isExpat?: boolean;
  visaType?: string;
  entryType?: string;
  passportNo?: string;
  updatedAt?: string;
  createdAt?: string;
  profilePhotoUrl?: string | null;
  currentWorkflowStage?: string | null;
  receivedFrom?: string | null;
  receivedAt?: string | null;
};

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

type SortKey =
  | "employeeId"
  | "fullName"
  | "email"
  | "contactNumber"
  | "positionAppliedFor"
  | "divisionCode"
  | "status"
  | "updatedAt"
  | "createdAt"
  | "receivedAt";

type FetchCandidatesResult = {
  success: boolean;
  data?: VisaCandidate[];
  pagination?: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
};

type ServerFetchFn = (
  status: VisaHeadStatus | undefined,
  page: number,
  pageSize: number,
  pendingPoliceClearance: boolean,
  filters?: {
    search?: string;
    divisionCode?: string;
    subdivisionCode?: string;
    nationality?: string;
    employmentType?: string;
    createdFrom?: string;
    createdTo?: string;
    stageFilter?: string;
  },
) => Promise<any>;

export type ExportFilters = {
  search?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  nationality?: string;
  employmentType?: string;
  createdFrom?: string;
  createdTo?: string;
  stageFilter?: string;
  pendingPoliceClearance?: boolean;
  /** Clicked dashboard stat card + day: export only its records. */
  statsCard?: string;
  statsDate?: string;
};

interface Props {
  title: string;
  description: string;
  status?: VisaHeadStatus;
  baseRoute: string;
  emptyMessage?: string;
  filter?: string;
  hideEmployeeId?: boolean;
  /** Optional custom fetcher (e.g. for Visa Team role). When provided, used instead of getVisaHeadCandidatesByStatus. */
  fetchCandidatesFn?: (filters?: any) => Promise<FetchCandidatesResult>;
  /** Server-side paginated fetcher with same signature as getVisaHeadCandidatesByStatus. Takes precedence over fetchCandidatesFn. */
  serverFetchFn?: ServerFetchFn;
  /** Backend-driven Excel export. When provided, the Export Excel button is shown. Receives current active filters. */
  exportFn?: (filters: ExportFilters) => Promise<Blob>;
}

function VisaCandidateTablePageContent({
  title,
  description,
  status: pageStatus,
  baseRoute,
  emptyMessage = "No visa applications found.",
  filter = "total",
  hideEmployeeId = false,
  fetchCandidatesFn,
  serverFetchFn,
  exportFn,
}: Props) {
  const showEmployeeId = !hideEmployeeId;
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [candidates, setCandidates] = useState<VisaCandidate[]>([]);
  const [error, setError] = useState("");
  const [serverPagination, setServerPagination] = useState<{
    total: number; page: number; pageSize: number; totalPages: number;
  } | null>(null);
  const [allDivisions, setAllDivisions] = useState<Array<{
    id: string;
    companyName: string;
    productCode: string;
    subDivisions: Array<{ id: string; lobCode: string; lobName: string }>;
  }>>([]);
  // Filters live in the URL query string (not component state) so they
  // survive navigating to a candidate's detail page and back.
  const { get, getNumber, setParams, clearParams } = useUrlFilters();
  const search = get("search", "");
  const divisionFilter = get("division");
  const subdivisionFilter = get("subdivision");
  const nationalityFilter = get("nationality");
  const employmentTypeFilter = get("employmentType");
  const { statsCardOn, statsCardParams, statsCardLabel, clearStatsCard } =
    useStatsCardFilter(STATS_CARD_LABELS);
  // From a stat card the card sets the records and date: the page's own status,
  // police clearance and date filters are off (a past date can include
  // candidates who have since moved on).
  const status = statsCardOn ? undefined : pageStatus;
  const dateFilterMode = (
    statsCardOn ? "all" : get("dateMode")
  ) as DateFilterMode;
  const dateFilterValue = get("dateValue", "");
  const pendingPoliceClearance =
    !statsCardOn && get("pendingPoliceClearance") === "true";
  const stageFilter = get("stage");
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
  const setNationalityFilter = (v: string) => setParams({ nationality: v });
  const setEmploymentTypeFilter = (v: string) =>
    setParams({ employmentType: v });
  const setDateFilterMode = (v: string) =>
    setParams({ dateMode: v, dateValue: "" });
  const setDateFilterValue = (v: string) => setParams({ dateValue: v });
  const setPendingPoliceClearance = (v: boolean) =>
    setParams({ pendingPoliceClearance: v ? "true" : "" });
  const setStageFilter = (v: string) => setParams({ stage: v });
  const setCurrentPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setItemsPerPage = (v: number) => setParams({ limit: v, page: 1 });

  const [availableEmploymentTypes, setAvailableEmploymentTypes] = useState<string[]>([]);

  const visaDashboardHref = useMemo(() => {
    const trimmed = baseRoute.replace(/\/$/, "");
    const i = trimmed.lastIndexOf("/");
    if (i <= 0) return "/visa/team";
    return trimmed.slice(0, i);
  }, [baseRoute]);

  const loadCandidates = async (
    page = currentPage,
    pageSize = itemsPerPage,
    overrideFilters?: {
      search?: string;
      divisionCode?: string;
      subdivisionCode?: string;
      nationality?: string;
      employmentType?: string;
      createdFrom?: string;
      createdTo?: string;
      stageFilter?: string;
      statsCard?: string;
      statsDate?: string;
    },
  ) => {
    try {
      setLoading(true);
      setError("");

      const activeFilters = overrideFilters ?? {
        search,
        divisionCode: divisionFilter,
        subdivisionCode: subdivisionFilter,
        nationality: nationalityFilter,
        employmentType: employmentTypeFilter,
        stageFilter: stageFilter !== "all" ? stageFilter : undefined,
        ...getCreatedDateRange(dateFilterMode, dateFilterValue),
        ...statsCardParams,
      };

      const res: FetchCandidatesResult = serverFetchFn
        ? await serverFetchFn(status, page, pageSize, pendingPoliceClearance, activeFilters)
        : fetchCandidatesFn
        ? await fetchCandidatesFn(activeFilters)
        : await getVisaHeadCandidatesByStatus(status, page, pageSize, pendingPoliceClearance, activeFilters);

      if (res?.success) {
        const rows = (res.data as VisaCandidate[]) || [];
        setCandidates(rows);
        if (!fetchCandidatesFn && res.pagination) {
          setServerPagination(res.pagination);
        } else {
          setServerPagination(null);
        }
        // Capture available employment types on the first unfiltered load
        if (
          !activeFilters.search &&
          activeFilters.divisionCode === "all" &&
          activeFilters.subdivisionCode === "all" &&
          activeFilters.nationality === "all" &&
          activeFilters.employmentType === "all"
        ) {
          const types = Array.from(
            new Set(rows.map((c) => c.employmentType).filter(Boolean) as string[])
          ).sort();
          if (types.length > 0) setAvailableEmploymentTypes(types);
        }
      } else {
        setCandidates([]);
        setServerPagination(null);
        setError("Failed to fetch visa applications");
      }
    } catch (err: any) {
      setError(err?.message || "Something went wrong");
      setCandidates([]);
      setServerPagination(null);
    } finally {
      setLoading(false);
    }
  };

  // Initial fetch (and refetch if status / custom-fetcher identity changes)
  useEffect(() => {
    loadCandidates(currentPage, itemsPerPage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchCandidatesFn ? "custom" : status]);

  useEffect(() => {
    getAllDivisionsForFilter()
      .then((res) => { if (res?.success) setAllDivisions(res.data); })
      .catch(() => {});
  }, []);

  // Re-fetch from the server whenever page, page size, committed search, or
  // any filter changes.
  useEffect(() => {
    loadCandidates(currentPage, itemsPerPage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    currentPage,
    itemsPerPage,
    search,
    divisionFilter,
    subdivisionFilter,
    nationalityFilter,
    employmentTypeFilter,
    dateFilterMode,
    dateFilterValue,
    pendingPoliceClearance,
    stageFilter,
    statsCardParams,
  ]);

  const uniqueDivisions = useMemo(() => allDivisions, [allDivisions]);

  const uniqueSubdivisions = useMemo(() => {
    if (divisionFilter === "all") return [];
    const div = allDivisions.find((d) => d.productCode === divisionFilter);
    return div?.subDivisions ?? [];
  }, [allDivisions, divisionFilter]);

  const allNationalities = useMemo(() => getNationality(), []);

  const uniqueEmploymentTypes = availableEmploymentTypes;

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

  const handleClearFilters = () => {
    setSearchInput("");
    // Preserve rows-per-page and sort across a clear; drop every other filter.
    clearParams(["limit", "sortKey", "sortOrder", ...STATS_CARD_URL_PARAMS]);
  };

  const hasActiveFilters =
    search.trim() !== "" ||
    divisionFilter !== "all" ||
    subdivisionFilter !== "all" ||
    nationalityFilter !== "all" ||
    employmentTypeFilter !== "all" ||
    dateFilterMode !== "all" ||
    pendingPoliceClearance ||
    stageFilter !== "all";

  const sortedCandidates = useMemo(() => {
    const list = [...candidates];
    const key = sortKey;
    const order = sortOrder;
    list.sort((a, b) => {
      let aVal: string | number = "";
      let bVal: string | number = "";
      if (key === "updatedAt" || key === "createdAt" || key === "receivedAt") {
        const aDate = a[key] ? new Date(a[key]!).getTime() : 0;
        const bDate = b[key] ? new Date(b[key]!).getTime() : 0;
        return order === "desc" ? bDate - aDate : aDate - bDate;
      }
      aVal = (a[key as keyof VisaCandidate] ?? "") as string;
      bVal = (b[key as keyof VisaCandidate] ?? "") as string;
      const aStr = String(aVal).toLowerCase();
      const bStr = String(bVal).toLowerCase();
      const cmp = aStr.localeCompare(bStr);
      return order === "asc" ? cmp : -cmp;
    });
    return list;
  }, [candidates, sortKey, sortOrder]);

  // Server pagination is always active for the visa team head endpoint and serverFetchFn.
  // Fall back to client-side slicing only when a plain fetchCandidatesFn (no params) is used.
  const useServerPagination = serverPagination !== null;
  const totalItems = useServerPagination ? serverPagination!.total : sortedCandidates.length;
  const totalPages = useServerPagination ? serverPagination!.totalPages : Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const paginatedCandidates = useMemo(
    () => useServerPagination
      ? sortedCandidates
      : sortedCandidates.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage),
    [sortedCandidates, useServerPagination, currentPage, itemsPerPage]
  );

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const handleItemsPerPageChange = (value: number) => {
    setItemsPerPage(value);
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

  const getStatusColor = (status: string) => {
    switch (status?.toUpperCase()) {
      case "PENDING":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "APPROVED":
        return "bg-green-100 text-green-800 border-green-200";
      case "RETURNED":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "REJECTED":
        return "bg-red-100 text-red-800 border-red-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const [exporting, setExporting] = useState(false);

  const handleExportExcel = async () => {
    if (!exportFn) return;
    try {
      setExporting(true);
      const activeFilters: ExportFilters = {
        search: search || undefined,
        divisionCode: divisionFilter !== "all" ? divisionFilter : undefined,
        subdivisionCode: subdivisionFilter !== "all" ? subdivisionFilter : undefined,
        nationality: nationalityFilter !== "all" ? nationalityFilter : undefined,
        employmentType: employmentTypeFilter !== "all" ? employmentTypeFilter : undefined,
        stageFilter: stageFilter !== "all" ? stageFilter : undefined,
        pendingPoliceClearance: pendingPoliceClearance || undefined,
        ...getCreatedDateRange(dateFilterMode, dateFilterValue),
        ...statsCardParams,
      };
      const blob = await exportFn(activeFilters);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${slugify(title)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const handleRowClick = (candidate: VisaCandidate) => {
    const nameParam = candidate.fullName?.trim()
      ? `?name=${encodeURIComponent(slugify(candidate.fullName))}`
      : "";
    // From a stat card, candidates still waiting at this step open the Pending
    // details (with their actions), whichever card they came from.
    const stillPending =
      statsCardOn &&
      (candidate as { pendingAtYourStep?: boolean }).pendingAtYourStep;
    const detailRoute = stillPending
      ? baseRoute.replace(/\/[^/]+$/, "/pending")
      : baseRoute;
    router.push(`${detailRoute}/${candidate.id}${nameParam}`);
  };

  const renderSkeleton = () => (
    <div className="w-full">
      <div className="flex border-b border-gray-200 bg-gray-50/80">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((index) => (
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
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((colIndex) => (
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
        <Plane className="h-8 w-8 text-gray-400" />
      </div>
      <h3 className="text-lg font-semibold text-gray-900 mb-1">
        {emptyMessage}
      </h3>
      <p className="text-sm text-gray-500">
        Refresh the page to load visa applications.
      </p>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 w-full min-w-0 overflow-x-hidden">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {statsCardOn && (
          <StatsCardBanner label={statsCardLabel} onClear={clearStatsCard} />
        )}
        <Link
          href={visaDashboardHref}
          className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900 mb-4"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Visa Dashboard
        </Link>
        {/* Page header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">
              {title} <span className="text-gray-600">({totalItems})</span>
            </h1>
            <p className="text-sm text-gray-500">{description}</p>
          </div>
          <div className="flex items-center gap-2">
            {exportFn && (
              <button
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
            <button
              onClick={() => loadCandidates(currentPage, itemsPerPage)}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-gray-300 bg-white text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 transition-colors duration-200 shrink-0 disabled:opacity-70"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>
        </div>

        {/* Search & filters */}
        <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-4">
              <label htmlFor="search" className="sr-only">
                Search visa applications
              </label>
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  id="search"
                  placeholder="Search by name, email, employee ID, passport..."
                  value={searchInput}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="h-9 w-full pl-9 text-sm border-gray-200 bg-white"
                />
              </div>

              {/* Onboarding stage filter */}
              <Select
                value={stageFilter}
                onValueChange={(value) => setStageFilter(value)}
              >
                <SelectTrigger className="h-9 w-full sm:w-[220px] text-sm border-gray-200 bg-white">
                  <Filter className="h-3.5 w-3.5 text-gray-500 mr-1.5 shrink-0" />
                  <SelectValue placeholder="All Stages" />
                </SelectTrigger>
                <SelectContent className="max-h-[300px]">
                  <SelectItem value="all">All Stages</SelectItem>
                  {EXPAT_TIMELINE_STAGES.map((stage) => (
                    <SelectItem key={stage.key} value={stage.key}>
                      {stage.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={divisionFilter}
                onValueChange={(value) => setDivisionFilter(value)}
              >
                <SelectTrigger className="h-9 w-full sm:w-[180px] text-sm border-gray-200 bg-white">
                  <SelectValue placeholder="Division" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Divisions</SelectItem>
                  {uniqueDivisions.map((div) => (
                    <SelectItem key={div.id} value={div.productCode}>
                      {div.productCode} — {div.companyName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-4">
              <Select
                value={subdivisionFilter}
                onValueChange={(value) => setSubdivisionFilter(value)}
                disabled={uniqueSubdivisions.length === 0}
              >
                <SelectTrigger className="h-9 w-full sm:w-[180px] text-sm border-gray-200 bg-white">
                  <SelectValue placeholder="Subdivision" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Subdivisions</SelectItem>
                  {uniqueSubdivisions.map((sub) => (
                    <SelectItem key={sub.id} value={sub.lobCode}>
                      {sub.lobCode} — {sub.lobName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={nationalityFilter}
                onValueChange={(value) => setNationalityFilter(value)}
              >
                <SelectTrigger className="h-9 w-full sm:w-[180px] text-sm border-gray-200 bg-white">
                  <SelectValue placeholder="Nationality" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Nationalities</SelectItem>
                  {allNationalities.map((nat) => (
                    <SelectItem key={nat.value} value={nat.label}>
                      {nat.flag} {nat.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={employmentTypeFilter}
                onValueChange={(value) => setEmploymentTypeFilter(value)}
              >
                <SelectTrigger className="h-9 w-full sm:w-[180px] text-sm border-gray-200 bg-white">
                  <SelectValue placeholder="Employment Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  {uniqueEmploymentTypes.map((type) => (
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
                  <SelectTrigger className="h-9 w-full sm:w-[150px] text-sm border-gray-200 bg-white">
                    <Calendar className="h-3.5 w-3.5 text-gray-500 mr-1.5 shrink-0" />
                    <SelectValue placeholder="Created" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Time</SelectItem>
                    <SelectItem value="day">Day</SelectItem>
                    <SelectItem value="month">Month</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {dateFilterMode === "day" && (
                <input
                  type="date"
                  value={dateFilterValue}
                  onChange={(e) => setDateFilterValue(e.target.value)}
                  className="h-9 rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              )}
              {dateFilterMode === "month" && (
                <input
                  type="month"
                  value={dateFilterValue}
                  onChange={(e) => setDateFilterValue(e.target.value)}
                  className="h-9 rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              )}
              <button
                type="button"
                onClick={() => setPendingPoliceClearance(!pendingPoliceClearance)}
                className={`h-9 px-3 rounded-lg border text-sm font-medium transition-colors shrink-0 cursor-pointer ${
                  pendingPoliceClearance
                    ? "border-amber-400 bg-amber-50 text-amber-700 hover:bg-amber-100"
                    : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                }`}
              >
                Pending Police Clearance
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                  Clear Filters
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
          ) : candidates.length === 0 && hasActiveFilters ? (
            <div className="flex flex-col items-center justify-center py-20 px-6">
              <p className="text-gray-600 font-medium">
                No visa applications match your search.
              </p>
              <p className="text-sm text-gray-500 mt-1">
                Try adjusting the search or filters.
              </p>
            </div>
          ) : candidates.length === 0 ? (
            renderEmptyState()
          ) : (
            <>
              <div className="w-full overflow-x-auto">
                <Table className="w-full min-w-[1400px] table-auto">
                  <TableHeader className="bg-white">
                    <TableRow className="border-b border-gray-200 hover:bg-transparent">
                      {showEmployeeId && (
                        <TableHead
                          className="w-[8%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap cursor-pointer select-none hover:bg-gray-100/80 transition-colors"
                          onClick={() => handleSort("employeeId")}
                        >
                          <div className="flex items-center gap-1.5">
                            Employee ID
                            <SortIcon columnKey="employeeId" />
                          </div>
                        </TableHead>
                      )}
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
                        className="w-[14%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 transition-colors whitespace-nowrap"
                        onClick={() => handleSort("email")}
                      >
                        <div className="flex items-center gap-1.5">
                          Email
                          <SortIcon columnKey="email" />
                        </div>
                      </TableHead>
                      <TableHead className="w-[10%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                        Visa Type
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
                      <TableHead
                        className="w-[9%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 transition-colors whitespace-nowrap"
                        onClick={() => handleSort("status")}
                      >
                        <div className="flex items-center gap-1.5">
                          Status
                          <SortIcon columnKey="status" />
                        </div>
                      </TableHead>
                      <TableHead
                        className="w-[10%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 transition-colors whitespace-nowrap"
                        onClick={() => handleSort("updatedAt")}
                      >
                        <div className="flex items-center gap-1.5">
                          Updated
                          <SortIcon columnKey="updatedAt" />
                        </div>
                      </TableHead>
                      <TableHead className="w-[10%] py-4 px-6 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap text-right">
                        Action
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedCandidates.map((candidate, index) => (
                      <TableRow
                        key={candidate.id}
                        className={`border-b border-gray-100 last:border-0 cursor-pointer ${
                          index % 2 === 0 ? "bg-gray-50/40" : "bg-white"
                        } hover:bg-blue-50/40 transition-colors duration-150`}
                        onClick={() => handleRowClick(candidate)}
                      >
                        {showEmployeeId && (
                          <TableCell className="py-4 px-6 font-medium text-gray-900 text-sm whitespace-nowrap">
                            <span
                              className="block truncate max-w-[100px]"
                              title={candidate.employeeId}
                            >
                              {candidate.employeeId}
                            </span>
                          </TableCell>
                        )}
                        <TableCell className="py-4 px-6 text-sm">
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
                            <div className="min-w-0">
                              <span
                                className="block truncate font-medium text-gray-900 max-w-[120px]"
                                title={candidate.fullName}
                              >
                                {candidate.fullName}
                              </span>
                              {candidate.passportNo && (
                                <span className="text-xs text-gray-500 flex items-center gap-0.5 truncate max-w-[120px]">
                                  <FileText className="h-3 w-3 shrink-0" />
                                  {candidate.passportNo}
                                </span>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm">
                          <span
                            className="block truncate max-w-[150px] flex items-center gap-1"
                            title={candidate.email}
                          >
                            <Mail className="h-3 w-3 text-gray-400 shrink-0" />
                            {candidate.email}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 whitespace-nowrap">
                          <Badge
                            variant="outline"
                            className="text-xs bg-indigo-50 text-indigo-700 border-indigo-200"
                          >
                            {candidate.visaType ||
                              candidate.entryType?.replace(/_/g, " ") ||
                              "—"}
                          </Badge>
                        </TableCell>

                        <TableCell className="py-4 px-6 text-gray-700 text-sm whitespace-nowrap">
                          <span
                            className="block truncate max-w-[220px]"
                            title={candidate.divisionName || "—"}
                          >
                            {candidate.divisionName || "—"}
                          </span>
                        </TableCell>
                        <TableCell className="py-4 px-6 text-gray-700 text-sm whitespace-nowrap">
                          <span
                            className="block truncate max-w-[220px]"
                            title={candidate.subDivisionName || "—"}
                          >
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
                            {candidate.receivedAt && (
                              <span className="text-xs text-gray-400 whitespace-nowrap">
                                {new Date(candidate.receivedAt).toLocaleDateString("en-US", {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                })}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="py-4 px-6 whitespace-nowrap">
                          <Badge
                            variant="outline"
                            className={`text-xs ${getStatusColor(
                              candidate.status || "",
                            )}`}
                          >
                            {candidate.status || "—"}
                          </Badge>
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
                totalItems={totalItems}
                itemsPerPage={itemsPerPage}
                onPageChange={handlePageChange}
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

export default function VisaCandidateTablePage(props: Props) {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <VisaCandidateTablePageContent {...props} />
    </Suspense>
  );
}