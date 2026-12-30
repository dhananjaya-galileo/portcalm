"use client";

import { useEffect, useMemo, useRef, useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton as LoadingSkeleton } from "@/components/ui/skeleton";
import {
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Users,
  UserX,
  FileText,
  Mail,
  Eye,
  Briefcase,
  Phone,
  RefreshCw,
  Download,
} from "lucide-react";
// import SearchFilterHeader from "../../../components/modules/hrbp/ui/SearchFilterHeader";
// import PaginationComponent from "../../../components/modules/hrbp/ui/PaginationComponent";
// import Skeleton from "../../../components/modules/hrbp/ui/Skeleton";
// import ReusableTable from "../../../components/modules/hrbp/ui/ReusableTable";
// import { useHrbpStore, type EmployeeListItem } from "../../../store/hrbp/hrbpStore";
import { slugify } from "@/utils/slug-id";
import { format } from "date-fns";
import ReusableTable from "@/components/modules/hrbp/ui/ReusableTable";
import { EmployeeListItem, useHrbpStore } from "@/store/hrbp/hrbpStore";
import Skeleton from "@/components/modules/hrbp/ui/Skeleton";
import PaginationComponent from "@/components/modules/hrbp/ui/PaginationComponent";
import { getDivisions, getHrbpEmployeesList, type Division } from "@/api/hrbp";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import type { HrbpStatsCardParams } from "@/api/hrbp";
import {
  STATS_CARD_URL_PARAMS,
  StatsCardBanner,
} from "@/components/common/useStatsCardFilter";
import { useHrbpStatsCard } from "@/components/modules/hrbp/useHrbpStatsCard";
import { runHrMasterEmployeeExport } from "@/components/modules/hrbp/utils/runHrMasterExport";
import {
  buildExportDateRangeParams,
  HrExportDateRangeFilter,
} from "@/components/modules/hrbp/ui/HrExportDateRangeFilter";
import { HrFilterActions } from "@/components/modules/hrbp/ui/HrFilterActions";
import {
  countActiveFlags,
  useHrAppliedFilters,
} from "@/components/modules/hrbp/ui/useHrAppliedFilters";

const EMPLOYEE_LIST_FILTERS = {
  search: "",
  divisionFilter: "all",
  subDivisionFilter: "all",
  employmentStatusFilter: "all",
  cadreFilter: "all" as "all" | "active" | "inactive",
  expatFilter: "all" as "all" | "expat" | "local",
  fromDate: "",
  toDate: "",
};

function buildEmployeeListParams(
  filters: typeof EMPLOYEE_LIST_FILTERS,
  page: number,
  limit: number,
  includeFilterOptions = false,
  statsCardParams?: HrbpStatsCardParams,
) {
  const activeCarder =
    filters.cadreFilter === "all" ? undefined : filters.cadreFilter === "active";
  const isExpat =
    filters.expatFilter === "all" ? undefined : filters.expatFilter === "expat";

  return {
    page,
    limit,
    search: filters.search.trim() || undefined,
    divisionCode:
      filters.divisionFilter === "all" ? undefined : filters.divisionFilter,
    subDivisionCode:
      filters.subDivisionFilter === "all" ? undefined : filters.subDivisionFilter,
    employmentStatus:
      filters.employmentStatusFilter === "all"
        ? undefined
        : filters.employmentStatusFilter,
    activeCarder,
    isExpat,
    includeFilterOptions,
    // A stat card already sets the date, so the list's date range is off.
    ...(statsCardParams ?? buildExportDateRangeParams(filters.fromDate, filters.toDate)),
  };
}

function countEmployeeActiveFilters(filters: typeof EMPLOYEE_LIST_FILTERS) {
  return countActiveFlags([
    filters.divisionFilter !== "all",
    filters.subDivisionFilter !== "all",
    filters.employmentStatusFilter !== "all",
    filters.cadreFilter !== "all",
    filters.expatFilter !== "all",
    filters.search !== "",
    filters.fromDate !== "",
    filters.toDate !== "",
  ]);
}

function EmployeesPageContent() {
  const router = useRouter();

  const {
    employeeList,
    loadingEmployeeList,
    employeeListError,
    fetchEmployeeList,
    clearEmployeeListError,
    employeeListTotal,
    employeeListStats,
    employeeListFilterOptions,
  } = useHrbpStore();

  // Local filter state (draft until Apply Filters is clicked)
  const {
    draft: filters,
    patchDraft,
    applied,
    applyFilters,
    clearFilters,
    applyVersion,
    hasPendingChanges,
  } = useHrAppliedFilters(EMPLOYEE_LIST_FILTERS, STATS_CARD_URL_PARAMS);
  const { statsCardOn, statsCardParams, statsCardLabel, clearStatsCard } =
    useHrbpStatsCard();

  const [divisionNameByCode, setDivisionNameByCode] = useState<Record<string, string>>({});
  const [divisionRows, setDivisionRows] = useState<Division[]>([]);
  const [divisionsLoaded, setDivisionsLoaded] = useState(false);

  // Pagination state lives in the URL (like the filters above) so it survives
  // navigating to a detail page and back via the browser's Back button.
  const { getNumber, setParams } = useUrlFilters();
  const currentPage = getNumber("page", 1);
  const itemsPerPage = getNumber("limit", 10);
  const setCurrentPage = (page: number) => setParams({ page }, { resetPage: false });
  const setItemsPerPage = (limit: number) => setParams({ limit });
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const filterOptionsRequested = useRef(false);

  useEffect(() => {
    void fetchEmployeeList(
      buildEmployeeListParams(
        applied,
        currentPage,
        itemsPerPage,
        !filterOptionsRequested.current,
        statsCardParams,
      ),
    ).finally(() => {
      setIsInitialLoad(false);
      filterOptionsRequested.current = true;
    });
  }, [fetchEmployeeList, currentPage, itemsPerPage, applyVersion, applied, statsCardParams]);

  // Derived from the same assigned-scope divisionRows as subDivisionOptions
  // (not employeeListFilterOptions.divisions), so a division this HRBP is
  // scoped to but that has no employees yet still shows up as filterable —
  // keeping this dropdown consistent with the Subdivision one below.
  const divisions = useMemo(() => {
    const codes = divisionRows
      .map((row) => row.divisionCode)
      .filter((v): v is string => Boolean(v));
    return ["all", ...Array.from(new Set(codes)).sort((a, b) => a.localeCompare(b))];
  }, [divisionRows]);
  const employmentStatuses = useMemo(
    () => ["all", ...(employeeListFilterOptions?.employmentStatuses ?? [])],
    [employeeListFilterOptions],
  );

  const totalItems = employeeListTotal;
  const totalPages =
    totalItems && itemsPerPage ? Math.ceil(totalItems / itemsPerPage) : 1;

  useEffect(() => {
    let cancelled = false;
    const loadDivisions = async () => {
      try {
        const res = await getDivisions();
        const rows = res?.data ?? [];
        const nextMap = rows.reduce((acc: Record<string, string>, row) => {
          const code = row.divisionCode;
          const name = row.divisionName ?? (row.companyName as string | undefined);
          if (code && name) {
            acc[code] = name;
          }
          return acc;
        }, {});
        if (!cancelled) {
          setDivisionNameByCode(nextMap);
          setDivisionRows(rows);
        }
      } catch {
        // Keep code as fallback label
      } finally {
        if (!cancelled) {
          setDivisionsLoaded(true);
        }
      }
    };
    void loadDivisions();
    return () => {
      cancelled = true;
    };
  }, []);

  // Subdivisions are derived from the divisions payload above (already scoped to
  // this HRBP's access), instead of fetching thousands of employee rows just to
  // discover which subdivisions exist for the selected division.
  const { subDivisionOptions, subDivisionNameByCode } = useMemo(() => {
    const scopedRows =
      filters.divisionFilter === "all"
        ? divisionRows
        : divisionRows.filter((row) => row.divisionCode === filters.divisionFilter);

    const nameMap: Record<string, string> = {};
    scopedRows.forEach((row) => {
      (row.subDivisions ?? []).forEach((sub) => {
        if (sub.lobCode && sub.lobName && sub.isActive !== false) {
          nameMap[sub.lobCode] = sub.lobName;
        }
      });
    });

    return {
      subDivisionOptions: ["all", ...Object.keys(nameMap).sort((a, b) => a.localeCompare(b))],
      subDivisionNameByCode: nameMap,
    };
  }, [divisionRows, filters.divisionFilter]);

  useEffect(() => {
    if (
      divisionsLoaded &&
      filters.subDivisionFilter !== "all" &&
      !subDivisionOptions.includes(filters.subDivisionFilter)
    ) {
      patchDraft({ subDivisionFilter: "all" });
    }
  }, [divisionsLoaded, subDivisionOptions, filters.subDivisionFilter, patchDraft]);

  const activeFiltersCount = countEmployeeActiveFilters(applied);

  const handleApplyFilters = () => {
    applyFilters();
  };

  const handleClearFilters = () => {
    clearFilters();
  };

  // Format date
  const formatDate = (dateString: string) => {
    try {
      return format(new Date(dateString), "dd MMM yyyy");
    } catch {
      return "Invalid Date";
    }
  };

  // Get employment status badge color
  const getEmploymentStatusColor = (status: string) => {
    switch (status?.toUpperCase()) {
      case "CONFIRMED":
        return "bg-green-100 text-green-800 border-green-200";
      case "PROBATION":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "CONTRACT":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "TERMINATED":
        return "bg-red-100 text-red-800 border-red-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const formatStatus = (status?: string) =>
    status
      ? status
          .toLowerCase()
          .split("_")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ")
      : "—";

  // Handle view details
  const handleRefresh = () => {
    void fetchEmployeeList(
      buildEmployeeListParams(applied, currentPage, itemsPerPage, false),
    );
  };

  const handleExportExcel = async () => {
    const activeCarder =
      applied.cadreFilter === "all" ? undefined : applied.cadreFilter === "active";
    const isExpat =
      applied.expatFilter === "all" ? undefined : applied.expatFilter === "expat";

    try {
      setIsExporting(true);

      const response = await getHrbpEmployeesList(
        buildEmployeeListParams(applied, 1, 10000, false, statsCardParams),
      );
      const payload = (response as { data?: { items?: Array<{ id?: string; employeeNo?: string | null }> } })
        ?.data;
      const items = payload?.items ?? [];
      const employeeIds = items
        .map((employee) => employee.id)
        .filter((id): id is string => Boolean(id));

      // Nothing behind the card: without ids the export below would be unfiltered.
      if (statsCardOn && employeeIds.length === 0) return;

      await runHrMasterEmployeeExport("hrbp", {
        ...(employeeIds.length
          ? { employeeIds }
          : {
              search: applied.search.trim() || undefined,
              divisionCode:
                applied.divisionFilter === "all" ? undefined : applied.divisionFilter,
              subDivisionCode:
                applied.subDivisionFilter === "all" ? undefined : applied.subDivisionFilter,
              employmentStatus:
                applied.employmentStatusFilter === "all"
                  ? undefined
                  : applied.employmentStatusFilter,
              activeCarder,
              isExpat,
              ...buildExportDateRangeParams(applied.fromDate, applied.toDate),
            }),
      });
    } catch {
      // Export failed silently
    } finally {
      setIsExporting(false);
    }
  };

  const handleViewDetails = (employee: EmployeeListItem) => {
    const base = `/hrbp/employees/${employee.id}?name=${encodeURIComponent(
      slugify(employee.name.toString())
    )}`;
    router.push(base);
  };

  // Define table columns
  const tableColumns = [
    {
      key: "name",
      header: "Employee Name / Email",
      render: (item: EmployeeListItem) => (
        <div className="flex items-center gap-3">
          <div className="relative">
            <Avatar className="h-8 w-8">
              <AvatarImage
                src={(item as any).profilePhotoUrl || (item as any).profileImage || (item as any).avatarUrl}
                alt={item.name}
                className="object-cover"
              />
              <AvatarFallback className={`text-xs ${item.activeCarder === false ? 'bg-gray-100 text-gray-500' : 'bg-blue-100 text-blue-700'}`}>
                {item.name
                  ?.split(" ")
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase())
                  .join("") || "NA"}
              </AvatarFallback>
            </Avatar>
            {item.activeCarder === false && (
              <span className="absolute -bottom-1 -right-1 h-3 w-3 rounded-full bg-red-400 border-2 border-white" title="Inactive Cadre" />
            )}
          </div>
          <div>
            <div className="font-medium text-gray-900 text-sm">
              {item.name}
            </div>
            <div className="text-xs text-gray-400 mt-0.5 flex items-center gap-1">
              <Mail className="h-3 w-3" />
              {item.email}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "contactNumber",
      header: "Contact",
      render: (item: EmployeeListItem) => (
        <div className="flex items-center gap-2">
          <Phone className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{item.contactNumber || "N/A"}</span>
        </div>
      ),
    },
    {
      key: "designation",
      header: "Designation",
      render: (item: EmployeeListItem) => (
        <div className="flex items-center gap-2">
          <Briefcase className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{item.designation}</span>
        </div>
      ),
    },
    // {
    //   key: "department",
    //   header: "Department",
    //   render: (item: EmployeeListItem) => (
    //     <div className="flex items-center gap-2">
    //       <Building className="h-4 w-4 text-gray-400" />
    //       <span className="text-gray-700 text-sm">{item.department}</span>
    //     </div>
    //   ),
    // },
    {
      key: "divisionCode",
      header: "Division",
      render: (item: EmployeeListItem) => (
        <div className="flex items-center gap-2">
          {/* <Hash className="h-4 w-4 text-gray-400" /> */}
          <span className="text-gray-700 text-sm">{item.divisionName}</span>
        </div>
      ),
    },
    {
      key: "subDivisionCode",
      header: "Sub Division",
      render: (item: EmployeeListItem) => (
        <div className="flex items-center gap-2">
          {/* <Hash className="h-4 w-4 text-gray-400" /> */}
          <span className="text-gray-700 text-sm">{item.subDivisionName}</span>
        </div>
      ),
    },
    {
      key: "isExpat",
      header: "Type",
      render: (item: EmployeeListItem) => (
        <Badge
          variant="outline"
          className={`rounded-md text-xs font-medium py-1 px-2.5 ${
            item.isExpat
              ? "bg-amber-50 text-amber-700 border-amber-200"
              : "bg-blue-50 text-blue-700 border-blue-200"
          }`}
        >
          {item.isExpat ? "Expat" : "Local"}
        </Badge>
      ),
    },
    {
      key: "employmentStatus",
      header: "Employment Status",
      render: (item: EmployeeListItem) => (
        <Badge
          variant="outline"
          className={`rounded-md text-xs font-medium py-1 px-2.5 ${getEmploymentStatusColor(item.employmentStatus)}`}
        >
          {formatStatus(item.employmentStatus)}
        </Badge>
      ),
    },
    {
      key: "activeCarder",
      header: "Status",
      render: (item: EmployeeListItem) => (
        item.activeCarder
          ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 inline-block" />
              Active
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-red-50 text-red-700 border border-red-200">
              <span className="h-1.5 w-1.5 rounded-full bg-red-500 inline-block" />
              Inactive
            </span>
          )
      ),
    },
    {
      key: "commencementDate",
      header: "Start Date",
      render: (item: EmployeeListItem) => (
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{formatDate(item.commencementDate)}</span>
        </div>
      ),
    },
    {
      key: "lastWorkingDate",
      header: "Last Working Day",
      render: (item: EmployeeListItem) => (
        <div className="flex items-center gap-2">
          {item.lastWorkingDate ? (
            <>
              <Clock className="h-4 w-4 text-gray-400" />
              <span className="text-gray-700 text-sm">{formatDate(item.lastWorkingDate)}</span>
            </>
          ) : (
            <span className="text-gray-400 text-sm">—</span>
          )}
        </div>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (item: EmployeeListItem) => (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleViewDetails(item)}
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

  const showFullPageSkeleton =
    employeeList.length === 0 && (isInitialLoad || loadingEmployeeList);

  if (showFullPageSkeleton) {
    return <Skeleton />;
  }

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
        {statsCardOn && (
          <StatsCardBanner label={statsCardLabel} onClear={clearStatsCard} />
        )}
        {/* Header */}
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center">
                <Users className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Employees</h1>
                <p className="text-gray-600 text-sm mt-1">
                  View and manage all employees
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportExcel}
                disabled={isExporting || loadingEmployeeList}
                className="shrink-0 border-green-500 text-green-700 hover:bg-green-50 gap-2"
              >
                <Download
                  className={`h-4 w-4 ${isExporting ? "animate-bounce" : ""}`}
                />
                {isExporting ? "Exporting..." : "Export Excel"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRefresh}
                disabled={loadingEmployeeList}
                className="shrink-0 border-gray-300 gap-2"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loadingEmployeeList ? "animate-spin" : ""}`}
                />
                Refresh
              </Button>
            </div>
          </div>

          {/* Search and Filters */}
          <div className="space-y-4">
            {/* Search Bar */}
            <div className="flex items-center gap-3">
              <div className="flex-1 relative">
                <input
                  type="text"
                  placeholder="Search employees by name, email, designation, or department..."
                  value={filters.search}
                  onChange={(e) => patchDraft({ search: e.target.value })}
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition"
                />
                <Users className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              </div>
            </div>

            {/* Filter Row */}
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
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
                  {divisions.map((division) => (
                    <option key={division as string} value={division as string}>
                      {division === "all"
                        ? "All Divisions"
                        : `${division} — ${divisionNameByCode[division as string] ?? division}`}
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
                  onChange={(e) =>
                    patchDraft({ subDivisionFilter: e.target.value })
                  }
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  {subDivisionOptions.map((subDivision) => (
                    <option
                      key={subDivision as string}
                      value={subDivision as string}
                    >
                      {subDivision === "all"
                        ? "All Subdivisions"
                        : `${subDivision} — ${subDivisionNameByCode[subDivision as string] ?? subDivision}`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Employment Status
                </label>
                <select
                  value={filters.employmentStatusFilter}
                  onChange={(e) =>
                    patchDraft({ employmentStatusFilter: e.target.value })
                  }
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  {employmentStatuses.map((status) => (
                    <option key={status as string} value={status as string}>
                      {status === "all" ? "All Statuses" : formatStatus(status as string)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Cadre Status
                </label>
                <select
                  value={filters.cadreFilter}
                  onChange={(e) =>
                    patchDraft({
                      cadreFilter: e.target.value as
                        | "all"
                        | "active"
                        | "inactive",
                    })
                  }
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <option value="all">All</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Employee Type
                </label>
                <select
                  value={filters.expatFilter}
                  onChange={(e) =>
                    patchDraft({
                      expatFilter: e.target.value as "all" | "expat" | "local",
                    })
                  }
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <option value="all">All</option>
                  <option value="expat">Expat</option>
                  <option value="local">Local</option>
                </select>
              </div>
            </div>

            {!statsCardOn && (
              <HrExportDateRangeFilter
                fromDate={filters.fromDate}
                toDate={filters.toDate}
                onFromDateChange={(value) => patchDraft({ fromDate: value })}
                onToDateChange={(value) => patchDraft({ toDate: value })}
              />
            )}

            <HrFilterActions
              resultCount={totalItems}
              resultLabel="employees found"
              activeFiltersCount={activeFiltersCount}
              hasPendingChanges={hasPendingChanges}
              loading={loadingEmployeeList}
              onApply={handleApplyFilters}
              onClear={handleClearFilters}
            />
          </div>
        </div>

        {/* Error State */}
        {employeeListError && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-4">
            <div className="flex items-start gap-3">
              <div className="shrink-0">
                <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center">
                  <AlertTriangle className="h-5 w-5 text-red-600" />
                </div>
              </div>
              <div className="flex-1">
                <h3 className="font-medium text-red-800">Error loading data</h3>
                <p className="text-sm text-red-600 mt-1">{employeeListError}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  clearEmployeeListError();
                  fetchEmployeeList(
                    buildEmployeeListParams(
                      applied,
                      currentPage,
                      itemsPerPage,
                      false,
                    ),
                  );
                }}
                className="text-red-700 border-red-200 hover:bg-red-50"
              >
                Retry
              </Button>
            </div>
          </div>
        )}

        {/* Content */}
        {!employeeListError && (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="border border-blue-100 bg-blue-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-blue-600">
                      Total Employees
                    </p>
                    <p className="text-lg font-bold text-blue-900">
                      {loadingEmployeeList ? (
                        <LoadingSkeleton className="h-6 w-12" />
                      ) : (
                        (employeeListStats?.total ?? totalItems)
                      )}
                    </p>
                  </div>
                  <Users className="h-5 w-5 text-blue-500" />
                </div>
              </div>

              <div className="border border-green-100 bg-green-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-green-600">
                      Confirmed
                    </p>
                    <p className="text-lg font-bold text-green-900">
                      {loadingEmployeeList ? (
                        <LoadingSkeleton className="h-6 w-12" />
                      ) : (
                        employeeList.filter(
                          (e) => e.employmentStatus === "CONFIRMED",
                        ).length
                      )}
                    </p>
                  </div>
                  <CheckCircle2 className="h-5 w-5 text-green-500" />
                </div>
              </div>

              <div className="border border-amber-100 bg-amber-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-amber-600">
                      Probation
                    </p>
                    <p className="text-lg font-bold text-amber-900">
                      {loadingEmployeeList ? (
                        <LoadingSkeleton className="h-6 w-12" />
                      ) : (
                        employeeList.filter(
                          (e) => e.employmentStatus === "PROBATION",
                        ).length
                      )}
                    </p>
                  </div>
                  <Clock className="h-5 w-5 text-amber-500" />
                </div>
              </div>

              <div className="border border-red-100 bg-red-50 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-red-600">
                      Offboarded/Inactive
                    </p>
                    <p className="text-lg font-bold text-red-900">
                      {loadingEmployeeList ? (
                        <LoadingSkeleton className="h-6 w-12" />
                      ) : (
                        employeeList.filter((e) => e.activeCarder === false)
                          .length
                      )}
                    </p>
                  </div>
                  <UserX className="h-5 w-5 text-red-500" />
                </div>
              </div>
            </div>

            {/* Employees Table */}
            <Card className="border border-gray-200 bg-white shadow-sm">
              <CardContent className="p-0">
                <ReusableTable
                  data={employeeList}
                  columns={tableColumns}
                  emptyMessage={
                    employeeList.length === 0
                      ? "No employees found."
                      : applied.search ||
                          applied.divisionFilter !== "all" ||
                          applied.subDivisionFilter !== "all" ||
                          applied.employmentStatusFilter !== "all" ||
                          applied.cadreFilter !== "all" ||
                          applied.expatFilter !== "all" ||
                          applied.fromDate !== "" ||
                          applied.toDate !== ""
                        ? "No employees match your current filters. Try adjusting your search criteria."
                        : "No employees found."
                  }
                  loading={
                    loadingEmployeeList &&
                    (employeeList.length > 0 || !isInitialLoad)
                  }
                  hoverEffect={true}
                  striped={true}
                  onRowClick={(item: any) => {
                    handleViewDetails(item as EmployeeListItem);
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
          totalItems={totalItems}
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

export default function EmployeesPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <EmployeesPageContent />
    </Suspense>
  );
}
