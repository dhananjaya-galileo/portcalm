"use client";

import { useCallback, useEffect, useRef, useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import {
  STATS_CARD_URL_PARAMS,
  StatsCardBanner,
  useStatsCardFilter,
} from "./useStatsCardFilter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  User,
  Mail,
  Globe,
  FileText,
  Eye,
  ChevronRight,
  RotateCcw,
} from "lucide-react";
import ReopenCandidateDialog from "@/components/common/onboarding-role/ReopenCandidateDialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import SearchFilterHeader from "../ui/SearchFilterHeader";
import PaginationComponent from "../ui/PaginationComponent";
import Skeleton from "../ui/Skeleton";
import ReusableTable from "../ui/ReusableTable";
import {
  getDivisionErCandidatesPaginated,
  getCandidatesMetadata,
  type CandidatesPaginatedResult,
} from "@/api/division-er";
import { slugify } from "@/utils/slug-id";
import { exportCandidateListToExcel } from "@/utils/divisionHeadExport";
import toast from "react-hot-toast";

type Candidate = CandidatesPaginatedResult["data"][number];

const STATUS_OPTIONS = [
  "all",
  "PENDING",
  "IN_PROGRESS",
  "APPROVED",
  "RETURNED",
  "REJECTED",
  "CANCELLED",
];

const safeStr = (val: unknown): string => {
  if (val == null || val === "") return "—";
  if (typeof val === "object") {
    const o = val as Record<string, unknown>;
    if (o?.title != null) return String(o.title);
    if (o?.name != null) return String(o.name);
    return "—";
  }
  return String(val);
};

const formatDateShort = (d: string | null | undefined) =>
  d
    ? new Date(d).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "—";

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

function TotalPageContent() {
  const router = useRouter();

  // Filters live in the URL query string (not component state) so they
  // survive navigating to a candidate's detail page and back.
  const { get, getNumber, setParams, clearParams } = useUrlFilters();
  const search = get("search", "");
  const divisionFilter = get("division");
  const employmentTypeFilter = get("employmentType");
  const expatFilter = get("expat");
  const statusFilter = get("status");
  const {
    statsCardOn,
    statsCardParams,
    statsCardLabel,
    clearStatsCard,
    subDivisionCode,
    clearSubDivision,
  } = useStatsCardFilter();
  // The card already sets the date, so the list's own date filter is off (and
  // hidden) until the card is cleared.
  const dateFilterMode = (
    statsCardOn ? "all" : get("dateMode")
  ) as DateFilterMode;
  const dateFilterValue = get("dateValue", "");
  const currentPage = getNumber("page", 1);
  const itemsPerPage = getNumber("limit", 10);

  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  const setDivisionFilter = (v: string) => setParams({ division: v });
  const setEmploymentTypeFilter = (v: string) =>
    setParams({ employmentType: v });
  const setExpatFilter = (v: string) => setParams({ expat: v });
  const setStatusFilter = (v: string) => setParams({ status: v });
  const setDateFilterMode = (v: string) =>
    setParams({ dateMode: v, dateValue: "" });
  const setDateFilterValue = (v: string) => setParams({ dateValue: v });
  const setCurrentPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setItemsPerPage = (v: number) => setParams({ limit: v, page: 1 });

  // Server data state
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [filteredTotal, setFilteredTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reopenCandidateItem, setReopenCandidateItem] = useState<Candidate | null>(null);

  // Metadata (fetched once on mount)
  const [unfilteredTotal, setUnfilteredTotal] = useState(0);
  const [expatTotal, setExpatTotal] = useState(0);
  const [availableDivisions, setAvailableDivisions] = useState<string[]>([]);
  const [availableEmploymentTypes, setAvailableEmploymentTypes] = useState<string[]>([]);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fetch metadata once on mount
  useEffect(() => {
    getCandidatesMetadata()
      .then((res) => {
        if (res.success) {
          if (!statsCardParams) {
            setUnfilteredTotal(res.data.total);
            setExpatTotal(res.data.expatCount);
          }
          setAvailableDivisions(res.data.availableDivisions);
          setAvailableEmploymentTypes(res.data.availableEmploymentTypes);
        }
      })
      .catch(console.error);

    // From a stat card the summary shows that card's numbers.
    if (statsCardParams) {
      Promise.all([
        getDivisionErCandidatesPaginated({ ...statsCardParams, page: 1, limit: 1 }),
        getDivisionErCandidatesPaginated({ ...statsCardParams, type: "expat", page: 1, limit: 1 }),
      ])
        .then(([totalRes, expatRes]) => {
          setUnfilteredTotal(totalRes.total ?? 0);
          setExpatTotal(expatRes.total ?? 0);
        })
        .catch(console.error);
    }
  }, [statsCardParams]);

  // Fetch paginated candidates from backend
  const fetchCandidates = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const { createdFrom, createdTo } = getCreatedDateRange(dateFilterMode, dateFilterValue);
      const res = await getDivisionErCandidatesPaginated({
        ...statsCardParams,
        page: currentPage,
        limit: itemsPerPage,
        search: search.trim() || undefined,
        type: expatFilter !== "all" ? (expatFilter as "local" | "expat") : undefined,
        workflow: statusFilter !== "all" ? statusFilter : undefined,
        divisionCode: divisionFilter !== "all" ? divisionFilter : undefined,
        subDivisionCode,
        employmentType: employmentTypeFilter !== "all" ? employmentTypeFilter : undefined,
        createdFrom,
        createdTo,
      });
      setCandidates(res.data ?? []);
      setFilteredTotal(res.total ?? 0);
      setTotalPages(res.totalPages ?? 1);
    } catch (err: any) {
      setError(err?.message || "Failed to fetch candidates");
      setCandidates([]);
    } finally {
      setLoading(false);
    }
  }, [
    currentPage,
    itemsPerPage,
    search,
    expatFilter,
    statusFilter,
    divisionFilter,
    employmentTypeFilter,
    dateFilterMode,
    dateFilterValue,
    statsCardParams,
    subDivisionCode,
  ]);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  const [exporting, setExporting] = useState(false);

  const handleExportExcel = async () => {
    if (exporting) return;
    try {
      setExporting(true);
      const { createdFrom, createdTo } = getCreatedDateRange(
        dateFilterMode,
        dateFilterValue,
      );

      const filterParams = {
        ...statsCardParams,
        search: search.trim() || undefined,
        type: expatFilter !== "all" ? (expatFilter as "local" | "expat") : undefined,
        workflow: statusFilter !== "all" ? statusFilter : undefined,
        divisionCode: divisionFilter !== "all" ? divisionFilter : undefined,
        subDivisionCode,
        employmentType:
          employmentTypeFilter !== "all" ? employmentTypeFilter : undefined,
        createdFrom,
        createdTo,
      };

      const pageSize = 100;
      const totalToFetch = filteredTotal > 0 ? filteredTotal : 100;
      const pagesCount = Math.max(1, Math.ceil(totalToFetch / pageSize));

      let allCandidates: Candidate[] = [];
      if (pagesCount === 1) {
        const res = await getDivisionErCandidatesPaginated({
          ...filterParams,
          page: 1,
          limit: pageSize,
        });
        allCandidates = res.data ?? [];
      } else {
        const pagePromises = [];
        for (let p = 1; p <= pagesCount; p++) {
          pagePromises.push(
            getDivisionErCandidatesPaginated({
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

      await exportCandidateListToExcel(
        allCandidates,
        "Candidate Directory",
        "Candidate_Directory",
      );
      toast.success(
        `Exported ${allCandidates.length} candidate records to Excel`,
      );
    } catch (err: unknown) {
      console.error("Export error:", err);
      const message = err instanceof Error ? err.message : "Failed to export candidates";
      toast.error(message);
    } finally {
      setExporting(false);
    }
  };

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

  const handleFilterChange = (setter: (v: string) => void) => (value: string) => {
    setter(value);
  };

  const activeFiltersCount = [
    statusFilter !== "all",
    divisionFilter !== "all",
    employmentTypeFilter !== "all",
    expatFilter !== "all",
    dateFilterMode !== "all",
    search !== "",
  ].filter(Boolean).length;

  const handleViewDetails = (item: Candidate) => {
    router.push(
      `/division-head/total/${item.id}?name=${encodeURIComponent(slugify(item.fullName || ""))}`
    );
  };

  const tableColumns = [
    {
      key: "employeeId",
      header: "Employee ID",
      render: (item: Candidate) => (
        <div className="font-medium text-gray-900 text-sm">{item.employeeId || "—"}</div>
      ),
    },
    {
      key: "fullName",
      header: "Full Name",
      render: (item: Candidate) => (
        <div className="flex items-center gap-3">
          <Avatar className="h-10 w-10 shrink-0 rounded-full border-2 border-gray-100">
            {item.profilePhotoUrl ? (
              <AvatarImage src={item.profilePhotoUrl} alt={item.fullName} className="object-cover" />
            ) : null}
            <AvatarFallback className="rounded-full bg-gradient-to-br from-blue-100 to-blue-200 text-blue-600">
              <User className="h-5 w-5" />
            </AvatarFallback>
          </Avatar>
          <div>
            <div className="font-medium text-gray-900 text-sm">{item.fullName}</div>
            <div className="flex items-center gap-1 text-xs text-gray-500 mt-0.5">
              <Mail className="h-3 w-3" />
              {item.email}
            </div>
            <div className="text-xs text-gray-500">{safeStr(item.designation)}</div>
          </div>
        </div>
      ),
    },
    {
      key: "divisionCode",
      header: "Division",
      render: (item: Candidate) => (
        <Badge variant="secondary" className="bg-gray-100 text-gray-700 hover:bg-gray-200 text-xs">
          {safeStr(item.divisionCode)}
        </Badge>
      ),
    },
    {
      key: "updatedAt",
      header: "Updated",
      sortKey: "updatedAt",
      render: (item: Candidate) => (
        <div className="text-gray-700 text-sm">{formatDateShort(item.updatedAt)}</div>
      ),
    },
    {
      key: "isExpat",
      header: "Employee Type",
      render: (item: Candidate) => (
        <Badge
          className={`text-xs rounded-full px-3 py-1 ${
            item.isExpat
              ? "bg-gradient-to-r from-purple-500 to-purple-600 text-white"
              : "bg-gradient-to-r from-emerald-500 to-emerald-600 text-white"
          }`}
        >
          {item.isExpat ? "Expat" : "Local"}
        </Badge>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (item: Candidate) => (
        <div
          className="flex items-center gap-2"
          onClick={(e) => e.stopPropagation()}
        >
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
          {item.status === "CANCELLED" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setReopenCandidateItem(item)}
              className="gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800 text-xs h-8 px-3"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reopen
            </Button>
          )}
        </div>
      ),
    },
  ];

  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, filteredTotal);

  if (loading && candidates.length === 0 && !error) {
    return <Skeleton />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
        {subDivisionCode && (
          <StatsCardBanner
            label={`Sub-division ${subDivisionCode}`}
            onClear={clearSubDivision}
          />
        )}
        {statsCardOn && (
          <StatsCardBanner label={statsCardLabel} onClear={clearStatsCard} />
        )}
        <SearchFilterHeader
          search={searchInput}
          onSearchChange={handleSearchChange}
          searchPlaceholder="Search all candidates by name, email, ID, position..."
          statusFilter={statusFilter}
          onStatusChange={handleFilterChange(setStatusFilter)}
          availableStatuses={STATUS_OPTIONS}
          employmentTypeFilter={employmentTypeFilter}
          onEmploymentTypeChange={handleFilterChange(setEmploymentTypeFilter)}
          availableEmploymentTypes={availableEmploymentTypes}
          expatFilter={expatFilter}
          onExpatFilterChange={handleFilterChange(setExpatFilter)}
          divisionFilter={divisionFilter}
          onDivisionFilterChange={handleFilterChange(setDivisionFilter)}
          availableDivisions={availableDivisions}
          dateFilterMode={dateFilterMode}
          onDateFilterModeChange={
            statsCardOn ? undefined : (value) => setDateFilterMode(value)
          }
          dateFilterValue={dateFilterValue}
          onDateFilterValueChange={(value) => setDateFilterValue(value)}
          onClearFilters={clearFilters}
          onRefresh={fetchCandidates}
          onExport={handleExportExcel}
          isExporting={exporting}
          loading={loading}
          totalCount={unfilteredTotal}
          filteredCount={filteredTotal}
          activeFiltersCount={activeFiltersCount}
          showPaginationInfo={true}
          currentPage={currentPage}
          totalPages={totalPages}
          itemsPerPage={itemsPerPage}
          startIndex={startIndex}
          endIndex={endIndex}
          title="Candidate Directory"
          description="Manage and filter through all candidate profiles"
          icon={<FileText className="h-6 w-6 text-blue-600" />}
        />

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-4">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                <Globe className="h-5 w-5 text-red-600" />
              </div>
              <div className="flex-1">
                <h3 className="font-medium text-red-800">Error loading data</h3>
                <p className="text-sm text-red-600 mt-1">{error}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => { setError(""); fetchCandidates(); }}
                className="text-red-700 border-red-200 hover:bg-red-50"
              >
                Retry
              </Button>
            </div>
          </div>
        )}

        {/* Summary cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="border border-blue-100 bg-blue-50 rounded-lg p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-blue-600">Total</p>
                <p className="text-lg font-bold text-blue-900">{unfilteredTotal}</p>
              </div>
              <User className="h-5 w-5 text-blue-500" />
            </div>
          </div>

          <div className="border border-emerald-100 bg-emerald-50 rounded-lg p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-emerald-600">Filtered</p>
                <p className="text-lg font-bold text-emerald-900">{filteredTotal}</p>
              </div>
              <FileText className="h-5 w-5 text-emerald-500" />
            </div>
          </div>

          <div className="border border-purple-100 bg-purple-50 rounded-lg p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-purple-600">Expat</p>
                <p className="text-lg font-bold text-purple-900">{expatTotal}</p>
              </div>
              <Globe className="h-5 w-5 text-purple-500" />
            </div>
          </div>

          <div className="border border-amber-100 bg-amber-50 rounded-lg p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-amber-600">Page</p>
                <p className="text-lg font-bold text-amber-900">
                  {currentPage}/{totalPages}
                </p>
              </div>
              <FileText className="h-5 w-5 text-amber-500" />
            </div>
          </div>
        </div>

        {/* Table */}
        <Card className="border border-gray-200 bg-white shadow-sm">
          <CardContent className="p-0">
            <ReusableTable
              data={candidates}
              columns={tableColumns}
              sortKey="updatedAt"
              sortOrder="desc"
              emptyMessage={
                activeFiltersCount > 0
                  ? "No candidates match your current filters. Try adjusting your search criteria."
                  : "No candidates found."
              }
              loading={loading}
              hoverEffect={true}
              striped={true}
              onRowClick={(item) => handleViewDetails(item as Candidate)}
            />
          </CardContent>
        </Card>

        <PaginationComponent
          currentPage={currentPage}
          totalPages={totalPages}
          itemsPerPage={itemsPerPage}
          totalItems={filteredTotal}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(size) => setItemsPerPage(size)}
          itemsPerPageOptions={[5, 8, 12, 16]}
          showItemsPerPage={true}
          showInfo={true}
          className="border-t border-gray-100"
        />

        {reopenCandidateItem && (
          <ReopenCandidateDialog
            candidateId={reopenCandidateItem.id}
            candidateName={reopenCandidateItem.fullName}
            isExpat={Boolean(reopenCandidateItem.isExpat)}
            isOpen={Boolean(reopenCandidateItem)}
            onClose={() => setReopenCandidateItem(null)}
            onSuccess={() => {
              setReopenCandidateItem(null);
              fetchCandidates();
            }}
          />
        )}
      </div>
    </div>
  );
}

export default function TotalPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <TotalPageContent />
    </Suspense>
  );
}
