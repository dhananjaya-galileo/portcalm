"use client";

import { useCallback, useEffect, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import {
  STATS_CARD_URL_PARAMS,
  StatsCardBanner,
  useStatsCardFilter,
} from "./useStatsCardFilter";
import { FileEdit, User, Building, Eye, ChevronRight } from "lucide-react";
import {
  getDivisionErCandidatesPaginated,
  getCandidatesMetadata,
  type CandidatesPaginatedResult,
} from "@/api/division-er";
import SearchFilterHeader from "../ui/SearchFilterHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import PaginationComponent from "../ui/PaginationComponent";
import Skeleton from "../ui/Skeleton";
import ReusableTable from "../ui/ReusableTable";
import { slugify } from "@/utils/slug-id";
import { exportCandidateListToExcel } from "@/utils/divisionHeadExport";
import toast from "react-hot-toast";

type Candidate = CandidatesPaginatedResult["data"][number];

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

function CorrectionsPageContent() {
  // Filters live in the URL query string (not component state) so they
  // survive navigating to a candidate's detail page and back.
  const { get, getNumber, setParams, clearParams } = useUrlFilters();
  const search = get("search", "");
  const divisionFilter = get("division");
  const employmentTypeFilter = get("employmentType");
  const expatFilter = get("expat");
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
  const itemsPerPage = getNumber("limit", 8);

  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  const setDivisionFilter = (v: string) => setParams({ division: v });
  const setEmploymentTypeFilter = (v: string) =>
    setParams({ employmentType: v });
  const setExpatFilter = (v: string) => setParams({ expat: v });
  const setDateFilterMode = (v: string) =>
    setParams({ dateMode: v, dateValue: "" });
  const setDateFilterValue = (v: string) => setParams({ dateValue: v });
  const setCurrentPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const setItemsPerPage = (v: number) => setParams({ limit: v, page: 1 });

  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [filteredTotal, setFilteredTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isInitialLoad, setIsInitialLoad] = useState(true);

  const [correctionTotal, setCorrectionTotal] = useState(0);
  const [expatTotal, setExpatTotal] = useState(0);
  const [availableDivisions, setAvailableDivisions] = useState<string[]>([]);
  const [availableEmploymentTypes, setAvailableEmploymentTypes] = useState<string[]>([]);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    Promise.all([
      getDivisionErCandidatesPaginated({ ...(statsCardParams ?? { formStatus: "CORRECTION_REQUESTED" }), page: 1, limit: 1 }),
      getDivisionErCandidatesPaginated({ ...(statsCardParams ?? { formStatus: "CORRECTION_REQUESTED" }), type: "expat", page: 1, limit: 1 }),
      getCandidatesMetadata(),
    ])
      .then(([totalRes, expatRes, metaRes]) => {
        setCorrectionTotal(totalRes.total ?? 0);
        setExpatTotal(expatRes.total ?? 0);
        if (metaRes.success) {
          setAvailableDivisions(metaRes.data.availableDivisions);
          setAvailableEmploymentTypes(metaRes.data.availableEmploymentTypes);
        }
      })
      .catch(console.error);
  }, [statsCardParams]);

  const fetchCandidates = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const { createdFrom, createdTo } = getCreatedDateRange(dateFilterMode, dateFilterValue);
      const res = await getDivisionErCandidatesPaginated({
        ...(statsCardParams ?? { formStatus: "CORRECTION_REQUESTED" }),
        page: currentPage,
        limit: itemsPerPage,
        search: search.trim() || undefined,
        type: expatFilter !== "all" ? (expatFilter as "local" | "expat") : undefined,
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
      setError(err?.message || "Failed to fetch correction requests");
      setCandidates([]);
    } finally {
      setLoading(false);
      setIsInitialLoad(false);
    }
  }, [
    currentPage,
    itemsPerPage,
    search,
    expatFilter,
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
        ...(statsCardParams ?? { formStatus: "CORRECTION_REQUESTED" }),
        search: search.trim() || undefined,
        type: expatFilter !== "all" ? (expatFilter as "local" | "expat") : undefined,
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
        "Request for Correction",
        "Request_For_Correction",
      );
      toast.success(
        `Exported ${allCandidates.length} correction request records to Excel`,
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
    divisionFilter !== "all",
    employmentTypeFilter !== "all",
    expatFilter !== "all",
    dateFilterMode !== "all",
    search !== "",
  ].filter(Boolean).length;

  const tableColumns = [
    {
      key: "candidate",
      header: "Candidate",
      sortKey: "fullName",
      render: (c: Candidate) => (
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-violet-100 flex items-center justify-center">
            <User className="h-5 w-5 text-violet-600" />
          </div>
          <div className="font-medium text-gray-900 text-sm">{c.fullName}</div>
        </div>
      ),
    },
    {
      key: "division",
      header: "Division",
      sortKey: "divisionCode",
      render: (c: Candidate) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">{c.divisionCode}</span>
        </div>
      ),
    },
    {
      key: "position",
      header: "Position",
      sortKey: "positionAppliedFor",
      render: (c: Candidate) => (
        <div className="text-gray-700 text-sm">{c.positionAppliedFor ?? "—"}</div>
      ),
    },
    {
      key: "updatedAt",
      header: "Updated",
      sortKey: "updatedAt",
      render: (c: Candidate) => (
        <div className="text-gray-600 text-sm">
          {c.updatedAt ? format(new Date(c.updatedAt), "MMM d, yyyy") : "—"}
        </div>
      ),
    },
    {
      key: "isExpat",
      header: "Employee Type",
      render: (c: Candidate) => (
        <Badge
          className={`text-xs rounded-full px-3 py-1 ${
            c.isExpat
              ? "bg-gradient-to-r from-purple-500 to-purple-600 text-white"
              : "bg-gradient-to-r from-emerald-500 to-emerald-600 text-white"
          }`}
        >
          {c.isExpat ? "Expat" : "Local"}
        </Badge>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (c: Candidate) => (
        <Button
          asChild
          size="sm"
          variant="outline"
          className="group/btn rounded-md border-violet-200 text-violet-700 hover:bg-violet-50 text-xs h-8 px-3"
        >
          <Link
            href={`/division-head/corrections/${c.id}?name=${encodeURIComponent(
              slugify(c.fullName || ""),
            )}`}
          >
            <Eye className="h-3.5 w-3.5" />
            View
            <ChevronRight className="h-3.5 w-3.5 group-hover/btn:translate-x-0.5 transition-transform" />
          </Link>
        </Button>
      ),
    },
  ];

  if (isInitialLoad && loading) {
    return <Skeleton />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50/50 to-white">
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
          searchPlaceholder="Search correction requests by name, email, ID..."
          employmentTypeFilter={employmentTypeFilter}
          onEmploymentTypeChange={handleFilterChange(setEmploymentTypeFilter)}
          expatFilter={expatFilter}
          onExpatFilterChange={handleFilterChange(setExpatFilter)}
          divisionFilter={divisionFilter}
          onDivisionFilterChange={handleFilterChange(setDivisionFilter)}
          availableEmploymentTypes={availableEmploymentTypes}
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
          totalCount={correctionTotal}
          filteredCount={filteredTotal}
          activeFiltersCount={activeFiltersCount}
          showPaginationInfo={false}
          title="Request for Correction"
          description="Applications returned to you for corrections — edit the form and update documents, then resubmit"
          icon={<FileEdit className="h-6 w-6 text-violet-600" />}
        />

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-red-700 text-sm">
            {error}
            <Button variant="ghost" size="sm" onClick={() => setError("")} className="ml-2">
              Dismiss
            </Button>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="border border-violet-100 bg-violet-50 rounded-lg p-3">
            <p className="text-xs font-medium text-violet-600">Total</p>
            <p className="text-lg font-bold text-violet-900">{correctionTotal}</p>
          </div>
          <div className="border border-emerald-100 bg-emerald-50 rounded-lg p-3">
            <p className="text-xs font-medium text-emerald-600">Filtered</p>
            <p className="text-lg font-bold text-emerald-900">{filteredTotal}</p>
          </div>
          <div className="border border-purple-100 bg-purple-50 rounded-lg p-3">
            <p className="text-xs font-medium text-purple-600">Expat</p>
            <p className="text-lg font-bold text-purple-900">{expatTotal}</p>
          </div>
          <div className="border border-amber-100 bg-amber-50 rounded-lg p-3">
            <p className="text-xs font-medium text-amber-600">Page</p>
            <p className="text-lg font-bold text-amber-900">
              {currentPage}/{Math.max(totalPages, 1)}
            </p>
          </div>
        </div>

        <Card className="border border-gray-200 bg-white shadow-sm">
          <CardContent className="p-0">
            <ReusableTable
              data={candidates}
              columns={tableColumns}
              sortKey="updatedAt"
              sortOrder="desc"
              onSort={() => {}}
              emptyMessage={
                activeFiltersCount > 0
                  ? "No correction requests match your current filters."
                  : "No correction requests at this time."
              }
              loading={loading}
              hoverEffect={true}
              striped={true}
              headerClassName="bg-gradient-to-r from-violet-50/30 to-violet-50/10"
            />

            {filteredTotal > 0 && (
              <PaginationComponent
                currentPage={currentPage}
                totalPages={totalPages}
                itemsPerPage={itemsPerPage}
                totalItems={filteredTotal}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={(n) => setItemsPerPage(n)}
                itemsPerPageOptions={[5, 8, 12, 16]}
                showItemsPerPage={true}
                showInfo={true}
                className="border-t border-gray-100"
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function CorrectionsPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <CorrectionsPageContent />
    </Suspense>
  );
}
