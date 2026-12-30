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
  Upload,
  User,
  Calendar,
  X,
  Download,
} from "lucide-react";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import {
  getAllCandidatesByVisaReviewer,
  exportVisaReviewerCandidatesExcel,
} from "@/api/visa-reviewer";
import { LePaymentUploadDialog } from "@/components/modules/visa/visa-team/LePaymentUploadDialog";
import {
  getDivisionSubdivisionFilterOptions,
  DivisionFilterOption,
  SubdivisionFilterOption,
} from "@/api/onboarding-team";
import { getNationality } from "@/utils/countries";
import type {
  VisaReviewerCandidate,
  VisaReviewerStatus,
} from "@/api/visa-reviewer";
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

const PAGE_SIZE_OPTIONS = [5, 10, 20, 25];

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
  | "employeeId"
  | "fullName"
  | "nationality"
  | "entryType"
  | "positionAppliedFor"
  | "status"
  | "updatedAt";

interface VisaReviewerTablePageProps {
  title: string;
  description: string;
  status?: VisaReviewerStatus;
  baseRoute: string;
  emptyMessage?: string;
  showStatusColumn?: boolean;
}

function VisaReviewerTablePageContent({
  title,
  description,
  status,
  baseRoute,
  emptyMessage = "No applications found.",
  showStatusColumn = false,
}: VisaReviewerTablePageProps) {
  const router = useRouter();
  const role = useAuthStore((s) => s.auth?.user?.role);
  const isVisaTeam = role === Role.VISA_TEAM;
  const [loading, setLoading] = useState(true);
  const [candidates, setCandidates] = useState<VisaReviewerCandidate[]>([]);
  const [leUploadCandidate, setLeUploadCandidate] = useState<{
    id: string;
    name?: string;
  } | null>(null);
  const [error, setError] = useState("");

  // Filters live in the URL query string (not component state) so they
  // survive navigating to a candidate's detail page and back.
  const { get, getNumber, setParams, clearParams } = useUrlFilters();
  const search = get("search", "");
  const entryTypeFilter = get("entryType");
  const divisionFilter = get("division");
  const subdivisionFilter = get("subdivision");
  const nationalityFilter = get("nationality");
  const employmentTypeFilter = get("employmentType");
  const { statsCardOn, statsCardParams, statsCardLabel, clearStatsCard } =
    useStatsCardFilter(STATS_CARD_LABELS);
  // From a stat card the card sets the records and date: the page's own status,
  // police clearance and date filters are off (a past date can include
  // candidates who have since moved on).
  const pendingPoliceClearance =
    !statsCardOn && get("pendingPoliceClearance") === "true";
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
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setParams({ search: value });
    }, 400);
  };

  const setEntryTypeFilter = (v: string) => setParams({ entryType: v });
  const setDivisionFilter = (v: string) =>
    setParams({ division: v, subdivision: "all" });
  const setSubdivisionFilter = (v: string) => setParams({ subdivision: v });
  const setNationalityFilter = (v: string) => setParams({ nationality: v });
  const setEmploymentTypeFilter = (v: string) =>
    setParams({ employmentType: v });
  const setPendingPoliceClearance = (v: boolean) =>
    setParams({ pendingPoliceClearance: v ? "true" : "" });
  const setDateFilterMode = (v: string) =>
    setParams({ dateMode: v, dateValue: "" });
  const setDateFilterValue = (v: string) => setParams({ dateValue: v });
  const setStageFilter = (v: string) => setParams({ stage: v });
  const setCurrentPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setItemsPerPage = (v: number) => setParams({ limit: v, page: 1 });

  const [availableEmploymentTypes, setAvailableEmploymentTypes] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const [pagination, setPagination] = useState<{
    totalCount: number;
    totalPages: number;
    currentPage: number;
    limit: number;
  } | null>(null);

  // Filter options
  const [availableDivisions, setAvailableDivisions] = useState<
    DivisionFilterOption[]
  >([]);
  const [availableSubdivisions, setAvailableSubdivisions] = useState<
    SubdivisionFilterOption[]
  >([]);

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
  // Since divisionFilter now stores the code, we need to find the division by code
  // and then filter subdivisions by divisionId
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

  const fetchCandidates = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const { createdFrom, createdTo } = getCreatedDateRange(dateFilterMode, dateFilterValue);

      const res = await getAllCandidatesByVisaReviewer(statsCardOn ? undefined : status, {
        ...statsCardParams,
        page: currentPage,
        limit: itemsPerPage,
        search: search.trim() || undefined,
        entryType: entryTypeFilter !== "all" ? entryTypeFilter : undefined,
        divisionCode: divisionFilter !== "all" ? divisionFilter : undefined,
        subdivisionCode: subdivisionFilter !== "all" ? subdivisionFilter : undefined,
        nationality: nationalityFilter !== "all" ? nationalityFilter : undefined,
        employmentType: employmentTypeFilter !== "all" ? employmentTypeFilter : undefined,
        pendingPoliceClearance: pendingPoliceClearance || undefined,
        createdFrom,
        createdTo,
        stageFilter: stageFilter !== "all" ? stageFilter : undefined,
      });
      if (res?.success && Array.isArray(res.data)) {
        setCandidates(res.data);
        setPagination(res.pagination ?? null);
        const types = Array.from(
          new Set(
            res.data.map((c) => c.employmentType).filter(Boolean) as string[]
          )
        );
        if (types.length > 0) {
          setAvailableEmploymentTypes((prev) =>
            Array.from(new Set([...prev, ...types])).sort()
          );
        }
      } else {
        setCandidates([]);
        setPagination(null);
        if (!res?.success)
          setError(res?.message || "Failed to load applications.");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setCandidates([]);
      setPagination(null);
    } finally {
      setLoading(false);
    }
  }, [
    status,
    currentPage,
    itemsPerPage,
    search,
    entryTypeFilter,
    divisionFilter,
    subdivisionFilter,
    nationalityFilter,
    employmentTypeFilter,
    pendingPoliceClearance,
    dateFilterMode,
    dateFilterValue,
    stageFilter,
    statsCardParams,
    statsCardOn,
  ]);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  const uniqueEntryTypes = useMemo(
    () => ["LE", "ENTRY_VISA"],
    []
  );

  const allNationalities = useMemo(() => getNationality(), []);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setParams({ sortOrder: sortOrder === "asc" ? "desc" : "asc" });
    } else {
      setParams({ sortKey: key, sortOrder: key === "updatedAt" ? "desc" : "asc" });
    }
  };

  const getDisplayName = (row: VisaReviewerCandidate) =>
    row.candidateName || row.fullName || "—";
  const getCandidateType = (row: VisaReviewerCandidate) =>
    row.candidateType || (row.isExpat ? "Expat" : "Local");
  const getPosition = (row: VisaReviewerCandidate) =>
    row.positionAppliedFor || row.designation || "—";

  /** Human-readable labels per workflow stage role */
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

  const sortedCandidates = useMemo(() => {
    const list = [...candidates];
    const key = sortKey;
    const order = sortOrder;
    list.sort((a, b) => {
      if (key === "updatedAt") {
        const aDate = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
        const bDate = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
        return order === "desc" ? bDate - aDate : aDate - bDate;
      }
      const aVal = String(
        key === "fullName"
          ? getDisplayName(a)
          : key === "positionAppliedFor"
          ? getPosition(a)
          : a[key as keyof VisaReviewerCandidate] ?? ""
      ).toLowerCase();
      const bVal = String(
        key === "fullName"
          ? getDisplayName(b)
          : key === "positionAppliedFor"
          ? getPosition(b)
          : b[key as keyof VisaReviewerCandidate] ?? ""
      ).toLowerCase();
      const cmp = aVal.localeCompare(bVal);
      return order === "asc" ? cmp : -cmp;
    });
    return list;
  }, [candidates, sortKey, sortOrder]);

  const totalItems = pagination?.totalCount ?? sortedCandidates.length;
  const totalPages = pagination?.totalPages ?? 1;
  const paginatedCandidates = sortedCandidates;

  const handleItemsPerPageChange = (value: number) => setItemsPerPage(value);

  const clearFilters = () => {
    setSearchInput("");
    // Preserve rows-per-page and sort across a clear; drop every other filter.
    clearParams(["limit", "sortKey", "sortOrder", ...STATS_CARD_URL_PARAMS]);
  };

  const hasActiveFilters =
    search.trim() ||
    entryTypeFilter !== "all" ||
    divisionFilter !== "all" ||
    subdivisionFilter !== "all" ||
    nationalityFilter !== "all" ||
    employmentTypeFilter !== "all" ||
    pendingPoliceClearance ||
    dateFilterMode !== "all" ||
    stageFilter !== "all";

  const handleExportExcel = async () => {
    try {
      setExporting(true);
      const { createdFrom, createdTo } = getCreatedDateRange(dateFilterMode, dateFilterValue);
      const blob = await exportVisaReviewerCandidatesExcel(statsCardOn ? undefined : status, {
        ...statsCardParams,
        search: search.trim() || undefined,
        entryType: entryTypeFilter !== "all" ? entryTypeFilter : undefined,
        divisionCode: divisionFilter !== "all" ? divisionFilter : undefined,
        subdivisionCode: subdivisionFilter !== "all" ? subdivisionFilter : undefined,
        nationality: nationalityFilter !== "all" ? nationalityFilter : undefined,
        employmentType: employmentTypeFilter !== "all" ? employmentTypeFilter : undefined,
        pendingPoliceClearance: pendingPoliceClearance || undefined,
        createdFrom,
        createdTo,
        stageFilter: stageFilter !== "all" ? stageFilter : undefined,
      });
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

  const SortIcon = ({ columnKey }: { columnKey: SortKey }) => {
    if (sortKey !== columnKey) {
      return <ArrowUpDown className="h-3 w-3 sm:h-4 sm:w-4 opacity-60" />;
    }
    return sortOrder === "asc" ? (
      <ArrowUp className="h-3 w-3 sm:h-4 sm:w-4" />
    ) : (
      <ArrowDown className="h-3 w-3 sm:h-4 sm:w-4" />
    );
  };

  const handleRowClick = (candidate: VisaReviewerCandidate) => {
    const nameSlug = slugify(getDisplayName(candidate));
    router.push(
      `${baseRoute}/${candidate.id}${nameSlug ? `?name=${encodeURIComponent(nameSlug)}` : ""}`
    );
  };
  const renderSkeleton = () => (
    <div className="w-full">
      {/* Desktop skeleton */}
      <div className="hidden md:block">
        <div className="flex border-b border-gray-200 bg-gray-50/80">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((index) => (
            <div
              key={index}
              className="flex-1 py-4 px-4 border-r border-gray-100 last:border-r-0"
            >
              <div className="h-4 w-20 bg-gray-200 rounded animate-pulse max-w-full" />
            </div>
          ))}
        </div>
        {[1, 2, 3].map((rowIndex) => (
          <div
            key={rowIndex}
            className="flex items-center border-b border-gray-100 last:border-b-0 py-4 px-4"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((colIndex) => (
              <div key={colIndex} className="flex-1">
                <div className="h-4 w-16 bg-gray-100 rounded animate-pulse max-w-full" />
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Mobile skeleton */}
      <div className="md:hidden space-y-3">
        {[1, 2, 3].map((item) => (
          <div key={item} className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-gray-200 animate-pulse" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-32 bg-gray-200 rounded animate-pulse" />
                <div className="h-3 w-24 bg-gray-100 rounded animate-pulse" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="h-3 w-20 bg-gray-100 rounded animate-pulse" />
              <div className="h-3 w-20 bg-gray-100 rounded animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const renderEmptyState = () => (
    <div className="flex flex-col items-center justify-center py-12 sm:py-20 px-4 sm:px-6 text-center">
      <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-gray-100 flex items-center justify-center mb-4 sm:mb-5">
        <svg
          className="h-6 w-6 sm:h-8 sm:w-8 text-gray-400"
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
      <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-1">
        {emptyMessage}
      </h3>
      <p className="text-xs sm:text-sm text-gray-500">
        Refresh the page to load applications.
      </p>
    </div>
  );

  const renderMobileCard = (row: VisaReviewerCandidate) => (
    <div
      key={row.id}
      className="md:hidden border-b border-gray-100 last:border-0 p-4 hover:bg-blue-50/40 transition-colors duration-150 cursor-pointer"
      onClick={() => handleRowClick(row)}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <Avatar className="h-10 w-10 shrink-0 rounded-full border-2 border-gray-100">
            {row.profilePhotoUrl ? (
              <AvatarImage
                src={row.profilePhotoUrl}
                alt={getDisplayName(row)}
                className="object-cover"
              />
            ) : null}
            <AvatarFallback className="rounded-full bg-gradient-to-br from-blue-100 to-blue-200 text-blue-600">
              <User className="h-4 w-4" />
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <h3 className="font-medium text-gray-900 truncate">
              {getDisplayName(row)}
            </h3>
            <p className="text-xs text-gray-500 truncate">
              {row.nationality || "—"}
            </p>
          </div>
        </div>
        {showStatusColumn && row.status && (
          <Badge
            variant="secondary"
            className={`ml-2 shrink-0 text-xs ${
              statusColor[row.status] ?? "bg-gray-100 text-gray-800"
            }`}
          >
            {row.status}
          </Badge>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 text-sm mb-3">
        <div>
          <p className="text-xs text-gray-500">Entry Type</p>
          <p className="font-medium text-sm truncate">{row.entryType || "—"}</p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Type</p>
          <span
            className={`inline-flex px-2 py-0.5 text-xs rounded-full ${
              row.isExpat
                ? "bg-blue-100 text-blue-800"
                : "bg-green-100 text-green-800"
            }`}
          >
            {getCandidateType(row)}
          </span>
        </div>
        <div className="col-span-2">
          <p className="text-xs text-gray-500">Position</p>
          <p className="font-medium text-sm truncate">{getPosition(row)}</p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Current Stage</p>
          <div className="flex flex-col gap-1">
            <span
              className={`inline-flex items-center px-2 py-0.5 text-xs rounded-full font-medium w-fit ${getRoleBadgeClass(row.currentWorkflowStage)}`}
            >
              {getRoleLabel(row.currentWorkflowStage)}
            </span>
            {row.receivedFrom && (
              <span className="text-xs text-gray-500 truncate">
                from {getRoleLabel(row.receivedFrom)}
              </span>
            )}
            {row.receivedAt && (
              <span className="text-xs text-gray-400">
                {new Date(row.receivedAt).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </span>
            )}
          </div>
        </div>
        <div>
          <p className="text-xs text-gray-500">Email</p>
          <p className="font-medium text-sm truncate">{row.email || "—"}</p>
        </div>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-gray-100">
        <p className="text-xs text-gray-500">
          Updated:{" "}
          {row.updatedAt
            ? new Date(row.updatedAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })
            : "—"}
        </p>
        <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
          {isVisaTeam && row.entryType === "LE" && (
            <button
              type="button"
              onClick={() =>
                setLeUploadCandidate({
                  id: row.id,
                  name: getDisplayName(row),
                })
              }
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-medium transition-colors duration-200"
            >
              <Upload className="h-3 w-3" />
              LE
            </button>
          )}
          <button
            type="button"
            onClick={() => handleRowClick(row)}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-medium transition-colors duration-200"
          >
            <Eye className="h-3 w-3" />
            View
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="w-full min-h-screen bg-gray-50">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8 space-y-4 sm:space-y-6">
        {statsCardOn && (
          <StatsCardBanner label={statsCardLabel} onClear={clearStatsCard} />
        )}
        {/* Page header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-900">
              {title}
              <span className="text-gray-600 ml-2 text-base sm:text-lg font-medium">
                ({candidates.length})
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-gray-500">{description}</p>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={handleExportExcel}
              disabled={loading || exporting}
              className="inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-lg border border-green-300 bg-green-50 text-xs sm:text-sm font-medium text-green-700 shadow-sm hover:bg-green-100 transition-colors duration-200 shrink-0 disabled:opacity-50 w-full sm:w-auto"
            >
              <Download className={`h-3 w-3 sm:h-4 sm:w-4 ${exporting ? "animate-spin" : ""}`} />
              {exporting ? "Exporting..." : "Export Excel"}
            </button>
            <button
              onClick={fetchCandidates}
              className="inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-lg border border-gray-300 bg-white text-xs sm:text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 transition-colors duration-200 w-full sm:w-auto"
            >
              <RefreshCw className="h-3 w-3 sm:h-4 sm:w-4" />
              Refresh
            </button>
          </div>
        </div>

        {/* Search & filters */}
        <section className="rounded-xl border border-gray-200 bg-white p-3 sm:p-4 shadow-sm">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 text-gray-400" />
                <Input
                  id="search"
                  placeholder="Search by name, employee ID, email, nationality, position, or passport/NIC number..."
                  value={searchInput}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="w-full pl-8 pr-2.5 h-9 sm:h-8 text-xs sm:text-sm border-gray-200 bg-white"
                />
              </div>
              <Select
                value={entryTypeFilter}
                onValueChange={(value) => setEntryTypeFilter(value)}
              >
                <SelectTrigger className="w-full sm:w-36 h-9 sm:h-8 text-xs sm:text-sm border-gray-200 bg-white">
                  <Filter className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-gray-500 mr-1.5 shrink-0" />
                  <SelectValue placeholder="Entry type" />
                </SelectTrigger>
                <SelectContent align="end" className="bg-white">
                  <SelectItem value="all">All entry types</SelectItem>
                  {uniqueEntryTypes.map((type) => (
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
                <SelectTrigger className="w-full sm:w-44 h-9 sm:h-8 text-xs sm:text-sm border-gray-200 bg-white">
                  <Filter className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-gray-500 mr-1.5 shrink-0" />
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

            <div className="flex flex-col sm:flex-row gap-3">
              <Select
                value={divisionFilter}
                onValueChange={(value) => setDivisionFilter(value)}
              >
                <SelectTrigger className="w-full sm:w-48 h-9 sm:h-8 text-xs sm:text-sm border-gray-200 bg-white">
                  <Filter className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-gray-500 mr-1.5 shrink-0" />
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
                <SelectTrigger className="w-full sm:w-48 h-9 sm:h-8 text-xs sm:text-sm border-gray-200 bg-white">
                  <Filter className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-gray-500 mr-1.5 shrink-0" />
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
                  <SelectTrigger className="w-full sm:w-44 h-9 sm:h-8 text-xs sm:text-sm border-gray-200 bg-white">
                    <Calendar className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-gray-500 mr-1.5 shrink-0" />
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

            <div className="flex flex-col sm:flex-row gap-3">
              <Select
                value={nationalityFilter}
                onValueChange={(value) => setNationalityFilter(value)}
              >
                <SelectTrigger className="w-full sm:w-48 h-9 sm:h-8 text-xs sm:text-sm border-gray-200 bg-white">
                  <Filter className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-gray-500 mr-1.5 shrink-0" />
                  <SelectValue placeholder="All Nationalities" />
                </SelectTrigger>
                <SelectContent align="end" className="bg-white max-h-60">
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
                <SelectTrigger className="w-full sm:w-44 h-9 sm:h-8 text-xs sm:text-sm border-gray-200 bg-white">
                  <Filter className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-gray-500 mr-1.5 shrink-0" />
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
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {dateFilterMode === "day" && (
                <label className="flex items-center">
                  <span className="sr-only">Select day</span>
                  <input
                    type="date"
                    value={dateFilterValue}
                    onChange={(e) => setDateFilterValue(e.target.value)}
                    className="h-9 sm:h-8 rounded-md border border-gray-200 bg-white px-2.5 text-xs sm:text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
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
                    className="h-9 sm:h-8 rounded-md border border-gray-200 bg-white px-2.5 text-xs sm:text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </label>
              )}
              <button
                type="button"
                onClick={() => setPendingPoliceClearance(!pendingPoliceClearance)}
                className={`h-9 sm:h-8 px-3 rounded-lg border text-xs sm:text-sm font-medium transition-colors shrink-0 cursor-pointer ${
                  pendingPoliceClearance
                    ? "border-amber-400 bg-amber-50 text-amber-700 hover:bg-amber-100"
                    : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                }`}
              >
                Pending Police Clearance
              </button>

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
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
          {error && (
            <div className="m-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm">
              {error}
            </div>
          )}

          {loading ? (
            <div className="p-4 sm:p-6">{renderSkeleton()}</div>
          ) : candidates.length === 0 ? (
            search.trim() ||
            entryTypeFilter !== "all" ||
            divisionFilter !== "all" ||
            subdivisionFilter !== "all" ||
            nationalityFilter !== "all" ||
            employmentTypeFilter !== "all" ||
            pendingPoliceClearance ||
            stageFilter !== "all" ? (
              <div className="flex flex-col items-center justify-center py-12 sm:py-20 px-4">
                <p className="text-sm sm:text-base text-gray-600 font-medium">
                  No applications match your search.
                </p>
                <p className="text-xs sm:text-sm text-gray-500 mt-1">
                  Try adjusting the search or filters.
                </p>
              </div>
            ) : (
              renderEmptyState()
            )
          ) : (
            <>
              {/* Desktop Table View */}
              <div className="hidden md:block">
                <div className="overflow-x-auto">
                  <Table className="min-w-[1000px] lg:min-w-full">
                    <TableHeader className="bg-gray-50">
                      <TableRow className="border-b border-gray-200 hover:bg-transparent">
                        <TableHead
                          className="py-3 px-4 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 transition-colors"
                          onClick={() => handleSort("fullName")}
                        >
                          <div className="flex items-center gap-1">
                            Candidate
                            <SortIcon columnKey="fullName" />
                          </div>
                        </TableHead>
                        <TableHead className="py-3 px-4 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                          Type
                        </TableHead>
                        <TableHead
                          className="py-3 px-4 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 transition-colors"
                          onClick={() => handleSort("nationality")}
                        >
                          <div className="flex items-center gap-1">
                            Nationality
                            <SortIcon columnKey="nationality" />
                          </div>
                        </TableHead>
                        <TableHead
                          className="py-3 px-4 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 transition-colors"
                          onClick={() => handleSort("entryType")}
                        >
                          <div className="flex items-center gap-1">
                            Entry type
                            <SortIcon columnKey="entryType" />
                          </div>
                        </TableHead>
                        <TableHead
                          className="py-3 px-4 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 transition-colors"
                          onClick={() => handleSort("positionAppliedFor")}
                        >
                          <div className="flex items-center gap-1">
                            Position
                            <SortIcon columnKey="positionAppliedFor" />
                          </div>
                        </TableHead>
                         <TableHead className="py-3 px-4 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                          Division
                        </TableHead>
                         <TableHead className="py-3 px-4 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                          Sub Division
                        </TableHead>
                        <TableHead className="py-3 px-4 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                          Current Stage
                        </TableHead>
                        <TableHead className="py-3 px-4 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap">
                          Email
                        </TableHead>
                        {showStatusColumn && (
                          <TableHead
                            className="py-3 px-4 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 transition-colors"
                            onClick={() => handleSort("status")}
                          >
                            <div className="flex items-center gap-1">
                              Status
                              <SortIcon columnKey="status" />
                            </div>
                          </TableHead>
                        )}
                        <TableHead
                          className="py-3 px-4 font-semibold text-gray-700 text-xs uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100/80 transition-colors"
                          onClick={() => handleSort("updatedAt")}
                        >
                          <div className="flex items-center gap-1">
                            Updated
                            <SortIcon columnKey="updatedAt" />
                          </div>
                        </TableHead>
                        <TableHead className="py-3 px-4 font-semibold text-gray-700 text-xs uppercase tracking-wider whitespace-nowrap text-right">
                          Actions
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedCandidates.map((row, index) => (
                        <TableRow
                          key={row.id}
                          className={`border-b border-gray-100 last:border-0 ${
                            index % 2 === 0 ? "bg-white" : "bg-gray-50/30"
                          } hover:bg-blue-50/40 transition-colors duration-150 cursor-pointer`}
                          onClick={() => handleRowClick(row)}
                        >
                          <TableCell className="py-3 px-4 text-gray-700 text-sm">
                            <div className="flex items-center gap-2">
                              <Avatar className="h-8 w-8 shrink-0 rounded-full border border-gray-200">
                                {row.profilePhotoUrl ? (
                                  <AvatarImage
                                    src={row.profilePhotoUrl}
                                    alt={getDisplayName(row)}
                                  />
                                ) : null}
                                <AvatarFallback className="bg-gradient-to-br from-blue-100 to-blue-200 text-blue-600">
                                  <User className="h-4 w-4" />
                                </AvatarFallback>
                              </Avatar>
                              <span className="truncate max-w-[150px]">
                                {getDisplayName(row)}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="py-3 px-4 text-gray-700 text-sm">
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
                          <TableCell className="py-3 px-4 text-gray-700 text-sm whitespace-nowrap">
                            {row.nationality || "—"}
                          </TableCell>
                          <TableCell className="py-3 px-4 text-gray-700 text-sm whitespace-nowrap">
                            {row.entryType || "—"}
                          </TableCell>
                          <TableCell className="py-3 px-4 text-gray-700 text-sm max-w-[200px] truncate">
                            {getPosition(row)}
                          </TableCell>
                          <TableCell className="py-3 px-4 text-gray-700 text-sm max-w-[200px] truncate">
                            {row.divisionName || "—"}
                          </TableCell>
                          <TableCell className="py-3 px-4 text-gray-700 text-sm max-w-[200px] truncate">
                            {row.subDivisionName || "—"}
                          </TableCell>

                          <TableCell className="py-3 px-4 text-gray-700 text-sm">
  <div className="flex flex-col gap-1">
    <span className="font-medium">
      {row.currentWorkflowStage
        ?.replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase()) ?? "—"}
    </span>

    {row.receivedFrom && (
      <span
        className="text-xs text-gray-500"
        title={`From: ${row.receivedFrom}`}
      >
        From: {row.receivedFrom}
      </span>
    )}

    {row.receivedAt && (
      <span
        className="text-xs text-gray-500"
        title={new Date(row.receivedAt).toLocaleString()}
      >
        At:{" "}
        {new Date(row.receivedAt).toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        })}
      </span>
    )}
  </div>
</TableCell>
 <TableCell className="py-3 px-4 text-sm whitespace-nowrap">
                              
                                {row.email || "—"}
                            </TableCell>


                          {showStatusColumn && (
                            <TableCell className="py-3 px-4 text-sm whitespace-nowrap">
                              <Badge
                                variant="secondary"
                                className={`text-xs ${
                                  statusColor[row.status ?? ""] ??
                                  "bg-gray-100 text-gray-800"
                                }`}
                              >
                                {row.status || "—"}
                              </Badge>
                            </TableCell>
                          )}
                          <TableCell className="py-3 px-4 text-gray-600 text-sm whitespace-nowrap">
                            {row.updatedAt
                              ? new Date(row.updatedAt).toLocaleDateString(
                                  "en-US",
                                  {
                                    month: "short",
                                    day: "numeric",
                                    year: "numeric",
                                  },
                                )
                              : "—"}
                          </TableCell>
                          <TableCell className="py-3 px-4 align-middle">
                            <div
                              className="flex justify-end gap-2"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {isVisaTeam && row.entryType === "LE" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLeUploadCandidate({
                                      id: row.id,
                                      name: getDisplayName(row),
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-medium transition-colors duration-200"
                                >
                                  <Upload className="h-3 w-3" />
                                  LE
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRowClick(row)}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-medium transition-colors duration-200"
                              >
                                <Eye className="h-3 w-3" />
                                View
                              </button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Mobile Card View */}
              <div className="md:hidden divide-y divide-gray-100">
                {paginatedCandidates.map((row) => renderMobileCard(row))}
              </div>

              {/* Pagination */}
              <div className="border-t border-gray-200 px-4 py-3 sm:px-6">
                <PaginationComponent
                  currentPage={currentPage}
                  totalPages={totalPages}
                  totalItems={totalItems}
                  itemsPerPage={itemsPerPage}
                  onPageChange={setCurrentPage}
                  onItemsPerPageChange={handleItemsPerPageChange}
                  itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                  showItemsPerPage={true}
                  showInfo={true}
                />
              </div>
            </>
          )}
        </div>
      </div>

      <LePaymentUploadDialog
        open={!!leUploadCandidate}
        onOpenChange={(open) => !open && setLeUploadCandidate(null)}
        candidateId={leUploadCandidate?.id ?? ""}
        candidateName={leUploadCandidate?.name}
        onSuccess={fetchCandidates}
      />
    </div>
  );
}

export default function VisaReviewerTablePage(props: VisaReviewerTablePageProps) {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <VisaReviewerTablePageContent {...props} />
    </Suspense>
  );
}