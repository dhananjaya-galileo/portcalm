"use client";

import { useEffect, useState, useCallback, useMemo, Suspense } from "react";
import { useRouter } from "next/navigation";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import {
  STATS_CARD_URL_PARAMS,
  StatsCardBanner,
  useStatsCardFilter,
} from "@/components/common/useStatsCardFilter";

/** Dashboard stat card that links to this list with its date (HR Ops). */
const STATS_CARD_LABELS: Record<string, string> = {
  employees: "All Employees",
};
import {
  Users,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Mail,
  Phone,
  Eye,
  Pencil,
  Loader2,
  Briefcase,
  ChevronDown,
  Check,
  Calendar,
} from "lucide-react";
import type {
  OrgUnitFilterOption,
  SubdivisionFilterOption,
} from "@/api/employee";
import {
  getEmployeeMasterDataList,
  getEmployeeFilterOptions,
} from "@/api/employee";
import { getNationality } from "@/utils/countries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { SearchableSelect } from "@/components/ui/searchable-select";

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];
const STATUS_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "PROBATION", label: "Probation" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "PIP", label: "PIP" },
];

const ACTIVE_OPTIONS = [
  { value: "all", label: "All" },
  { value: "true", label: "Active" },
  { value: "false", label: "Inactive" },
];

const EMPLOYEE_TYPE_OPTIONS = [
  { value: "all", label: "All" },
  { value: "local", label: "Local" },
  { value: "expat", label: "Expat" },
];

const MOVEMENT_HISTORY_OPTIONS = [
  { value: "all", label: "All employees" },
  { value: "rejoin", label: "Rejoiners" },
  { value: "internal_transfer", label: "Internal transfers" },
  { value: "any", label: "Rejoin or transfer" },
];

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

/** Reference UI: `8005 — KW IT HARDWARE SDN BHD` */
function formatOrgUnitDisplay(code: string, name?: string | null) {
  if (!code && !name) return "—";
  if (name && name !== code) return `${code} — ${name}`;
  return code || name || "—";
}

function OrgUnitCell({
  code,
  name,
}: {
  code?: string | null;
  name?: string | null;
}) {
  if (!code && !name) {
    return <span className="text-sm text-slate-500">—</span>;
  }
  return (
    <span
      className="text-sm text-slate-800 line-clamp-2"
      title={formatOrgUnitDisplay(code ?? "", name)}
    >
      {formatOrgUnitDisplay(code ?? "", name)}
    </span>
  );
}

/** Normalize legacy string[] or new { code, name }[] filter options from API. */
function normalizeDivisions(
  divisions: OrgUnitFilterOption[] | string[] | undefined,
): OrgUnitFilterOption[] {
  if (!divisions?.length) return [];
  if (typeof divisions[0] === "string") {
    return (divisions as string[]).map((code) => ({ code, name: code }));
  }
  return divisions as OrgUnitFilterOption[];
}

function normalizeSubdivisions(
  subdivisions: SubdivisionFilterOption[] | string[] | undefined,
): SubdivisionFilterOption[] {
  if (!subdivisions?.length) return [];
  if (typeof subdivisions[0] === "string") {
    return (subdivisions as string[]).map((code) => ({
      code,
      name: code,
      divisionCode: "",
    }));
  }
  return subdivisions as SubdivisionFilterOption[];
}

type ExecutiveEmployeesPageProps = {
  viewPathPrefix?: string;
  editPathPrefix?: string;
  hideDivisionSubdivisionFilters?: boolean;
  isExpat?: boolean;
  /** Page heading (reference: "Employee List") */
  pageTitle?: string;
  /** Subtitle under the heading; defaults by scope when omitted */
  pageSubtitle?: string;
  /** Show rejoin / internal transfer list filter */
  showMovementHistoryFilter?: boolean;
};

function ExecutiveEmployeesPageInner({
  viewPathPrefix = "/executive/employees",
  editPathPrefix,
  hideDivisionSubdivisionFilters = false,
  isExpat,
  pageTitle = "Employee List",
  pageSubtitle,
  showMovementHistoryFilter = false,
}: ExecutiveEmployeesPageProps) {
  const router = useRouter();
  const [employees, setEmployees] = useState<any[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters live in the URL query string (not component state) so they
  // survive navigating to a detail page and back — see useUrlFilters.
  const { get, getNumber, setParams, clearParams } = useUrlFilters();
  const page = getNumber("page", 1);
  const limit = getNumber("limit", 10);
  const search = get("search", "");
  const statusFilter = get("status");
  const divisionFilter = get("division");
  const subdivisionFilter = get("subdivision");
  const nationalityFilter = get("nationality");
  const activeFilter = get("active");
  const employeeTypeFilter =
    isExpat === true ? "expat" : (get("type") as "all" | "local" | "expat");
  const movementHistoryFilter = get("movement") as
    | "all"
    | "rejoin"
    | "internal_transfer"
    | "any";
  const { statsCardOn, statsCardParams, statsCardLabel, clearStatsCard } =
    useStatsCardFilter(STATS_CARD_LABELS);
  // The card already sets the date, so the list's own Created filter is off
  // (and hidden) until the card is cleared.
  const dateFilterMode = (
    statsCardOn ? "all" : get("dateMode")
  ) as DateFilterMode;
  const dateFilterValue = get("dateValue", "");

  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  const [nationalityOpen, setNationalityOpen] = useState(false);
  const [nationalitySearch, setNationalitySearch] = useState("");
  const [filterOptions, setFilterOptions] = useState<{
    divisions: OrgUnitFilterOption[];
    subdivisions: SubdivisionFilterOption[];
    nationalities: string[];
  }>({ divisions: [], subdivisions: [], nationalities: [] });
  const [filterOptionsLoaded, setFilterOptionsLoaded] = useState(false);

  const setStatusFilter = (v: string) => setParams({ status: v });
  const setDivisionFilter = (v: string) =>
    setParams({ division: v, subdivision: "all" });
  const setSubdivisionFilter = (v: string) => setParams({ subdivision: v });
  const setNationalityFilter = (v: string) => setParams({ nationality: v });
  const setActiveFilter = (v: string) => setParams({ active: v });
  const setEmployeeTypeFilter = (v: string) => setParams({ type: v });
  const setMovementHistoryFilter = (v: string) => setParams({ movement: v });
  const setDateFilterMode = (v: string) =>
    setParams({ dateMode: v, dateValue: "" });
  const setDateFilterValue = (v: string) => setParams({ dateValue: v });
  const setPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setLimit = (v: number) => setParams({ limit: v, page: 1 });

  useEffect(() => {
    getEmployeeFilterOptions()
      .then((res) => {
        if (!res?.data) return;
        setFilterOptions({
          divisions: normalizeDivisions(res.data.divisions),
          subdivisions: normalizeSubdivisions(res.data.subdivisions),
          nationalities: res.data.nationalities ?? [],
        });
        setFilterOptionsLoaded(true);
      })
      .catch(() => {});
  }, []);

  const visibleSubdivisions = useMemo(() => {
    if (divisionFilter === "all") return filterOptions.subdivisions;
    return filterOptions.subdivisions.filter(
      (s) => s.divisionCode === divisionFilter || !s.divisionCode,
    );
  }, [filterOptions.subdivisions, divisionFilter]);

  // Wait for the options to load — otherwise the subdivision restored from the
  // URL (e.g. when navigating back from a detail page) is wiped as "invalid".
  useEffect(() => {
    if (!filterOptionsLoaded || subdivisionFilter === "all") return;
    const stillValid = visibleSubdivisions.some((s) => s.code === subdivisionFilter);
    if (!stillValid) setParams({ subdivision: "all" });
  }, [
    filterOptionsLoaded,
    divisionFilter,
    visibleSubdivisions,
    subdivisionFilter,
    setParams,
  ]);

  const allNationalities = useMemo(() => getNationality(), []);

  const filteredNationalities = useMemo(() => {
    const q = nationalitySearch.toLowerCase().trim();
    if (!q) return allNationalities;
    return allNationalities.filter((n) =>
      n.label.toLowerCase().includes(q)
    );
  }, [nationalitySearch, allNationalities]);

  const effectiveIsExpat =
    isExpat === true
      ? true
      : employeeTypeFilter === "expat"
        ? true
        : employeeTypeFilter === "local"
          ? false
          : undefined;

  const { createdFrom, createdTo } = getCreatedDateRange(
    dateFilterMode,
    dateFilterValue,
  );

  const fetchEmployees = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getEmployeeMasterDataList({
        ...statsCardParams,
        page,
        limit,
        employmentStatus:
          statusFilter === "all" ? undefined : (statusFilter as any),
        divisionCode: divisionFilter === "all" ? undefined : divisionFilter,
        subdivisionCode:
          subdivisionFilter === "all" ? undefined : subdivisionFilter,
        nationality:
          nationalityFilter === "all" ? undefined : nationalityFilter,
        activeCarder:
          activeFilter === "all" ? undefined : activeFilter === "true",
        isExpat: effectiveIsExpat,
        search: search.trim() || undefined,
        createdFrom,
        createdTo,
        movementHistory:
          showMovementHistoryFilter && movementHistoryFilter !== "all"
            ? movementHistoryFilter
            : undefined,
      });
      const data = res?.data;
      if (data) {
        setEmployees(Array.isArray(data.employees) ? data.employees : []);
        setTotalCount(data.totalCount ?? 0);
      } else {
        setEmployees([]);
        setTotalCount(0);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load employees");
      setEmployees([]);
    } finally {
      setLoading(false);
    }
  }, [
    page,
    limit,
    statusFilter,
    divisionFilter,
    subdivisionFilter,
    nationalityFilter,
    activeFilter,
    employeeTypeFilter,
    isExpat,
    search,
    createdFrom,
    createdTo,
    showMovementHistoryFilter,
    movementHistoryFilter, statsCardParams]);

  useEffect(() => {
    fetchEmployees();
  }, [
    page,
    limit,
    statusFilter,
    divisionFilter,
    subdivisionFilter,
    nationalityFilter,
    activeFilter,
    employeeTypeFilter,
    isExpat,
    search,
    createdFrom,
    createdTo,
    showMovementHistoryFilter,
    movementHistoryFilter,
    fetchEmployees,
  ]);

  const handleSearch = () => {
    setParams({ search: searchInput });
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / limit));

  const resolvedSubtitle =
    pageSubtitle ??
    (hideDivisionSubdivisionFilters
      ? "View employees in your division scope and manage their documents"
      : "View all employees and manage their documents");

  const hasActiveFilters =
    search.trim() !== "" ||
    statusFilter !== "all" ||
    divisionFilter !== "all" ||
    subdivisionFilter !== "all" ||
    nationalityFilter !== "all" ||
    activeFilter !== "all" ||
    (isExpat !== true && employeeTypeFilter !== "all") ||
    dateFilterMode !== "all" ||
    (showMovementHistoryFilter && movementHistoryFilter !== "all");

  const clearAllFilters = () => {
    setSearchInput("");
    // Preserve rows-per-page across a clear; drop every other filter param.
    clearParams(["limit", ...STATS_CARD_URL_PARAMS]);
  };

  const selectTriggerClass =
    "h-10 min-w-[200px] max-w-[280px] border-slate-200 [&>span]:truncate";

  return (
    <div className="min-h-screen bg-slate-50/80">
      <div className="mx-auto max-w-[1600px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {statsCardOn && (
          <StatsCardBanner label={statsCardLabel} onClear={clearStatsCard} />
        )}
        {/* Title row — reference layout */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {pageTitle}
            </h1>
            <p className="mt-1 text-sm text-slate-500">{resolvedSubtitle}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={fetchEmployees}
            disabled={loading}
            className="shrink-0 gap-2 text-slate-600 hover:text-slate-900"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>

        {/* Search + filters card */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4">
            {/* Search row */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative min-w-0 flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  type="text"
                  placeholder="Search by name, email, employee no..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  className="h-11 pl-10 border-slate-200 bg-white focus-visible:ring-blue-500/30"
                />
              </div>
              <Button
                type="button"
                onClick={handleSearch}
                className="h-11 shrink-0 bg-blue-600 px-8 font-medium text-white hover:bg-blue-700 sm:w-auto"
              >
                Search
              </Button>
            </div>

            {/* Filter row — order matches reference */}
            <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
              {/* {hideDivisionSubdivisionFilters && ( */}
                <>
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="text-xs font-medium text-slate-500">
                      Division
                    </span>
                    <SearchableSelect
                      options={[
                        { value: "all", label: "All divisions" },
                        ...filterOptions.divisions.map((d) => ({
                          value: d.code,
                          label: formatOrgUnitDisplay(d.code, d.name),
                        })),
                      ]}
                      value={divisionFilter}
                      onValueChange={(v) => setDivisionFilter(v)}
                      placeholder="All divisions"
                      className={selectTriggerClass}
                    />
                  </div>
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="text-xs font-medium text-slate-500">
                      Subdivision
                    </span>
                    <SearchableSelect
                      options={[
                        { value: "all", label: "All subdivisions" },
                        ...visibleSubdivisions.map((s) => ({
                          value: s.code,
                          label: formatOrgUnitDisplay(s.code, s.name),
                        })),
                      ]}
                      value={subdivisionFilter}
                      onValueChange={(v) => setSubdivisionFilter(v)}
                      placeholder="All subdivisions"
                      className={selectTriggerClass}
                    />
                  </div>
                </>
              {/* )} */}
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">
                  Active / Inactive
                </span>
                <Select
                  value={activeFilter}
                  onValueChange={(v) => setActiveFilter(v)}
                >
                  <SelectTrigger className={selectTriggerClass}>
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent className="max-h-60 overflow-y-auto">
                    {ACTIVE_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.value === "all" ? "All" : o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {isExpat !== true && (
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-xs font-medium text-slate-500">
                    Local / Expat
                  </span>
                  <Select
                    value={employeeTypeFilter}
                    onValueChange={(v) =>
                      setEmployeeTypeFilter(v as "all" | "local" | "expat")
                    }
                  >
                    <SelectTrigger className={selectTriggerClass}>
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent className="max-h-60 overflow-y-auto">
                      {EMPLOYEE_TYPE_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.value === "all" ? "All" : o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">
                  Employment status
                </span>
                <Select
                  value={statusFilter}
                  onValueChange={(v) => setStatusFilter(v)}
                >
                  <SelectTrigger className={selectTriggerClass}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-60 overflow-y-auto">
                    {STATUS_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {!statsCardOn && (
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
              )}
              {showMovementHistoryFilter && (
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-xs font-medium text-slate-500">
                    Employment history
                  </span>
                  <Select
                    value={movementHistoryFilter}
                    onValueChange={(v) =>
                      setMovementHistoryFilter(
                        v as "all" | "rejoin" | "internal_transfer" | "any",
                      )
                    }
                  >
                    <SelectTrigger className={selectTriggerClass}>
                      <SelectValue placeholder="All employees" />
                    </SelectTrigger>
                    <SelectContent className="max-h-60 overflow-y-auto">
                      {MOVEMENT_HISTORY_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <Button
                type="button"
                variant="ghost"
                className="h-10 px-3 text-sm font-medium text-slate-600 underline-offset-4 hover:bg-slate-50 hover:text-slate-900 hover:underline"
                onClick={clearAllFilters}
                disabled={!hasActiveFilters}
              >
                Clear Filters
              </Button>
            </div>

            {/* Secondary row — nationality + page size */}
            <div className="flex flex-wrap items-end gap-3 border-t border-dashed border-slate-100 pt-3">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">
                  Nationality
                </span>
                <Popover
                  open={nationalityOpen}
                  onOpenChange={(open) => {
                    setNationalityOpen(open);
                    if (!open) setNationalitySearch("");
                  }}
                >
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={`${selectTriggerClass} flex w-full min-w-[200px] max-w-[280px] items-center justify-between rounded-md border bg-white px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:ring-offset-0`}
                    >
                      <span className="truncate">
                        {nationalityFilter === "all"
                          ? "All nationalities"
                          : (() => {
                              const found = allNationalities.find(
                                (n) => n.label === nationalityFilter,
                              );
                              return found
                                ? `${found.flag} ${found.label}`
                                : nationalityFilter;
                            })()}
                      </span>
                      <ChevronDown className="ml-2 h-4 w-4 shrink-0 text-slate-400" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    className="w-56 p-0"
                    align="start"
                    sideOffset={4}
                  >
                    <div className="flex flex-col">
                      <div className="border-b border-slate-100 p-2">
                        <div className="relative">
                          <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                          <input
                            autoFocus
                            type="text"
                            placeholder="Search nationality..."
                            value={nationalitySearch}
                            onChange={(e) =>
                              setNationalitySearch(e.target.value)
                            }
                            className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-7 pr-3 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500/40"
                          />
                        </div>
                      </div>
                      <div className="max-h-56 overflow-y-auto py-1">
                        {nationalitySearch === "" && (
                          <button
                            type="button"
                            onClick={() => {
                              setNationalityFilter("all");
                              setNationalityOpen(false);
                              setNationalitySearch("");
                            }}
                            className={`flex w-full items-center justify-between px-3 py-2 text-sm hover:bg-slate-50 ${nationalityFilter === "all" ? "font-medium text-slate-900" : "text-slate-700"}`}
                          >
                            All nationalities
                            {nationalityFilter === "all" && (
                              <Check className="h-4 w-4 text-slate-600" />
                            )}
                          </button>
                        )}
                        {filteredNationalities.length === 0 ? (
                          <p className="px-3 py-4 text-center text-sm text-slate-400">
                            No results
                          </p>
                        ) : (
                          filteredNationalities.map((n) => (
                            <button
                              key={n.code}
                              type="button"
                              onClick={() => {
                                setNationalityFilter(n.label);
                                setNationalityOpen(false);
                                setNationalitySearch("");
                              }}
                              className={`flex w-full items-center justify-between px-3 py-2 text-sm hover:bg-slate-50 ${nationalityFilter === n.label ? "font-medium text-slate-900" : "text-slate-700"}`}
                            >
                              <span>
                                {n.flag} {n.label}
                              </span>
                              {nationalityFilter === n.label && (
                                <Check className="h-4 w-4 text-slate-600" />
                              )}
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">
                  Rows per page
                </span>
                <Select
                  value={String(limit)}
                  onValueChange={(v) => setLimit(Number(v))}
                >
                  <SelectTrigger className="h-10 w-[120px] border-slate-200">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAGE_SIZE_OPTIONS.map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n} / page
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </div>

        {/* Results table */}
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          {!loading && !error && totalCount > 0 && (
            <div className="border-b border-slate-100 px-4 py-3 sm:px-6">
              <p className="text-sm text-slate-400">
                {totalCount} employee{totalCount === 1 ? "" : "s"} found
              </p>
            </div>
          )}
          {error && (
            <div className="mx-4 mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center py-24">
              <Loader2 className="h-12 w-12 animate-spin text-slate-500" />
              <p className="mt-4 text-sm text-slate-500">
                Loading employees...
              </p>
            </div>
          ) : (
            <div className="max-h-[min(520px,calc(100vh-320px))] overflow-auto">
              <table className="w-full">
                <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-sm">
                  <tr className="border-b border-slate-200">
                    <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Employee
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Contact
                    </th>
                    {/* {!hideDivisionSubdivisionFilters && (
                      <> */}
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                          Division
                        </th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                          Subdivision
                        </th>
                      {/* </>
                    )} */}
                    <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Designation
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Employee Type
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Status
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Active
                    </th>
                    <th className="px-6 py-4 text-right text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {employees.map((emp) => (
                    <tr
                      key={emp.id}
                      className="transition-colors hover:bg-slate-50/60"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-4">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-100 to-slate-200/80">
                            <Users className="h-5 w-5 text-slate-600" />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">
                              {emp.fullName ?? emp.nameWithInitials ?? "—"}
                            </p>
                            <p className="text-xs text-slate-500">
                              {emp.employeeNo ?? emp.employeeId ?? "—"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="flex items-center gap-2 text-sm text-slate-700">
                          <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          {emp.email ?? "—"}
                        </p>
                        <p className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                          <Phone className="h-3 w-3 shrink-0 text-slate-400" />
                          {emp.contactNumber ?? "—"}
                        </p>
                      </td>
                      {/* {!hideDivisionSubdivisionFilters && (
                        <> */}
                          <td className="max-w-[220px] px-6 py-4">
                             <p className="mt-1 flex items-center gap-2 text-sm text-slate-700">
                            {emp.divisionName}
                            </p>
                          </td>
                          <td className="max-w-[200px] px-6 py-4">
                             <p className="mt-1 flex items-center gap-2 text-sm text-slate-700">
                              {emp.subdivisionName}
                            </p>
                          </td>
                        {/* </>
                      )} */}
                      <td className="px-6 py-4">
                        <p className="flex items-center gap-2 text-sm text-slate-700">
                          <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                          {emp.designation?.title || "—"}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${
                            emp.isExpat
                              ? "bg-gradient-to-r from-purple-500 to-purple-600 text-white"
                              : "bg-gradient-to-r from-emerald-500 to-emerald-600 text-white"
                          }`}
                        >
                          {emp.isExpat ? "Expat" : "Local"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {emp.activeCarder ? (
                          <span
                            className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${
                              emp.employmentStatus === "CONFIRMED"
                                ? "bg-emerald-100 text-emerald-800"
                                : emp.employmentStatus === "PROBATION"
                                  ? "bg-amber-100 text-amber-800"
                                  : emp.employmentStatus === "PIP"
                                    ? "bg-rose-100 text-rose-800"
                                    : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {emp.employmentStatus ?? "—"}
                          </span>
                        ) : (
                          <span className="block text-center text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                            emp.activeCarder
                              ? "bg-green-100 text-green-800"
                              : "bg-red-100 text-red-800"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${emp.activeCarder ? "bg-green-500" : "bg-red-500"}`}
                          />
                          {emp.activeCarder ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-2 cursor-pointer border-slate-300 hover:bg-slate-50"
                            onClick={() =>
                              router.push(`${viewPathPrefix}/${emp.id}`)
                            }
                          >
                            <Eye className="h-4 w-4" />
                            View
                          </Button>
                          {editPathPrefix && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="gap-2 cursor-pointer border-slate-300 hover:bg-slate-50"
                              onClick={() =>
                                router.push(`${editPathPrefix}/${emp.id}/edit`)
                              }
                            >
                              <Pencil className="h-4 w-4" />
                              Edit
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!loading && !error && employees.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <p className="text-lg text-slate-400">
                {totalCount} employee{totalCount === 1 ? "" : "s"} found
              </p>
              <p className="mt-2 text-sm text-slate-500">
                Try adjusting your search or filters
              </p>
            </div>
          )}

          {/* Pagination - API-driven */}
          {!loading && !error && totalCount > 0 && (
            <div className="flex flex-col gap-4 border-t border-slate-100 bg-slate-50/30 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <span className="text-sm text-slate-600">
                Showing {(page - 1) * limit + 1}–
                {Math.min(page * limit, totalCount)} of {totalCount}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9"
                  onClick={() => setPage(Math.max(1, page - 1))}
                  disabled={page === 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="min-w-[100px] text-center text-sm text-slate-600">
                  Page {page} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9"
                  onClick={() => setPage(Math.min(totalPages, page + 1))}
                  disabled={page === totalPages}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ExecutiveEmployeesPage(
  props: ExecutiveEmployeesPageProps,
) {
  return (
    <Suspense fallback={null}>
      <ExecutiveEmployeesPageInner {...props} />
    </Suspense>
  );
}
