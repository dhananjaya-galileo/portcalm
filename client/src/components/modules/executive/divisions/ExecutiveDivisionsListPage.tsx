"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Search,
  RefreshCw,
  Users,
  Briefcase,
  ChevronRight,
  Mail,
  ChevronLeft,
  CalendarCog,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { getFinanceDivisions } from "@/api/finance";
import { ApiDivision } from "@/types/division-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import PayrollCycleScheduleDialog from "./PayrollCycleScheduleDialog";

const PAGE_SIZE_OPTIONS = [5, 10, 20, 50];

interface Pagination {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface ExecutiveDivisionsListPageProps {
  /** Base path for detail links. Default: "/executive" → /executive/divisions/details. Use "/super-admin" for super admin. */
  basePath?: string;
  /** Show the "Set Payroll Cycle" button per division row. Only for super-admin. */
  showPayrollCycle?: boolean;
}

export default function ExecutiveDivisionsListPage({
  basePath = "/executive",
  showPayrollCycle = false,
}: ExecutiveDivisionsListPageProps = {}) {
  const router = useRouter();
  const [divisions, setDivisions] = useState<ApiDivision[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [subDivisionFilter, setSubDivisionFilter] = useState<"all" | "with" | "none">("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [cycleDialogDivision, setCycleDialogDivision] = useState<ApiDivision | null>(null);

  const doFetch = useCallback(
    async (page: number, search: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await getFinanceDivisions({
          page,
          pageSize,
          search: search.trim() || undefined,
          subDivisions: subDivisionFilter !== "all" ? subDivisionFilter : undefined,
        });
        const data = res?.data;
        if (!Array.isArray(data)) throw new Error("Invalid response format");
        setDivisions(data);
        setPagination(res?.pagination ?? null);
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : "Failed to fetch divisions";
        setError(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    },
    [pageSize, subDivisionFilter],
  );

  // Debounce search — fire after 400 ms of no input
  useEffect(() => {
    const timer = setTimeout(() => {
      setCurrentPage(1);
      doFetch(1, searchTerm);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchTerm]); // eslint-disable-line react-hooks/exhaustive-deps

  // Immediate fetch when non-search filters or page changes
  useEffect(() => {
    doFetch(currentPage, searchTerm);
  }, [currentPage, pageSize, subDivisionFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleRowClick = (_name: string, id: string) => {
    router.push(`${basePath}/divisions/details?id=${encodeURIComponent(id)}`);
  };

  const total = pagination?.total ?? 0;
  const totalPages = pagination?.totalPages ?? 1;
  const totalSubDivisions = divisions.reduce(
    (sum, d) => sum + (d.subDivisions?.length ?? 0),
    0,
  );

  const hasActiveFilters = searchTerm.trim() || subDivisionFilter !== "all";
  const clearFilters = () => {
    setSearchTerm("");
    setSubDivisionFilter("all");
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="hidden sm:block h-10 w-1 rounded-full bg-slate-700" />
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Divisions
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {!loading && !error && (
              <div className="flex items-center gap-4">
                <div className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700">
                  {total} division{total !== 1 ? "s" : ""}
                </div>
                <div className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700">
                  {totalSubDivisions} sub-division
                  {totalSubDivisions !== 1 ? "s" : ""}
                </div>
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => doFetch(currentPage, searchTerm)}
              disabled={loading}
              className="gap-2 border-slate-300"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-4 shadow-sm sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="text"
                placeholder="Search by company, product code, LOB code, owner, email..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 h-10 rounded-lg border-slate-200 bg-slate-50/50 focus:bg-white"
              />
            </div>
            <Select
              value={subDivisionFilter}
              onValueChange={(v: "all" | "with" | "none") => {
                setSubDivisionFilter(v);
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-[200px] h-10 rounded-lg border-slate-200 bg-slate-50/50 focus:bg-white">
                <SelectValue placeholder="Sub-divisions" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All divisions</SelectItem>
                <SelectItem value="with">With sub-divisions</SelectItem>
                <SelectItem value="none">No sub-divisions</SelectItem>
              </SelectContent>
            </Select>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="text-slate-600 hover:text-slate-900"
              >
                Clear filters
              </Button>
            )}
          </div>
          <div className="text-sm text-slate-500 sm:shrink-0">
            {loading ? (
              "Loading..."
            ) : (
              <>
                Showing{" "}
                <span className="font-medium text-slate-700">{total}</span>{" "}
                result{total !== 1 ? "s" : ""}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        {error && (
          <div className="mx-4 mt-4 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <span className="font-medium">Error</span>
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" />
            <p className="mt-4 text-sm text-slate-500">Loading divisions...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80">
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Division
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Contact
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Sub-divisions
                  </th>
                  <th className="w-12 px-6 py-4" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {divisions.map((division) => (
                  <tr
                    key={division.id}
                    onClick={() =>
                      handleRowClick(division.companyName, division.id)
                    }
                    className="group cursor-pointer transition-colors hover:bg-slate-50"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-4">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 group-hover:bg-slate-200">
                          <Building2 className="h-6 w-6" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">
                            {division.companyName}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-500">
                            <Briefcase className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">
                              {division.productCode}
                            </span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-sm font-medium text-slate-800">
                        {division.ownerName}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                        <Mail className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate max-w-[200px]">
                          {division.email}
                        </span>
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-700">
                        <Users className="h-4 w-4 text-slate-500" />
                        {division.subDivisions?.length ?? 0}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        {showPayrollCycle && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="gap-1.5 h-8 text-xs border-slate-200 text-slate-600 hover:text-slate-900 shrink-0"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCycleDialogDivision(division);
                            }}
                          >
                            <CalendarCog className="h-3.5 w-3.5" />
                            Set Payroll Cycle
                          </Button>
                        )}
                        <ChevronRight className="h-5 w-5 text-slate-400 transition-colors group-hover:text-slate-600" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && divisions.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100">
              <Building2 className="h-8 w-8 text-slate-400" />
            </div>
            <p className="mt-4 font-medium text-slate-700">
              No divisions found
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {hasActiveFilters
                ? "Try clearing filters or a different search term."
                : "Divisions will appear here once created by Finance."}
            </p>
            {hasActiveFilters && (
              <Button
                variant="outline"
                size="sm"
                onClick={clearFilters}
                className="mt-4"
              >
                Clear filters
              </Button>
            )}
          </div>
        )}

        {/* Pagination */}
        {!loading && !error && total > 0 && (
          <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-4 sm:px-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <span className="text-sm text-slate-600">
                  Showing{" "}
                  <span className="font-medium text-slate-900">
                    {(currentPage - 1) * pageSize + 1}–
                    {Math.min(currentPage * pageSize, total)}
                  </span>{" "}
                  of{" "}
                  <span className="font-medium text-slate-900">{total}</span>
                </span>
                <Select
                  value={String(pageSize)}
                  onValueChange={(v) => {
                    setPageSize(Number(v));
                    setCurrentPage(1);
                  }}
                >
                  <SelectTrigger className="h-9 w-[72px] border-slate-200 bg-white text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAGE_SIZE_OPTIONS.map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <span className="text-sm text-slate-500">per page</span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 shrink-0 border-slate-200"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter((p) => {
                      if (totalPages <= 7) return true;
                      if (p === 1 || p === totalPages) return true;
                      return Math.abs(p - currentPage) <= 1;
                    })
                    .map((p, i, arr) => {
                      const prev = arr[i - 1];
                      const showEllipsisBefore =
                        prev !== undefined && p - prev > 1;
                      return (
                        <span key={p} className="flex items-center gap-1">
                          {showEllipsisBefore && (
                            <span className="px-1 text-slate-400">…</span>
                          )}
                          <Button
                            variant={currentPage === p ? "default" : "outline"}
                            size="icon"
                            className="h-9 w-9 shrink-0 border-slate-200"
                            onClick={() => setCurrentPage(p)}
                            aria-label={`Page ${p}`}
                            aria-current={
                              currentPage === p ? "page" : undefined
                            }
                          >
                            {p}
                          </Button>
                        </span>
                      );
                    })}
                </div>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 shrink-0 border-slate-200"
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={currentPage === totalPages}
                  aria-label="Next page"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {cycleDialogDivision && (
        <PayrollCycleScheduleDialog
          open={!!cycleDialogDivision}
          onClose={() => setCycleDialogDivision(null)}
          divisionName={cycleDialogDivision.companyName}
          subDivisions={cycleDialogDivision.subDivisions ?? []}
        />
      )}
    </div>
  );
}
