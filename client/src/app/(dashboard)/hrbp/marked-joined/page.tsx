"use client";

import { ReactNode, useEffect, useMemo, useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Users,
  Calendar,
  AlertTriangle,
  Building,
  Mail,
  Phone,
  Search,
  UserCheck,
  Briefcase,
  Clock,
  Download,
  CheckCircle,
  Loader2,
} from "lucide-react";
import toast from "react-hot-toast";
import PaginationComponent from "../../../../components/modules/hrbp/ui/PaginationComponent";
import Skeleton from "../../../../components/modules/hrbp/ui/Skeleton";
import ReusableTable from "../../../../components/modules/hrbp/ui/ReusableTable";
import { slugify } from "@/utils/slug-id";
import { getHrbpJoinedEmployees, confirmHrbpJoined } from "@/api/hrbp";
import { runHrMasterJoinedExport } from "@/components/modules/hrbp/utils/runHrMasterExport";
import {
  buildExportDateRangeParams,
  HrExportDateRangeFilter,
} from "@/components/modules/hrbp/ui/HrExportDateRangeFilter";
import { HrFilterActions } from "@/components/modules/hrbp/ui/HrFilterActions";
import {
  countActiveFlags,
  useHrAppliedFilters,
} from "@/components/modules/hrbp/ui/useHrAppliedFilters";

const JOINED_LIST_FILTERS = {
  search: "",
  divisionFilter: "all",
  subDivisionFilter: "all",
  employeeTypeFilter: "all" as "all" | "LOCAL" | "EXPAT",
  employmentTypeFilter: "all",
  fromDate: "",
  toDate: "",
};

function countJoinedActiveFilters(filters: typeof JOINED_LIST_FILTERS) {
  return countActiveFlags([
    filters.divisionFilter !== "all",
    filters.subDivisionFilter !== "all",
    filters.employeeTypeFilter !== "all",
    filters.employmentTypeFilter !== "all",
    filters.search !== "",
    filters.fromDate !== "",
    filters.toDate !== "",
  ]);
}

interface Designation {
  id: string;
  title: string;
  level: string;
  departmentId: string;
  createdAt: string;
  updatedAt: string;
}

interface JoinedEmployee {
  subDivisionCode: string;
  id: string;
  employeeId: string | null;
  employeeNo: string | null;
  name: string;
  email: string;
  contactNumber: string;
  designation: Designation;
  employmentType: string;
  divisionCode: string;
  divisionName?: string;
  subDivisionName?: string;
  joinedAt: string;
  joiningDate?: string | null;
  divisionHeadConfirmed?: boolean;
  hrbpConfirmed?: boolean;
  onBoardingReviewerConfirmed?: boolean;
}

interface SubdivisionOption {
  code: string;
  divisionCode: string;
}

interface JoinedEmployeesPayload {
  items: JoinedEmployee[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  divisions?: string[];
  subdivisions?: string[];
  subdivisionOptions?: SubdivisionOption[];
  employmentTypes?: string[];
  candidateTypes?: string[];
}

function JoinedCandidatesPageContent() {
  const router = useRouter();
  const [employees, setEmployees] = useState<JoinedEmployee[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isInitialLoad, setIsInitialLoad] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [totalItems, setTotalItems] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [divisions, setDivisions] = useState<string[]>(["all"]);
  const [subdivisionOptions, setSubdivisionOptions] = useState<SubdivisionOption[]>([]);
  const [divisionNameByCode, setDivisionNameByCode] = useState<Record<string, string>>({});
  const [subDivisionNameByCode, setSubDivisionNameByCode] = useState<Record<string, string>>({});

  const [employmentTypes, setEmploymentTypes] = useState<string[]>(["all"]);
  const {
    draft: filters,
    patchDraft,
    applied,
    applyFilters,
    clearFilters,
    applyVersion,
    hasPendingChanges,
  } = useHrAppliedFilters(JOINED_LIST_FILTERS);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [isExporting, setIsExporting] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const activeFiltersCount = countJoinedActiveFilters(applied);

  const handleApplyFilters = () => {
    applyFilters();
    setCurrentPage(1);
  };

  const handleClearFilters = () => {
    clearFilters();
    setCurrentPage(1);
  };

  const formatJoinedDate = (dateString: string): string => {
    if (!dateString) return "N/A";
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
    } catch {
      return "Invalid Date";
    }
  };

  const getTimeAgo = (dateString: string): string => {
    if (!dateString) return "N/A";
    try {
      const date = new Date(dateString);
      const now = new Date();
      const diffTime = Math.abs(now.getTime() - date.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      if (diffDays === 0) return "Today";
      if (diffDays === 1) return "Yesterday";
      if (diffDays < 7) return `${diffDays} days ago`;
      if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
      if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
      return `${Math.floor(diffDays / 365)} years ago`;
    } catch {
      return "N/A";
    }
  };

  const formatEmploymentType = (type: string): string =>
    type.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (l) => l.toUpperCase());

  const getEmploymentTypeColor = (type: string): string => {
    const colors: Record<string, string> = {
      CONTRACT: "bg-purple-100 text-purple-800 border-purple-200",
      PERMANENT: "bg-green-100 text-green-800 border-green-200",
      INTERN: "bg-blue-100 text-blue-800 border-blue-200",
      PROBATION: "bg-amber-100 text-amber-800 border-amber-200",
    };
    return colors[type] || "bg-gray-100 text-gray-800 border-gray-200";
  };

  const getDesignationLevelColor = (level: string): string => {
    const colors: Record<string, string> = {
      JUNIOR: "bg-blue-100 text-blue-800 border-blue-200",
      ENTRY_MID: "bg-indigo-100 text-indigo-800 border-indigo-200",
      MID: "bg-purple-100 text-purple-800 border-purple-200",
      SENIOR: "bg-amber-100 text-amber-800 border-amber-200",
      LEAD: "bg-orange-100 text-orange-800 border-orange-200",
      MANAGER: "bg-red-100 text-red-800 border-red-200",
    };
    return colors[level] || "bg-gray-100 text-gray-800 border-gray-200";
  };

  const formatDesignationLevel = (level: string): string =>
    level.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (l) => l.toUpperCase());

  useEffect(() => {
    const fetchJoinedEmployees = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await getHrbpJoinedEmployees({
          page: currentPage,
          limit: itemsPerPage,
          search: applied.search.trim() || undefined,
          divisionCode: applied.divisionFilter,
          subDivisionCode: applied.subDivisionFilter,
          employmentType: applied.employmentTypeFilter,
          candidateType: applied.employeeTypeFilter,
          ...buildExportDateRangeParams(applied.fromDate, applied.toDate),
        });

        if (response?.success) {
          const payload = response.data as JoinedEmployeesPayload | JoinedEmployee[];
          const items = Array.isArray(payload) ? payload : payload.items || [];
          const total = Array.isArray(payload) ? items.length : payload.total || 0;
          const pages = Array.isArray(payload) ? 1 : payload.totalPages || 1;
          setEmployees(items);
          const divisionMap = items.reduce(
  (acc: Record<string, string>, item) => {
    if (item.divisionCode && item.divisionName) {
      acc[item.divisionCode] = item.divisionName;
    }
    return acc;
  },
  {},
);

setDivisionNameByCode(divisionMap);

const subDivisionMap = items.reduce(
  (acc: Record<string, string>, item) => {
    if (item.subDivisionCode && item.subDivisionName) {
      acc[item.subDivisionCode] = item.subDivisionName;
    }
    return acc;
  },
  {},
);

setSubDivisionNameByCode(subDivisionMap);
          setTotalItems(total);
          setTotalPages(pages);
          if (!Array.isArray(payload)) {
            setDivisions(["all", ...(payload.divisions || [])]);
            setSubdivisionOptions(payload.subdivisionOptions ?? []);
            setEmploymentTypes(["all", ...(payload.employmentTypes || [])]);
          }
        } else {
          setEmployees([]);
          setTotalItems(0);
          setTotalPages(1);
          setError("Failed to fetch joined employees");
        }
      } catch (err: any) {
        setError(err.message || "An error occurred while fetching data");
        setEmployees([]);
        setTotalItems(0);
        setTotalPages(1);
      } finally {
        setLoading(false);
        setIsInitialLoad(false);
      }
    };

    fetchJoinedEmployees();
  }, [currentPage, itemsPerPage, applyVersion, applied, refreshKey]);

  const visibleSubdivisions = useMemo(() => {
    const codes =
      filters.divisionFilter === "all"
        ? subdivisionOptions.map((s) => s.code)
        : subdivisionOptions
            .filter((s) => s.divisionCode === filters.divisionFilter)
            .map((s) => s.code);
    return ["all", ...Array.from(new Set(codes)).sort()];
  }, [subdivisionOptions, filters.divisionFilter]);

  useEffect(() => {
    if (filters.subDivisionFilter === "all") return;
    if (!visibleSubdivisions.includes(filters.subDivisionFilter)) {
      patchDraft({ subDivisionFilter: "all" });
    }
  }, [filters.divisionFilter, visibleSubdivisions, filters.subDivisionFilter, patchDraft]);

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);

      const response = await getHrbpJoinedEmployees({
        page: 1,
        limit: 10000,
        search: applied.search.trim() || undefined,
        divisionCode: applied.divisionFilter,
        subDivisionCode: applied.subDivisionFilter,
        employmentType: applied.employmentTypeFilter,
        candidateType: applied.employeeTypeFilter,
        ...buildExportDateRangeParams(applied.fromDate, applied.toDate),
      });

      const payload = response?.data as
        | { items?: Array<{ id?: string }> }
        | Array<{ id?: string }>;
      const items = Array.isArray(payload) ? payload : payload?.items || [];
      const exportIds = items
        .map((employee) => employee.id)
        .filter((id): id is string => Boolean(id));

      await runHrMasterJoinedExport({
        candidateIds: exportIds.length ? exportIds : undefined,
        search: applied.search.trim() || undefined,
        divisionCode: applied.divisionFilter === "all" ? undefined : applied.divisionFilter,
        subDivisionCode: applied.subDivisionFilter === "all" ? undefined : applied.subDivisionFilter,
        employmentType:
          applied.employmentTypeFilter === "all" ? undefined : applied.employmentTypeFilter,
        candidateType:
          applied.employeeTypeFilter === "all" ? undefined : applied.employeeTypeFilter,
        ...buildExportDateRangeParams(applied.fromDate, applied.toDate),
      });
    } catch {
      // Export failed silently
    } finally {
      setIsExporting(false);
    }
  };

  const handleViewDetails = (employee: JoinedEmployee) => {
    // Onboarding Reviewer only creates the Employee record on confirmation —
    // before that, this person still only exists as a Candidate.
    if (!employee.onBoardingReviewerConfirmed) {
      router.push(`/hrbp/candidates/${employee.id}`);
      return;
    }
    router.push(`/hrbp/employees/${employee.id}?name=${encodeURIComponent(slugify(employee.name))}`);
  };

  const handleConfirmHrbpJoined = async (employee: JoinedEmployee) => {
    setConfirmingId(employee.id);
    try {
      await confirmHrbpJoined(employee.id);
      toast.success("Candidate confirmed. Onboarding Reviewer has been notified.");
      setRefreshKey((k) => k + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to confirm candidate");
    } finally {
      setConfirmingId(null);
    }
  };

  const weeklyCount = useMemo(() => {
    return employees.filter((e) => {
      const joinedDate = new Date(e.joinedAt);
      const now = new Date();
      const weekAgo = new Date(now);
      weekAgo.setDate(now.getDate() - 7);
      return joinedDate >= weekAgo;
    }).length;
  }, [employees]);

  const contractCount = useMemo(
    () => employees.filter((e) => e.employmentType === "CONTRACT").length,
    [employees],
  );
  const pendingIdsCount = useMemo(() => employees.filter((e) => !e.employeeNo).length, [employees]);

  const tableColumns = [
    {
      key: "name",
      header: "Employee Name",
      render: (item: JoinedEmployee) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-green-100 flex items-center justify-center">
            <UserCheck className="h-4 w-4 text-green-600" />
          </div>
          <div>
            <div className="font-medium text-gray-900 text-sm">
              {item.name}
            </div>
            <div className="text-xs text-gray-400 mt-0.5">
              {item.employeeNo || "N/A"}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      render: (item: JoinedEmployee) => (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Mail className="h-3.5 w-3.5 text-gray-400" />
            <span className="text-gray-700 text-xs">{item.email}</span>
          </div>
          <div className="flex items-center gap-2">
            <Phone className="h-3.5 w-3.5 text-gray-400" />
            <span className="text-gray-700 text-xs">{item.contactNumber}</span>
          </div>
        </div>
      ),
    },
    {
      key: "designation",
      header: "Designation",
      render: (item: JoinedEmployee) => (
        <div className="flex flex-col gap-1">
          <span className="text-gray-900 text-sm font-medium">
            {item.designation?.title || "N/A"}
          </span>
          <Badge
            variant="outline"
            className={`rounded-md text-xs font-medium py-0.5 px-2 w-fit ${getDesignationLevelColor(item.designation?.level)}`}
          >
            {formatDesignationLevel(item.designation?.level || "Unknown")}
          </Badge>
        </div>
      ),
    },
    {
      key: "division",
      header: "Division / Subdivision",
      render: (item: JoinedEmployee) => (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Building className="h-3.5 w-3.5 text-gray-400" />
            <span className="text-gray-700 text-xs">Div: {item.divisionCode}</span>
          </div>
          <div className="flex items-center gap-2">
            <Briefcase className="h-3.5 w-3.5 text-gray-400" />
            <span className="text-gray-700 text-xs">Sub: {item.subDivisionCode}</span>
          </div>
        </div>
      ),
    },
    {
      key: "employmentType",
      header: "Employment Type",
      render: (item: JoinedEmployee) => (
        <Badge
          variant="outline"
          className={`rounded-md text-xs font-medium py-1 px-2.5 ${getEmploymentTypeColor(item.employmentType)}`}
        >
          {formatEmploymentType(item.employmentType)}
        </Badge>
      ),
    },
    {
      key: "joinedAt",
      header: "Joined Date",
      render: (item: JoinedEmployee) => (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 text-gray-400" />
            <span className="text-gray-700 text-xs">{formatJoinedDate(item.joinedAt)}</span>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="h-3.5 w-3.5 text-gray-400" />
            <span className="text-xs text-gray-500">{getTimeAgo(item.joinedAt)}</span>
          </div>
        </div>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (item: JoinedEmployee) => {
        if (!item.divisionHeadConfirmed) {
          return (
            <Badge className="gap-1 border-amber-200 bg-amber-100 text-amber-800">
              <Clock className="h-3 w-3" /> Pending Division Head
            </Badge>
          );
        }
        if (item.hrbpConfirmed) {
          return (
            <Badge variant="success" className="gap-1">
              <CheckCircle className="h-3 w-3" /> Confirmed
            </Badge>
          );
        }
        return (
          <Button
            size="sm"
            variant="outline"
            disabled={confirmingId === item.id}
            onClick={(e) => {
              e.stopPropagation();
              handleConfirmHrbpJoined(item);
            }}
            className="rounded-md border-green-200 text-green-700 hover:bg-green-50 hover:text-green-800 hover:border-green-300 text-xs h-8 px-3"
          >
            {confirmingId === item.id ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
            ) : (
              <UserCheck className="h-3.5 w-3.5 mr-1.5" />
            )}
            Confirm
          </Button>
        );
      },
    },
  ];

  if (loading && isInitialLoad) {
    return <Skeleton />;
  }

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
        {/* Header Section */}
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-green-100 flex items-center justify-center">
                <UserCheck className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  Joined Candidates
                </h1>
                <p className="text-gray-600 text-sm mt-1">
                  Track employees who have successfully joined the organization
                </p>
              </div>
            </div>
            <Button
              className="bg-green-600 hover:bg-green-700 text-white"
              onClick={handleExportExcel}
              disabled={isExporting || loading}
            >
              <Download className={`h-4 w-4 mr-2 ${isExporting ? "animate-bounce" : ""}`} />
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
                  placeholder="Search by name, email, designation, division..."
                  value={filters.search}
                  onChange={(e) => patchDraft({ search: e.target.value })}
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none transition"
                />
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              </div>
            </div>

            {/* Filter Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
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
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                >
                  {divisions.map((div) => (
                    <option key={div as string} value={div as string}>
                      {div === "all"
  ? "All Divisions"
  : `${div} — ${divisionNameByCode[div] ?? div}`}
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
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                >
                  {visibleSubdivisions.map((sub) => (
                    <option key={sub} value={sub}>
                     {sub === "all"
  ? "All Subdivisions"
  : `${sub} — ${subDivisionNameByCode[sub] ?? sub}`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Employee Type
                </label>
                <select
                  value={filters.employeeTypeFilter}
                  onChange={(e) =>
                    patchDraft({
                      employeeTypeFilter: e.target.value as "all" | "LOCAL" | "EXPAT",
                    })
                  }
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                >
                  <option value="all">All</option>
                  <option value="LOCAL">Local</option>
                  <option value="EXPAT">Expat</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Employment Type
                </label>
                <select
                  value={filters.employmentTypeFilter}
                  onChange={(e) => patchDraft({ employmentTypeFilter: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
                >
                  {employmentTypes.map((type) => (
                    <option key={type as string} value={type as string}>
                      {type === "all" ? "All Types" : formatEmploymentType(type as string)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <HrExportDateRangeFilter
              fromDate={filters.fromDate}
              toDate={filters.toDate}
              onFromDateChange={(value) => patchDraft({ fromDate: value })}
              onToDateChange={(value) => patchDraft({ toDate: value })}
            />

            <HrFilterActions
              resultCount={totalItems}
              resultLabel="employees found"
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
                  setError(null);
                  setCurrentPage(1);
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
                    <p className="text-xs font-medium text-green-600">Total Joined</p>
                    <p className="text-lg font-bold text-green-900">
                      {totalItems}
                    </p>
                  </div>
                  <Users className="h-5 w-5 text-green-500" />
                </div>
              </div>

              <div className="border border-blue-100 bg-blue-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-blue-600">This Week</p>
                    <p className="text-lg font-bold text-blue-900">
                      {weeklyCount}
                    </p>
                  </div>
                  <Calendar className="h-5 w-5 text-blue-500" />
                </div>
              </div>

              <div className="border border-purple-100 bg-purple-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-purple-600">Contract</p>
                    <p className="text-lg font-bold text-purple-900">
                      {contractCount}
                    </p>
                  </div>
                  <Briefcase className="h-5 w-5 text-purple-500" />
                </div>
              </div>

              <div className="border border-amber-100 bg-amber-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-amber-600">Pending IDs</p>
                    <p className="text-lg font-bold text-amber-900">
                      {pendingIdsCount}
                    </p>
                  </div>
                  <AlertTriangle className="h-5 w-5 text-amber-500" />
                </div>
              </div>
            </div>

            {/* Employees Table */}
            <Card className="border border-gray-200 bg-white shadow-sm">
              <CardContent className="p-0">
                <ReusableTable
                  data={employees}
                  columns={tableColumns}
                  emptyMessage={
                    employees.length === 0
                      ? "No joined employees found."
                      : applied.search ||
                        applied.divisionFilter !== "all" ||
                        applied.subDivisionFilter !== "all" ||
                        applied.employeeTypeFilter !== "all" ||
                        applied.employmentTypeFilter !== "all"
                        ? "No employees match your current filters. Try adjusting your search criteria."
                        : "No joined employees found."
                  }
                  loading={loading && !isInitialLoad}
                  hoverEffect={true}
                  striped={true}
                  onRowClick={(item: any) => {
                    handleViewDetails(item as JoinedEmployee);
                  }}
                />
              </CardContent>
            </Card>
          </>
        )}

        {/* Pagination */}
        <PaginationComponent
          currentPage={currentPage}
          totalPages={totalPages}
          itemsPerPage={itemsPerPage}
          totalItems={totalItems}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={setItemsPerPage}
          itemsPerPageOptions={[5, 8, 10, 15, 20]}
          showItemsPerPage={true}
          showInfo={true}
          className="border-t border-gray-100"
        />
      </div>
    </div>
  );
}

export default function JoinedCandidatesPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <JoinedCandidatesPageContent />
    </Suspense>
  );
}
