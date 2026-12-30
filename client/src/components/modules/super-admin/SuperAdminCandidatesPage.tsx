"use client";

import React, { useState, useEffect, useCallback, useMemo, Suspense } from "react";
import { useRouter } from "next/navigation";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import ReusableTable from "@/components/modules/executive/ui/data-table";
import {
  getSuperAdminCandidates,
  getSuperAdminCandidateFilterOptions,
  getSuperAdminDivisionsForFilter,
  deleteSuperAdminCandidate,
  type SuperAdminCandidate,
  type SuperAdminDivision,
} from "@/api/super-admin";
import {
  getEmployeeFilterOptions,
  type SubdivisionFilterOption,
} from "@/api/employee";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Users,
  Calendar,
  Building,
  Mail,
  Search,
  Eye,
  Pencil,
  RefreshCw,
  Filter,
  Trash2,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";

const StatusBadge = ({ status }: { status: string }) => {
  const config: Record<
    string,
    { bg: string; text: string; border: string; label: string }
  > = {
    IN_PROGRESS: {
      bg: "bg-blue-50",
      text: "text-blue-700",
      border: "border-blue-200",
      label: "In Progress",
    },
    PENDING: {
      bg: "bg-amber-50",
      text: "text-amber-700",
      border: "border-amber-200",
      label: "Pending",
    },
    APPROVED: {
      bg: "bg-emerald-50",
      text: "text-emerald-700",
      border: "border-emerald-200",
      label: "Approved",
    },
    REJECTED: {
      bg: "bg-rose-50",
      text: "text-rose-700",
      border: "border-rose-200",
      label: "Rejected",
    },
    CANCELLED: {
      bg: "bg-gray-50",
      text: "text-gray-700",
      border: "border-gray-200",
      label: "Cancelled",
    },
  };

  const { bg, text, border, label } = config[status] || {
    bg: "bg-gray-50",
    text: "text-gray-700",
    border: "border-gray-200",
    label: status?.replace("_", " ") || "—",
  };

  return (
    <Badge
      variant="outline"
      className={`${bg} ${text} ${border} font-normal px-3 py-1`}
    >
      {label}
    </Badge>
  );
};

const EmploymentTypeBadge = ({ type }: { type: string }) => {
  const config: Record<string, { bg: string; text: string }> = {
    PERMANENT: { bg: "bg-green-50", text: "text-green-700" },
    CONTRACT: { bg: "bg-blue-50", text: "text-blue-700" },
    TEMPORARY: { bg: "bg-amber-50", text: "text-amber-700" },
    INTERN: { bg: "bg-purple-50", text: "text-purple-700" },
  };

  const { bg, text } = config[type] || {
    bg: "bg-gray-50",
    text: "text-gray-700",
  };

  return (
    <Badge variant="outline" className={`${bg} ${text} text-xs font-normal`}>
      {type ? type.charAt(0) + type.slice(1).toLowerCase() : "—"}
    </Badge>
  );
};

const AvatarWithPhoto = ({
  name,
  profilePhotoUrl,
}: {
  name: string;
  profilePhotoUrl?: string | null;
}) => {
  const initials = name
    ?.split(" ")
    .map((word) => word[0])
    .join("")
    .toUpperCase()
    .slice(0, 2) || "—";

  return (
    <Avatar className="h-9 w-9 border border-gray-200">
      {profilePhotoUrl ? (
        <AvatarImage src={profilePhotoUrl} alt={name} className="object-cover" />
      ) : null}
      <AvatarFallback className="bg-blue-50 text-blue-600">
        {initials}
      </AvatarFallback>
    </Avatar>
  );
};

const SORT_FIELDS: Record<string, string> = {
  candidate: "fullName",
  position: "positionAppliedFor",
  division: "divisionCode",
  type: "isExpat",
  dates: "createdAt",
  status: "createdAt", // status sort not supported on API, fallback to createdAt
};

const STATUS_OPTIONS = [
  "PENDING",
  "IN_PROGRESS",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
] as const;

function formatOrgUnitDisplay(code: string, name?: string | null) {
  if (!code && !name) return "—";
  if (name && name !== code) return `${code} — ${name}`;
  return code || name || "—";
}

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

type SuperAdminCandidatesPageProps = {
  basePath?: string;
  /** Super Admin only: shows the Delete action. */
  allowDelete?: boolean;
};

function SuperAdminCandidatesPageContent({
  basePath = "/super-admin/candidates",
  allowDelete = true,
}: SuperAdminCandidatesPageProps) {
  const router = useRouter();
  const [candidates, setCandidates] = useState<SuperAdminCandidate[]>([]);
  const [divisions, setDivisions] = useState<SuperAdminDivision[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [divisionsLoading, setDivisionsLoading] = useState(true);

  // Filters live in the URL query string (not component state) so they
  // survive navigating to a candidate's detail page and back.
  const { get, getNumber, setParams, clearParams } = useUrlFilters();
  const search = get("search", "");
  const divisionFilter = get("division");
  const subdivisionFilter = get("subdivision");
  const nationalityFilter = get("nationality");
  const employeeTypeFilter = get("type");
  const statusFilter = get("status");
  const dateFilterMode = get("dateMode") as DateFilterMode;
  const dateFilterValue = get("dateValue", "");
  const sortKey = get("sortKey", "candidate");
  const sortOrder = get("sortOrder", "asc") as "asc" | "desc";
  const currentPage = getNumber("page", 1);
  const itemsPerPage = getNumber("limit", 10);

  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  const setDivisionFilter = (v: string) =>
    setParams({ division: v, subdivision: "all" });
  const setSubdivisionFilter = (v: string) => setParams({ subdivision: v });
  const setNationalityFilter = (v: string) => setParams({ nationality: v });
  const setEmployeeTypeFilter = (v: string) => setParams({ type: v });
  const setStatusFilter = (v: string) => setParams({ status: v });
  const setDateFilterMode = (v: string) =>
    setParams({ dateMode: v, dateValue: "" });
  const setDateFilterValue = (v: string) => setParams({ dateValue: v });
  const setCurrentPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setItemsPerPage = (v: number) => setParams({ limit: v, page: 1 });

  const [fetchError, setFetchError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [filterOptions, setFilterOptions] = useState<{
    subdivisions: string[];
    nationalities: string[];
  }>({ subdivisions: [], nationalities: [] });
  const [filterOptionsLoaded, setFilterOptionsLoaded] = useState(false);
  const [subdivisionMeta, setSubdivisionMeta] = useState<
    SubdivisionFilterOption[]
  >([]);

  const divisionCode = divisionFilter === "all" ? undefined : divisionFilter;
  const subdivisionCode =
    subdivisionFilter === "all" ? undefined : subdivisionFilter;
  const nationality =
    nationalityFilter === "all" ? undefined : nationalityFilter;
  const employeeType =
    employeeTypeFilter === "all"
      ? undefined
      : (employeeTypeFilter as "LOCAL" | "EXPAT");
  const status = statusFilter === "all" ? undefined : statusFilter;
  const { createdFrom, createdTo } = getCreatedDateRange(
    dateFilterMode,
    dateFilterValue,
  );

  const fetchCandidates = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const res = await getSuperAdminCandidates({
        divisionCode,
        subdivisionCode,
        nationality,
        employeeType,
        status,
        search: search.trim() || undefined,
        page: currentPage,
        limit: itemsPerPage,
        sortBy: SORT_FIELDS[sortKey] || "createdAt",
        sortOrder,
        createdFrom,
        createdTo,
      });
      setCandidates(res.data);
      setTotalItems(res.pagination.total);
      setTotalPages(res.pagination.totalPages);
    } catch (error) {
      console.error("Error fetching candidates:", error);
      setFetchError(
        error instanceof Error
          ? error.message
          : "Failed to load candidates. Please try again."
      );
      setCandidates([]);
      setTotalItems(0);
      setTotalPages(1);
    } finally {
      setIsLoading(false);
    }
  }, [
    divisionCode,
    subdivisionCode,
    nationality,
    employeeType,
    status,
    search,
    currentPage,
    itemsPerPage,
    sortKey,
    sortOrder,
    createdFrom,
    createdTo,
  ]);

  const fetchDivisions = async () => {
    setDivisionsLoading(true);
    try {
      const data = await getSuperAdminDivisionsForFilter();
      setDivisions(data);
    } catch {
      setDivisions([]);
    } finally {
      setDivisionsLoading(false);
    }
  };

  const fetchEmployeeFilterMeta = useCallback(async () => {
    try {
      const res = await getEmployeeFilterOptions();
      if (res?.success && res?.data?.subdivisions) {
        setSubdivisionMeta(res.data.subdivisions);
      }
    } catch {
      setSubdivisionMeta([]);
    }
  }, []);

  const fetchCandidateFilterOptions = useCallback(async () => {
    try {
      const data = await getSuperAdminCandidateFilterOptions(divisionCode);
      setFilterOptions({
        subdivisions: data.subdivisions,
        nationalities: data.nationalities,
      });
      setFilterOptionsLoaded(true);
    } catch {
      setFilterOptions({ subdivisions: [], nationalities: [] });
    }
  }, [divisionCode]);

  // Debounce search input before committing it to the URL (and fetching)
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput !== search) setParams({ search: searchInput });
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  useEffect(() => {
    fetchDivisions();
  }, []);

  useEffect(() => {
    void fetchEmployeeFilterMeta();
  }, [fetchEmployeeFilterMeta]);

  useEffect(() => {
    void fetchCandidateFilterOptions();
  }, [fetchCandidateFilterOptions]);

  // Wait for the options to load — otherwise values restored from the URL
  // (e.g. when navigating back from a detail page) are wiped as "invalid".
  useEffect(() => {
    if (!filterOptionsLoaded) return;
    if (
      subdivisionFilter !== "all" &&
      !filterOptions.subdivisions.includes(subdivisionFilter)
    ) {
      setParams({ subdivision: "all" });
    }
  }, [filterOptionsLoaded, filterOptions.subdivisions, subdivisionFilter, setParams]);

  useEffect(() => {
    if (!filterOptionsLoaded) return;
    if (
      nationalityFilter !== "all" &&
      !filterOptions.nationalities.includes(nationalityFilter)
    ) {
      setParams({ nationality: "all" });
    }
  }, [filterOptionsLoaded, filterOptions.nationalities, nationalityFilter, setParams]);

  const handleClearFilters = () => {
    setSearchInput("");
    // Preserve rows-per-page and sort across a clear; drop every other filter.
    clearParams(["limit", "sortKey", "sortOrder"]);
  };

  const getActiveFiltersCount = () => {
    let count = 0;
    if (search) count++;
    if (statusFilter !== "all") count++;
    if (divisionFilter !== "all") count++;
    if (subdivisionFilter !== "all") count++;
    if (nationalityFilter !== "all") count++;
    if (employeeTypeFilter !== "all") count++;
    if (dateFilterMode !== "all") count++;
    return count;
  };

  const selectTriggerClass =
    "h-10 min-w-[200px] max-w-[280px] border-slate-200 [&>span]:truncate";

  const subdivisionNameByCode = useMemo(() => {
    return new Map(subdivisionMeta.map((s) => [s.code, s.name]));
  }, [subdivisionMeta]);


  const getStartDate = (candidate: SuperAdminCandidate) =>
    new Date(candidate.createdAt).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setParams({ sortKey: key, sortOrder: sortOrder === "asc" ? "desc" : "asc" });
    } else {
      setParams({ sortKey: key, sortOrder: "asc" });
    }
  };


  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteSuperAdminCandidate(id);
      fetchCandidates();
    } catch (error) {
      setFetchError(
        error instanceof Error ? error.message : "Failed to delete candidate."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const detailsHref = (item: SuperAdminCandidate) =>
    `${basePath}/${item.id}`;

  const columns = [
    {
      key: "candidate",
      header: "Candidate",
      sortable: true,
      render: (item: SuperAdminCandidate) => (
        <div className="flex items-center space-x-3">
          <AvatarWithPhoto
            name={item.fullName}
            profilePhotoUrl={item.profilePhotoUrl}
          />
          <div className="space-y-1">
            <div className="font-medium text-gray-900">{item.fullName}</div>
            <div className="flex items-center text-sm text-gray-500">
              <Mail className="h-3 w-3 mr-1" />
              <span className="truncate">{item.email}</span>
            </div>
            <div className="text-xs text-gray-400">ID: {item.employeeId}</div>
          </div>
        </div>
      ),
    },
    {
      key: "position",
      header: "Position",
      sortable: true,
      render: (item: SuperAdminCandidate) => (
        <div className="space-y-2">
          <div className="font-medium text-gray-900">{item.designation}</div>
          <EmploymentTypeBadge type={item.employmentType} />
        </div>
      ),
    },
    {
      key: "division",
      header: "Division",
      sortable: true,
      render: (item: SuperAdminCandidate) => {
        const div = divisions.find((d) => d.productCode === item.divisionCode);
        return (
          <div className="space-y-2">
            <div className="flex items-center text-sm text-gray-700">
              <Building className="h-3 w-3 mr-1" />
              <span>{div?.companyName ?? item.divisionCode}</span>
            </div>
            <div className="text-xs text-gray-500">
              Code: {item.divisionCode}
            </div>
          </div>
        );
      },
    },

     {
      key: "subdivision",
      header: "Sub Division",
      sortable: true,
      render: (item: SuperAdminCandidate) => {
        // const div = subDivisions.find((d) => d.productCode === item.subDivisionCode);
        return (
          <div className="space-y-2">
            <div className="flex items-center text-sm text-gray-700">
              <Building className="h-3 w-3 mr-1" />
              <span>{item?.subDivisionName?? item.subdivisionCode}</span>
            </div>
            <div className="text-xs text-gray-500">
              Code: {item?.subdivisionCode}
            </div>
          </div>
        );
      },
    },

    
    {
      key: "type",
      header: "Employee Type",
      sortable: true,
      render: (item: SuperAdminCandidate) => (
        <Badge
          variant={item.isExpat ? "default" : "secondary"}
          className="text-xs"
        >
          {item.isExpat ? "Expat" : "Local"}
        </Badge>
      ),
    },
    {
      key: "dates",
      header: "Start Date",
      sortable: true,
      render: (item: SuperAdminCandidate) => (
        <div className="flex items-center text-sm text-gray-600">
          <Calendar className="h-3 w-3 mr-1" />
          <span>{getStartDate(item)}</span>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      render: (item: SuperAdminCandidate) => (
        <StatusBadge status={item.status ?? "—"} />
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (item: SuperAdminCandidate) => (
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push(detailsHref(item))}
            className="gap-2 cursor-pointer"
          >
            <Eye className="h-4 w-4" />
            View
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push(`${basePath}/${item.id}/edit`)}
            className="gap-2 cursor-pointer"
          >
            <Pencil className="h-4 w-4" />
            Edit
          </Button>
          {allowDelete && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="gap-2 cursor-pointer border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                disabled={deletingId === item.id}
              >
                <Trash2 className="h-4 w-4" />
                {deletingId === item.id ? "Deleting..." : "Delete"}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="bg-white">
              <AlertDialogHeader>
                <AlertDialogTitle>Delete Candidate</AlertDialogTitle>
                <AlertDialogDescription>
                  Are you sure you want to delete{" "}
                  <span className="font-semibold">{item.fullName}</span>? This
                  will deactivate their account and cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                  onClick={() => handleDelete(item.id)}
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50 w-full min-w-0 max-w-full">
      <div className="mx-auto max-w-7xl w-full min-w-0 p-4 md:p-6 space-y-6">
        {fetchError && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 flex items-center justify-between gap-3">
            <span>{fetchError}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setFetchError(null);
                fetchCandidates();
              }}
              className="shrink-0"
            >
              Try again
            </Button>
          </div>
        )}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">
              All Candidates
            </h1>
            <p className="text-gray-600 mt-1">
              View and filter all candidates across divisions and employee
              types.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="px-4 py-2 bg-white rounded-lg border border-gray-300">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-gray-500" />
                <span className="text-sm font-medium text-gray-700">
                  {totalItems} candidate
                  {totalItems !== 1 ? "s" : ""}
                </span>
              </div>
            </div>
            <Button
              variant="outline"
              onClick={fetchCandidates}
              disabled={isLoading}
              className="gap-2"
            >
              <RefreshCw
                className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
              />
              {isLoading ? "Refreshing..." : "Refresh"}
            </Button>
          </div>
        </div>

        <Card className="bg-white border border-gray-200">
          <CardContent className="p-6">
            <div className="flex flex-col gap-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search by name, email, position, or employee ID..."
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-xs font-medium text-slate-500">Division</span>
                  <SearchableSelect
                    options={[
                      { value: "all", label: "All divisions" },
                      ...divisions.map((div) => ({
                        value: div.productCode,
                        label: formatOrgUnitDisplay(div.productCode, div.companyName),
                      })),
                    ]}
                    value={divisionFilter}
                    onValueChange={(v) => setDivisionFilter(v)}
                    placeholder="All divisions"
                    className={selectTriggerClass}
                  />
                </div>

                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-xs font-medium text-slate-500">Subdivision</span>
                  <SearchableSelect
                    options={[
                      { value: "all", label: "All subdivisions" },
                      ...filterOptions.subdivisions.map((subdivision) => ({
                        value: subdivision,
                        label: formatOrgUnitDisplay(
                          subdivision,
                          subdivisionNameByCode.get(subdivision),
                        ),
                      })),
                    ]}
                    value={subdivisionFilter}
                    onValueChange={(v) => setSubdivisionFilter(v)}
                    placeholder="All subdivisions"
                    className={selectTriggerClass}
                  />
                </div>

                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-xs font-medium text-slate-500">Nationality</span>
                  <SearchableSelect
                    options={[
                      { value: "all", label: "All nationalities" },
                      ...filterOptions.nationalities.map((n) => ({
                        value: n,
                        label: n,
                      })),
                    ]}
                    value={nationalityFilter}
                    onValueChange={(v) => setNationalityFilter(v)}
                    placeholder="All nationalities"
                    className={selectTriggerClass}
                  />
                </div>

                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-xs font-medium text-slate-500">Local / Expat</span>
                  <Select
                    value={employeeTypeFilter}
                    onValueChange={(v) => setEmployeeTypeFilter(v)}
                  >
                    <SelectTrigger className={selectTriggerClass}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-60 overflow-y-auto">
                      <SelectItem value="all">All</SelectItem>
                      <SelectItem value="LOCAL">Local</SelectItem>
                      <SelectItem value="EXPAT">Expat</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-xs font-medium text-slate-500">Status</span>
                  <Select
                    value={statusFilter}
                    onValueChange={(v) => setStatusFilter(v)}
                  >
                    <SelectTrigger className={selectTriggerClass}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-60 overflow-y-auto">
                      <SelectItem value="all">All statuses</SelectItem>
                      {STATUS_OPTIONS.map((status) => (
                        <SelectItem key={status} value={status}>
                          {String(status).replace(/_/g, " ")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-xs font-medium text-slate-500">
                    Created
                  </span>
                  <div className="flex items-center gap-2">
                    <Select
                      value={dateFilterMode}
                      onValueChange={(v: DateFilterMode) => setDateFilterMode(v)}
                    >
                      <SelectTrigger className="h-10 w-36 border-slate-200">
                        <Calendar className="h-3.5 w-3.5 mr-1.5 shrink-0 text-slate-500" />
                        <SelectValue placeholder="Created" />
                      </SelectTrigger>
                      <SelectContent className="max-h-60 overflow-y-auto">
                        <SelectItem value="all">All Time</SelectItem>
                        <SelectItem value="day">Day</SelectItem>
                        <SelectItem value="month">Month</SelectItem>
                      </SelectContent>
                    </Select>
                    {dateFilterMode === "day" && (
                      <input
                        type="date"
                        value={dateFilterValue}
                        onChange={(e) => setDateFilterValue(e.target.value)}
                        className="h-10 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    )}
                    {dateFilterMode === "month" && (
                      <input
                        type="month"
                        value={dateFilterValue}
                        onChange={(e) => setDateFilterValue(e.target.value)}
                        className="h-10 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    )}
                  </div>
                </div>

                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-xs font-medium text-slate-500">Rows per page</span>
                  <Select
                    value={String(itemsPerPage)}
                    onValueChange={(v) => setItemsPerPage(Number(v))}
                  >
                    <SelectTrigger className="h-10 w-30 border-slate-200">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[5, 10, 20, 50].map((n) => (
                        <SelectItem key={n} value={String(n)}>
                          {n} / page
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {getActiveFiltersCount() > 0 && (
                  <Button
                    variant="ghost"
                    onClick={handleClearFilters}
                    className="text-gray-600 hover:text-gray-900"
                  >
                    Clear filters
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white border border-gray-200 w-full min-w-0 overflow-hidden">
          <CardContent className="p-0 w-full min-w-0 overflow-hidden">
            <ReusableTable
              data={candidates}
              columns={columns}
              loading={isLoading}
              emptyMessage="No candidates found."
              hoverEffect
              striped
              sortKey={sortKey}
              sortOrder={sortOrder}
              onSort={handleSort}
            />
            {!isLoading && totalItems > 0 && (
              <PaginationComponent
                currentPage={currentPage}
                totalPages={Math.max(1, totalPages)}
                totalItems={totalItems}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={(v) => setItemsPerPage(v)}
                itemsPerPageOptions={[5, 10, 20, 50]}
                showItemsPerPage
                showInfo
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function SuperAdminCandidatesPage(props: SuperAdminCandidatesPageProps) {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <SuperAdminCandidatesPageContent {...props} />
    </Suspense>
  );
}
